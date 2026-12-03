declare const brand: unique symbol;
/** Tipo nominal: un `string` validado no se confunde con otro ID por accidente. */
export type Brand<T, B extends string> = T & { readonly [brand]: B };
