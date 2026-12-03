import { describe, expect, it } from "vitest";
import { ConsentLedger, type LegalDocumentRef } from "./consent-ledger.js";

const terms1: LegalDocumentRef = { id: "t1", kind: "terms", contentHash: "a".repeat(64) };
const privacy1: LegalDocumentRef = { id: "p1", kind: "privacy_policy", contentHash: "b".repeat(64) };
const terms2: LegalDocumentRef = { id: "t2", kind: "terms", contentHash: "c".repeat(64) };
const now = new Date("2026-12-03T10:00:00Z");

const acceptedV1 = () => {
  const ledger = new ConsentLedger([]);
  const result = ledger.acceptLegalDocuments(["t1", "p1"], [terms1, privacy1], "mobile", now);
  if (!result.ok) throw new Error("setup");
  return { ledger, events: result.value };
};

describe("ConsentLedger", () => {
  it("aceptar las versiones vigentes registra un evento por documento con su hash", () => {
    const { ledger, events } = acceptedV1();
    expect(events).toEqual([
      { purpose: "terms", granted: true, legalDocument: terms1, source: "mobile", occurredAt: now },
      { purpose: "privacy_policy", granted: true, legalDocument: privacy1, source: "mobile", occurredAt: now },
    ]);
    expect(ledger.pendingAcceptances([terms1, privacy1])).toEqual([]);
  });

  it.each([
    ["una versión vieja", ["t1", "p1"], [terms2, privacy1]],
    ["falta un documento", ["t1"], [terms1, privacy1]],
    ["un id de más", ["t1", "p1", "x"], [terms1, privacy1]],
  ])("rechaza la aceptación si %s", (_label, ids, current) => {
    const result = new ConsentLedger([]).acceptLegalDocuments(ids, current, "mobile", now);
    expect(result).toMatchObject({ ok: false, error: { code: "LEGAL_DOCUMENT_OUTDATED", kind: "conflict" } });
  });

  it("una versión nueva de términos queda pendiente hasta aceptarla, sin repetir privacidad", () => {
    const { events } = acceptedV1();
    const ledger = new ConsentLedger(events);
    expect(ledger.pendingAcceptances([terms2, privacy1])).toEqual([terms2]);

    const result = ledger.acceptLegalDocuments(["t2", "p1"], [terms2, privacy1], "web", now);
    expect(result.ok && result.value.map((e) => e.legalDocument?.id)).toEqual(["t2"]);
    expect(ledger.pendingAcceptances([terms2, privacy1])).toEqual([]);
  });

  it("volver a aceptar lo mismo no agrega eventos", () => {
    const { ledger } = acceptedV1();
    expect(ledger.acceptLegalDocuments(["t1", "p1"], [terms1, privacy1], "mobile", now)).toEqual({ ok: true, value: [] });
  });

  it("marketing: dar y retirar agrega eventos; repetir el mismo valor no", () => {
    const ledger = new ConsentLedger([]);
    expect(ledger.isGranted("marketing")).toBe(false);
    expect(ledger.setMarketing(false, "mobile", now)).toBeNull();
    expect(ledger.setMarketing(true, "mobile", now)).toMatchObject({ purpose: "marketing", granted: true, legalDocument: null });
    expect(ledger.setMarketing(true, "mobile", now)).toBeNull();
    expect(ledger.setMarketing(false, "mobile", now)).toMatchObject({ granted: false });
    expect(ledger.isGranted("marketing")).toBe(false);
  });

  it("el estado vigente es el último evento del historial", () => {
    const history = [
      { purpose: "marketing" as const, granted: true, legalDocument: null, source: "mobile" as const, occurredAt: now },
      { purpose: "marketing" as const, granted: false, legalDocument: null, source: "web" as const, occurredAt: now },
    ];
    expect(new ConsentLedger(history).isGranted("marketing")).toBe(false);
  });
});
