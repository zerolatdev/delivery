import { and, eq, isNull, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { AvailabilityRepository } from "../../domain/ports/availability.repository.js";
import { availabilitySessions } from "./dispatch.schema.js";

export class DrizzleAvailabilityRepository implements AvailabilityRepository {
  constructor(private readonly executor: DbExecutor) {}

  async openSince(courierId: string): Promise<Date | null> {
    const [row] = await this.executor
      .get()
      .select({ startedAt: availabilitySessions.startedAt })
      .from(availabilitySessions)
      .where(and(eq(availabilitySessions.courierId, courierId), isNull(availabilitySessions.endedAt)));
    return row?.startedAt ?? null;
  }

  async open(courierId: string, now: Date): Promise<Date> {
    await this.executor
      .get()
      .insert(availabilitySessions)
      .values({ id: uuidv7(), courierId, startedAt: now })
      .onConflictDoNothing({ target: availabilitySessions.courierId, where: sql`${availabilitySessions.endedAt} is null` });
    const since = await this.openSince(courierId);
    if (!since) throw new Error("El turno debería estar abierto");
    return since;
  }

  async close(courierId: string, now: Date): Promise<void> {
    await this.executor
      .get()
      .update(availabilitySessions)
      .set({ endedAt: now })
      .where(and(eq(availabilitySessions.courierId, courierId), isNull(availabilitySessions.endedAt)));
  }
}
