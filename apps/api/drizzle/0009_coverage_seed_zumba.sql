-- PROVISIONAL (pendiente, ver índice Fase 3):
--   * Polígono: rectángulo de ~2,6 km × 2,6 km alrededor del parque central de Zumba (-4.8686, -79.1325).
--     Hay que reemplazarlo por el área real validada en un mapa antes de producción.
--   * Tarifa (D8): plana de USD 1,50 hasta decidir plana vs. tramos y el redondeo.
-- WKT va longitud primero.
insert into coverage.service_areas (id, name, boundary, fee_policy)
values (
  '0195f0a0-0000-7000-8000-00000000c001',
  'Zumba (provisional)',
  extensions.ST_GeogFromText('SRID=4326;POLYGON((-79.1445 -4.8806, -79.1205 -4.8806, -79.1205 -4.8566, -79.1445 -4.8566, -79.1445 -4.8806))'),
  '{"kind":"flat","params":{"feeCents":150}}'
)
on conflict (id) do nothing;
