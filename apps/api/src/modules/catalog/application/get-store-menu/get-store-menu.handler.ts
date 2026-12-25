import { err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { type StoreId, type StoreNotFound, storeNotFound } from "../../domain/store.js";
import type { StoreMenu } from "../get-own-menu/get-own-menu.handler.js";

/** Lo mínimo para saber si el menú cambió, sin leer categorías ni productos. */
export type StoreMenuHead = Pick<StoreMenu, "store" | "menuVersion">;

/** Menú público. Un comercio en borrador o suspendido responde igual que uno inexistente. */
export class GetStoreMenu {
  constructor(
    private readonly stores: StoreRepository,
    private readonly menu: MenuRepository,
  ) {}

  async head(id: StoreId): Promise<Result<StoreMenuHead, StoreNotFound>> {
    const [store, menuVersion] = await Promise.all([this.stores.findById(id), this.menu.menuVersion(id)]);
    if (store?.status !== "active") return err(storeNotFound());
    return ok({ store, menuVersion });
  }

  /**
   * La versión se leyó antes que el contenido: si el menú cambia en medio, la respuesta lleva la versión
   * vieja y la próxima consulta la renueva. Al revés, un menú viejo quedaría guardado como vigente.
   */
  async load(head: StoreMenuHead): Promise<StoreMenu> {
    const id = head.store.id;
    const [categories, products] = await Promise.all([this.menu.listCategories(id), this.menu.listLiveProducts(id)]);
    return { ...head, categories, products };
  }
}
