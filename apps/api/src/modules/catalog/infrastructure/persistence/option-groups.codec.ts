import { Money } from "../../../../shared-kernel/index.js";
import type { OptionGroup, OptionGroupId, OptionId } from "../../domain/product.js";

/** Forma en JSONB de `products.option_groups`: centavos en vez de Money. */
export interface OptionGroupRecord {
  readonly id: string;
  readonly name: string;
  readonly minSelect: number;
  readonly maxSelect: number;
  readonly options: readonly { id: string; name: string; priceDeltaCents: number; available: boolean }[];
}

export const encodeOptionGroups = (groups: readonly OptionGroup[]): OptionGroupRecord[] =>
  groups.map(({ options, ...group }) => ({
    ...group,
    options: options.map(({ priceDelta, ...option }) => ({ ...option, priceDeltaCents: priceDelta.cents })),
  }));

export function decodeOptionGroups(records: readonly OptionGroupRecord[]): OptionGroup[] {
  return records.map(({ options, ...group }) => ({
    ...group,
    id: group.id as OptionGroupId,
    options: options.map(({ priceDeltaCents, ...option }) => {
      const priceDelta = Money.fromCents(priceDeltaCents);
      // Lo guardado ya pasó por el dominio: un monto inválido es una fila corrupta.
      if (!priceDelta.ok) throw new Error(`Opción ${option.id} con recargo inválido`);
      return { ...option, id: option.id as OptionId, priceDelta: priceDelta.value };
    }),
  }));
}
