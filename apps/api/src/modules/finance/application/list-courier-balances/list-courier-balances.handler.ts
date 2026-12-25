import type { JournalRepository, OpenCourierBalance } from "../../domain/ports/journal.repository.js";

/** Repartidores con saldo pendiente: primero los que más deben, al final los que tienen dinero a favor. */
export class ListCourierBalances {
  constructor(private readonly journal: JournalRepository) {}

  execute(): Promise<OpenCourierBalance[]> {
    return this.journal.openCourierBalances();
  }
}
