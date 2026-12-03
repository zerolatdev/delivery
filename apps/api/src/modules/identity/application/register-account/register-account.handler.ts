import { type AccountId, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { Account } from "../../domain/account.js";
import { ConsentLedger } from "../../domain/consent-ledger.js";
import { parseEmail } from "../../domain/email.js";
import type { AccountRepository } from "../../domain/ports/account.repository.js";
import type { AuthProvider } from "../../domain/ports/auth-provider.js";
import type { ConsentRepository } from "../../domain/ports/consent.repository.js";
import type { LegalCatalog } from "../../domain/ports/legal-catalog.js";
import type { RegisterAccountCommand, RegisterAccountError, RegisterAccountOutcome } from "./register-account.command.js";

export interface RegisterAccountDeps {
  readonly uow: UnitOfWork;
  readonly accounts: AccountRepository;
  readonly consents: ConsentRepository;
  readonly authProvider: AuthProvider;
  readonly legalCatalog: LegalCatalog;
  readonly newAccountId: () => AccountId;
  readonly now: () => Date;
}

/**
 * Registro idempotente y recuperable (diseño 02 §4.1.4): cuenta `pending` + consentimientos en una
 * transacción, usuario en el proveedor fuera de ella, y activación en otra. Cada paso es idempotente,
 * así que un reintento con los mismos datos converge sin compensaciones.
 */
export class RegisterAccount {
  constructor(private readonly deps: RegisterAccountDeps) {}

  async execute(cmd: RegisterAccountCommand): Promise<Result<RegisterAccountOutcome, RegisterAccountError>> {
    const { uow, accounts, consents, authProvider, legalCatalog } = this.deps;
    const now = this.deps.now();

    const email = parseEmail(cmd.email);
    if (!email.ok) return email;

    // La persona aceptó exactamente las versiones vigentes; si no, la app recarga los textos.
    const ledger = new ConsentLedger([]);
    const accepted = ledger.acceptLegalDocuments(cmd.acceptedDocumentIds, await legalCatalog.current(), cmd.source, now);
    if (!accepted.ok) return accepted;
    const marketing = cmd.marketingOptIn ? ledger.setMarketing(true, cmd.source, now) : null;
    const consentEvents = marketing ? [...accepted.value, marketing] : accepted.value;

    // tx1: cuenta pendiente y consentimientos con el instante de la casilla; un reintento los encuentra ya escritos.
    const pending = await uow.run<Account, never>(async () => {
      const candidate = Account.register(this.deps.newAccountId(), email.value);
      if ((await accounts.insertPending(candidate)).created) {
        await consents.append(candidate.id, consentEvents, cmd.evidence);
        return ok(candidate);
      }
      const existing = await accounts.findByEmail(email.value);
      if (!existing) throw new Error("insertPending no creó la cuenta pero no existe ese correo");
      return ok(existing);
    });
    if (!pending.ok) return pending;
    const account = pending.value;
    if (account.toSnapshot().status === "active") return ok({ status: "already_registered" });

    // Sin contraseña: la persona la elige tras abrir el enlace del correo, así un tercero no puede fijarla.
    const created = await authProvider.createUser({ id: account.id, email: email.value });
    if (!created.ok) return created; // la cuenta queda pending; el siguiente intento sigue desde aquí

    // tx2: activar y dar el rol.
    return uow.run(async () => {
      const activated = account.activate(now);
      if (!activated.ok) return err(activated.error);
      const granted = account.grantRole(cmd.role, now);
      if (!granted.ok) return err(granted.error);
      await accounts.save(account);
      return ok({ status: "registered" as const, accountId: account.id });
    });
  }
}
