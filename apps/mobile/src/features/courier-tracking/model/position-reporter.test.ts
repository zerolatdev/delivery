import type { PositionBatchRequest } from "@delivery/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import type { GeoFix } from "@/shared/lib/location/location-provider";
import { createPositionReporter, MAX_BUFFERED } from "./position-reporter";

const T0 = Date.parse("2026-12-04T15:00:00.000Z");
const fixAt = (n: number, over: Partial<GeoFix> = {}): GeoFix => ({ latitude: -4.86, longitude: -79.13, accuracyM: 12, recordedAt: T0 + n * 1000, ...over });
const offline = new ApiError("network", null, "x");

const read = vi.fn<() => Promise<GeoFix | null>>();
const send = vi.fn<(batch: PositionBatchRequest) => Promise<void>>();
let reporter: ReturnType<typeof createPositionReporter>;
const sizes = () => send.mock.calls.map(([b]) => b.fixes.length);

beforeEach(() => {
  read.mockReset();
  send.mockReset().mockResolvedValue();
  reporter = createPositionReporter({ read, send });
});

describe("createPositionReporter", () => {
  it("envía la lectura con la forma del contrato", async () => {
    read.mockResolvedValue(fixAt(0));
    await reporter.tick();
    expect(send).toHaveBeenCalledWith({ fixes: [{ lat: -4.86, lng: -79.13, accuracyM: 12, recordedAt: "2026-12-04T15:00:00.000Z" }] });
  });

  it("sin lectura, sin precisión conocida o repetida no envía nada", async () => {
    read.mockResolvedValueOnce(null).mockResolvedValueOnce(fixAt(0, { accuracyM: null }));
    await reporter.tick();
    await reporter.tick();
    expect(send).not.toHaveBeenCalled();
    read.mockResolvedValue(fixAt(1));
    await reporter.tick();
    await reporter.tick();
    expect(sizes()).toEqual([1]);
  });

  it("sin señal acumula y luego envía todo en lotes de 50", async () => {
    send.mockRejectedValue(offline);
    for (let i = 0; i < 60; i++) {
      read.mockResolvedValueOnce(fixAt(i));
      await reporter.tick();
    }
    send.mockReset().mockResolvedValue();
    read.mockResolvedValue(fixAt(60));
    await reporter.tick();
    expect(sizes()).toEqual([50, 11]);
    expect(send.mock.calls[0]![0].fixes[0]!.recordedAt).toBe(new Date(T0).toISOString());
  });

  it("con mucho tiempo sin señal descarta lo más viejo", async () => {
    send.mockRejectedValue(offline);
    for (let i = 0; i < MAX_BUFFERED + 5; i++) {
      read.mockResolvedValueOnce(fixAt(i));
      await reporter.tick();
    }
    send.mockReset().mockResolvedValue();
    read.mockResolvedValue(null);
    await reporter.tick();
    expect(sizes().reduce((a, b) => a + b, 0)).toBe(MAX_BUFFERED);
    expect(send.mock.calls[0]![0].fixes[0]!.recordedAt).toBe(new Date(T0 + 5000).toISOString());
  });

  it("si el servidor la rechaza (ya no hay entrega), no la guarda ni la repite", async () => {
    send.mockRejectedValueOnce(new ApiError("http", 409, "x", { code: "NO_ACTIVE_DELIVERY" }));
    read.mockResolvedValueOnce(fixAt(0)).mockResolvedValue(null);
    await reporter.tick();
    await reporter.tick();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("un tick mientras el anterior sigue en curso no lee dos veces", async () => {
    let finish = (_: GeoFix | null) => {};
    read.mockReturnValueOnce(new Promise((r) => (finish = r)));
    const first = reporter.tick();
    await reporter.tick();
    expect(read).toHaveBeenCalledTimes(1);
    finish(null);
    await first;
  });
});
