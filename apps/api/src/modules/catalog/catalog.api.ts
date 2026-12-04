import type { Vertical } from "@delivery/shared";
import type { GeoPoint, Money } from "../../shared-kernel/index.js";
import type { PricedSelection, SelectionIssue, SelectionLine } from "./domain/selection-pricer.js";

export type { PricedSelection, SelectionIssue, SelectionLine };

/** Lo que orders necesita del comercio para cotizar y congelar el pedido. */
export interface CheckoutStore {
  readonly id: string;
  readonly name: string;
  readonly vertical: Vertical;
  readonly location: GeoPoint;
  readonly isOpen: boolean;
  readonly minimumOrder: Money | null;
}

export interface SelectionQuote {
  readonly store: CheckoutStore;
  /** Para detectar un menú que cambió entre la cotización y la confirmación. */
  readonly menuVersion: number;
  readonly lines: readonly PricedSelection[];
  readonly issues: readonly SelectionIssue[];
}

/** Fachada de catalog para otros módulos. */
export interface CatalogApi {
  /** Cotiza el carrito con el menú vigente; `null` si el comercio no existe o no está publicado. */
  priceSelection(storeId: string, lines: readonly SelectionLine[], now: Date): Promise<SelectionQuote | null>;
  /** Comercio de la cuenta merchant (uno por cuenta en el MVP); `null` si no tiene. */
  storeIdOfOwner(accountId: string): Promise<string | null>;
  /** Dónde retirar los pedidos del comercio (dispatch); `null` si no existe. */
  storeLocation(storeId: string): Promise<GeoPoint | null>;
}

export const CATALOG_API = Symbol("CATALOG_API");
