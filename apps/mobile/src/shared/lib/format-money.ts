/**
 * `$2,50`, `$1.250,00`: formato de Ecuador (coma decimal, punto de miles).
 * Sin `Intl`: Hermes no siempre trae los datos de locale.
 */
export function formatMoney(cents: number): string {
  const dollars = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `$${dollars},${String(cents % 100).padStart(2, "0")}`;
}
