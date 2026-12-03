import { z } from "zod";
import type { DeliveryFeePolicy } from "../../domain/delivery-fee/delivery-fee-policy.js";
import { DistanceBandsPolicy } from "../../domain/delivery-fee/distance-bands.policy.js";
import { FlatFeePolicy } from "../../domain/delivery-fee/flat-fee.policy.js";

const cents = z.int().nonnegative();

/**
 * Registro de tarifas para `service_areas.fee_policy` (`{ kind, params }`).
 * Una tarifa nueva = su clase en domain/delivery-fee + una entrada aquí.
 */
const codecs = [
  {
    kind: FlatFeePolicy.KIND,
    params: z.object({ feeCents: cents }),
    decode: (p: { feeCents: number }) => new FlatFeePolicy(p.feeCents),
    encode: (policy: DeliveryFeePolicy) => policy instanceof FlatFeePolicy && { feeCents: policy.feeCents },
  },
  {
    kind: DistanceBandsPolicy.KIND,
    params: z.object({
      bands: z.array(z.object({ upToMeters: z.number().positive(), feeCents: cents })).min(1),
      roundUpToCents: z.int().min(1).optional(),
    }),
    decode: (p: { bands: { upToMeters: number; feeCents: number }[]; roundUpToCents?: number }) =>
      new DistanceBandsPolicy(p.bands, p.roundUpToCents),
    encode: (policy: DeliveryFeePolicy) =>
      policy instanceof DistanceBandsPolicy && { bands: policy.bands, roundUpToCents: policy.roundUpToCents },
  },
] as const;

const storedSchema = z.object({ kind: z.string(), params: z.unknown() });

/** Lanza si el jsonb está corrupto o el kind no existe: es un error de datos, no de negocio. */
export function decodeFeePolicy(raw: unknown): DeliveryFeePolicy {
  const stored = storedSchema.parse(raw);
  const codec = codecs.find((c) => c.kind === stored.kind);
  if (!codec) throw new Error(`Tarifa desconocida: ${stored.kind}`);
  // El zod de cada entrada garantiza el tipo que espera su decode.
  return codec.decode(codec.params.parse(stored.params) as never);
}

export function encodeFeePolicy(policy: DeliveryFeePolicy): { kind: string; params: unknown } {
  for (const codec of codecs) {
    const params = codec.encode(policy);
    if (params) return { kind: codec.kind, params };
  }
  throw new Error(`Tarifa sin codec: ${policy.kind}`);
}
