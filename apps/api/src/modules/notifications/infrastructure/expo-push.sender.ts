import { z } from "zod";
import type { PushMessage, PushOutcome, PushSender } from "../domain/ports/push-sender.js";

const ENDPOINT = "https://exp.host/--/api/v2/push/send";
const MAX_PER_REQUEST = 100; // límite del Expo Push Service

const ticketSchema = z.union([
  z.object({ status: z.literal("ok"), id: z.string() }),
  z.object({
    status: z.literal("error"),
    message: z.string(),
    details: z.object({ error: z.string().optional() }).optional(),
  }),
]);
const responseSchema = z.object({ data: z.array(ticketSchema) });

type Fetch = typeof fetch;

/** Expo Push Service (decisión D12): Expo enruta a FCM y APNs. Sin SDK: un POST HTTP. */
export class ExpoPushSender implements PushSender {
  constructor(
    private readonly accessToken: string | undefined,
    private readonly fetchFn: Fetch = fetch,
    private readonly timeoutMs = 10_000,
  ) {}

  async send(messages: readonly PushMessage[]): Promise<readonly PushOutcome[]> {
    const outcomes: PushOutcome[] = [];
    for (let i = 0; i < messages.length; i += MAX_PER_REQUEST) {
      outcomes.push(...(await this.sendChunk(messages.slice(i, i + MAX_PER_REQUEST))));
    }
    return outcomes;
  }

  private async sendChunk(chunk: readonly PushMessage[]): Promise<PushOutcome[]> {
    const failAll = (retryable: boolean, reason: string): PushOutcome[] =>
      chunk.map(() => ({ status: "failed", retryable, reason }));
    let response: Response;
    try {
      response = await this.fetchFn(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
        },
        body: JSON.stringify(chunk.map((m) => ({ ...m, sound: "default", priority: "high" }))),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      return failAll(true, `network: ${error instanceof Error ? error.name : "unknown"}`);
    }
    if (!response.ok) return failAll(response.status === 429 || response.status >= 500, `http ${response.status}`);

    const parsed = responseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success || parsed.data.data.length !== chunk.length) return failAll(false, "unexpected response");
    return parsed.data.data.map((ticket): PushOutcome => {
      if (ticket.status === "ok") return { status: "accepted", ticketId: ticket.id };
      const code = ticket.details?.error ?? "Unknown";
      if (code === "DeviceNotRegistered") return { status: "invalid_token" };
      return { status: "failed", retryable: code === "MessageRateExceeded", reason: code };
    });
  }
}
