import type { Money } from "../../../../shared-kernel/index.js";
import type { CourierBalance, CourierMovement, JournalRepository } from "../../domain/ports/journal.repository.js";

const MOVEMENTS = 50;

export interface CourierCash {
  readonly balance: CourierBalance;
  readonly limit: Money;
  readonly canAccept: boolean;
  readonly movements: readonly CourierMovement[];
}

/**
 * Efectivo del repartidor. En el tope deja de recibir entregas nuevas, pero su cuenta no se suspende
 * (LOPDP art. 20): se recupera al entregar el dinero.
 */
export class GetCourierCash {
  constructor(
    private readonly journal: JournalRepository,
    private readonly limit: Money,
  ) {}

  async execute(courierId: string): Promise<CourierCash> {
    const balance = await this.journal.courierBalance(courierId);
    const movements = await this.journal.courierMovements(courierId, MOVEMENTS);
    return { balance, limit: this.limit, canAccept: this.isBelowLimit(balance), movements };
  }

  async canAccept(courierId: string): Promise<boolean> {
    return this.isBelowLimit(await this.journal.courierBalance(courierId));
  }

  private isBelowLimit(balance: CourierBalance): boolean {
    return balance.side !== "owes" || balance.amount.isLessThan(this.limit);
  }
}
