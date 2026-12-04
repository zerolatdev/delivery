import type { Vertical } from "@delivery/shared";
import type { GeoPoint, Money } from "../../../../shared-kernel/index.js";
import type { OrderLineInput } from "../order-line.js";

export interface CheckoutLineRequest {
  readonly productId: string;
  readonly quantity: number;
  readonly optionIds: readonly string[];
  readonly note?: string | null;
}

export interface MenuPricing {
  readonly store: {
    readonly id: string;
    readonly name: string;
    readonly vertical: Vertical;
    readonly location: GeoPoint;
    readonly isOpen: boolean;
    readonly minimumOrder: Money | null;
  };
  readonly menuVersion: number;
  /** Líneas válidas con nombre y precios vigentes. */
  readonly lines: readonly OrderLineInput[];
  readonly issues: readonly { readonly lineIndex: number; readonly code: MenuIssueCode; readonly message: string }[];
}

export type MenuIssueCode = "PRODUCT_NOT_FOUND" | "PRODUCT_UNAVAILABLE" | "OPTION_UNAVAILABLE" | "INVALID_OPTION_SELECTION";

/** Puerto hacia catalog (lo implementa el adaptador de `CatalogApi`). */
export interface MenuPricer {
  /** `null` si el comercio no existe o no está publicado. */
  price(storeId: string, lines: readonly CheckoutLineRequest[], now: Date): Promise<MenuPricing | null>;
}

export const MENU_PRICER = Symbol("MENU_PRICER");
