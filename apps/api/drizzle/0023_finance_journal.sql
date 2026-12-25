CREATE SCHEMA "finance";
--> statement-breakpoint
CREATE TABLE "finance"."accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"owner_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_kind_owner_uq" UNIQUE NULLS NOT DISTINCT("kind","owner_id"),
	CONSTRAINT "accounts_kind_ck" CHECK ("finance"."accounts"."kind" in ('courier_balance', 'food_in_transit', 'commission_revenue', 'failed_delivery_loss', 'manual_adjustments', 'platform_cash')),
	CONSTRAINT "accounts_owner_ck" CHECK (("finance"."accounts"."kind" = 'courier_balance') = ("finance"."accounts"."owner_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "finance"."journal_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"order_id" uuid,
	"note" text,
	"created_by" uuid,
	"occurred_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "journal_entries_idempotency_uq" UNIQUE("idempotency_key"),
	CONSTRAINT "journal_entries_kind_ck" CHECK ("finance"."journal_entries"."kind" in ('order_picked_up', 'order_delivered', 'delivery_failed', 'courier_payment', 'adjustment'))
);
--> statement-breakpoint
CREATE TABLE "finance"."journal_lines" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entry_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"amount_cents" integer NOT NULL,
	CONSTRAINT "journal_lines_direction_ck" CHECK ("finance"."journal_lines"."direction" in ('debit', 'credit')),
	CONSTRAINT "journal_lines_amount_ck" CHECK ("finance"."journal_lines"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "finance"."journal_lines" ADD CONSTRAINT "journal_lines_entry_id_journal_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "finance"."journal_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."journal_lines" ADD CONSTRAINT "journal_lines_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "finance"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "journal_lines_entry_idx" ON "finance"."journal_lines" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "journal_lines_account_idx" ON "finance"."journal_lines" USING btree ("account_id");--> statement-breakpoint
-- Libro contable: solo inserción (CLAUDE.md regla 13). Un error se corrige con otro asiento.
create trigger journal_entries_append_only before update or delete on finance.journal_entries
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger journal_entries_no_truncate before truncate on finance.journal_entries
  for each statement execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger journal_lines_append_only before update or delete on finance.journal_lines
  for each row execute function platform.forbid_mutation();
--> statement-breakpoint
create trigger journal_lines_no_truncate before truncate on finance.journal_lines
  for each statement execute function platform.forbid_mutation();
--> statement-breakpoint
-- Diferido: se comprueba al confirmar, cuando ya están todas las líneas del asiento.
create function finance.assert_entry_balanced() returns trigger language plpgsql as $$
declare diff bigint;
begin
  select coalesce(sum(case direction when 'debit' then amount_cents else -amount_cents end), 0)
    into diff from finance.journal_lines where entry_id = new.entry_id;
  if diff <> 0 then
    raise exception 'Asiento % descuadrado por % centavos', new.entry_id, diff using errcode = 'check_violation';
  end if;
  return null;
end $$;
--> statement-breakpoint
create constraint trigger journal_lines_balanced after insert on finance.journal_lines
  deferrable initially deferred for each row execute function finance.assert_entry_balanced();
