-- Línea de tiempo y líneas del pedido: prueba de qué se pidió y qué pasó (CLAUDE.md regla 13).
-- La API es dueña de las tablas, así que REVOKE no protege: se usa el trigger de 0003.
-- `orders.orders` sí se actualiza (status, seq), pero solo desde DrizzleOrderRepository.
create trigger order_events_append_only before update or delete on orders.order_events
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger order_events_no_truncate before truncate on orders.order_events
  for each statement execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger order_lines_append_only before update or delete on orders.order_lines
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger order_lines_no_truncate before truncate on orders.order_lines
  for each statement execute function platform.forbid_mutation();
