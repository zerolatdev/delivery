/** «850 m» o «1,2 km». Redondeada: es distancia en línea recta, no la del recorrido. */
export function formatDistance(meters: number): string {
  const rounded = Math.max(10, Math.round(meters / 10) * 10);
  return rounded < 1000 ? `${rounded} m` : `${(rounded / 1000).toFixed(1).replace(".", ",")} km`;
}
