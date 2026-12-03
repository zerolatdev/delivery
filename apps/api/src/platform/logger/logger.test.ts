import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger } from "./logger.js";
import { runWithRequestId } from "./request-context.js";

function capture() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk, _enc, done) {
      lines.push(JSON.parse(String(chunk)));
      done();
    },
  });
  return { logger: createLogger("info", stream), lines };
}

describe("logger estructurado", () => {
  it("redacta credenciales y datos personales (LOPDP)", () => {
    const { logger, lines } = capture();
    logger.info({
      req: { headers: { authorization: "Bearer secreto", cookie: "sb=abc" } },
      account: { email: "ana@example.com", phone: "0991234567", full_name: "Ana Pérez" },
      password: "hunter2",
    });
    const out = JSON.stringify(lines[0]);
    for (const secret of ["secreto", "sb=abc", "ana@example.com", "0991234567", "Ana Pérez", "hunter2"]) {
      expect(out).not.toContain(secret);
    }
    expect(lines[0]).toMatchObject({ account: { email: "[REDACTED]" }, password: "[REDACTED]" });
  });

  it("agrega el requestId del contexto de la request", () => {
    const { logger, lines } = capture();
    runWithRequestId("req-abc-123", () => logger.info("dentro"));
    logger.info("fuera");
    expect(lines[0]).toMatchObject({ msg: "dentro", requestId: "req-abc-123" });
    expect(lines[1]).not.toHaveProperty("requestId");
  });
});
