-- Consentimientos: prueba legal (LOPDP Art. 10.k), solo inserción (CLAUDE.md regla 13).
-- consent_evidence no lleva trigger: se borra al eliminar la cuenta (diseño 02 §4.0, desviación 2).
create trigger consents_append_only before update or delete on identity.consents
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger consents_no_truncate before truncate on identity.consents
  for each statement execute function platform.forbid_mutation();
