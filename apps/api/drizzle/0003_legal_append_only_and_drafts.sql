-- Solo inserción para tablas con valor de prueba legal (CLAUDE.md regla 13).
-- La API conecta con un rol dueño de las tablas, así que REVOKE no protege: se usa un trigger.
-- Corregir datos de estas tablas exige desactivar el trigger explícitamente en una migración.
create schema if not exists platform;
--> statement-breakpoint
create or replace function platform.forbid_mutation() returns trigger language plpgsql as $$
begin
  raise exception 'La tabla %.% es de solo inserción', tg_table_schema, tg_table_name
    using errcode = 'restrict_violation';
end $$;
--> statement-breakpoint
create trigger legal_documents_append_only before update or delete on legal.legal_documents
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger legal_documents_no_truncate before truncate on legal.legal_documents
  for each statement execute function platform.forbid_mutation();
--> statement-breakpoint
-- Textos provisionales hasta que el abogado entregue los definitivos. Con un borrador vigente
-- la API no arranca en producción (LegalModule).
insert into legal.legal_documents (id, kind, version, is_draft, content, content_hash, published_at)
select id, kind, '0-borrador', true, content, encode(sha256(convert_to(content, 'UTF8')), 'hex'), now()
from (values
  ('019ae4a0-0000-7000-8000-000000000001'::uuid, 'terms',
   'BORRADOR. Términos y condiciones de uso. Texto provisional pendiente de revisión legal; no válido para usuarios reales.'),
  ('019ae4a0-0000-7000-8000-000000000002'::uuid, 'privacy_policy',
   'BORRADOR. Política de privacidad. Texto provisional pendiente de revisión legal; no válido para usuarios reales.')
) as drafts(id, kind, content);
