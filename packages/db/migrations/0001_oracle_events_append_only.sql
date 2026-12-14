-- El registro del oráculo es solo de inserción (docs/01-arquitectura.md §1.8.2).
-- DELETE solo se permite al borrar una campaña o una cuenta, dentro de una transacción que activa
-- `gme.allow_purge` (ver allowPurge en src/client.ts). UPDATE y TRUNCATE nunca.
CREATE OR REPLACE FUNCTION gme_oracle_events_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('gme.allow_purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'oracle_events es solo de inserción (% rechazado)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER oracle_events_append_only
  BEFORE UPDATE OR DELETE ON oracle_events
  FOR EACH ROW EXECUTE FUNCTION gme_oracle_events_append_only();
--> statement-breakpoint
CREATE TRIGGER oracle_events_no_truncate
  BEFORE TRUNCATE ON oracle_events
  FOR EACH STATEMENT EXECUTE FUNCTION gme_oracle_events_append_only();
