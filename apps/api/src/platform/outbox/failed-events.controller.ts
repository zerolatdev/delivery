import { Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import type { FailedEventsResponse, RetryEventsResponse } from "@delivery/shared";
import { domainError } from "../../shared-kernel/index.js";
import { CurrentPrincipal, type Principal, RequireRoles } from "../auth/index.js";
import { DomainHttpError } from "../http/index.js";
import { LOGGER } from "../logger/index.js";
import { FailedEvents } from "./failed-events.js";
import type { RelayLogger } from "./outbox-relay.js";

/** Sección «Eventos con error» de administración. */
@RequireRoles("admin")
@Controller("admin/events")
export class FailedEventsController {
  constructor(
    private readonly failed: FailedEvents,
    @Inject(LOGGER) private readonly logger: RelayLogger,
  ) {}

  @Get("failed")
  async list(): Promise<FailedEventsResponse> {
    const { events, ...counts } = await this.failed.list();
    return {
      ...counts,
      events: events.map(({ availableAt, deadAt, occurredAt, ...event }) => ({
        ...event,
        status: deadAt ? "failed" : "retrying",
        occurredAt: occurredAt.toISOString(),
        nextAttemptAt: deadAt ? null : availableAt.toISOString(),
      })),
    };
  }

  @Post("failed/retry")
  @HttpCode(200)
  async retryAll(@CurrentPrincipal() principal: Principal): Promise<RetryEventsResponse> {
    return this.requeued(await this.failed.retryAllFailed(), principal, null);
  }

  @Post(":id/retry")
  @HttpCode(200)
  async retry(@CurrentPrincipal() principal: Principal, @Param("id", ParseUUIDPipe) id: string): Promise<RetryEventsResponse> {
    const requeued = await this.failed.retry(id);
    if (requeued === null) throw new DomainHttpError(domainError("not_found", "NOT_FOUND", "Evento no encontrado"));
    return this.requeued(requeued, principal, id);
  }

  /** Queda en el log quién lo pidió. */
  private requeued(requeued: number, principal: Principal, eventId: string | null): RetryEventsResponse {
    this.logger.warn({ adminId: principal.accountId, eventId, requeued }, "outbox: administración reencoló eventos");
    return { requeued };
  }
}
