-- Run only as provisioning administrator against a NEW dedicated pre-production DB.
-- Provision uppulse_stage_writer separately (LOGIN, NOSUPERUSER, no membership in privileged roles).
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'uppulse_preproduction' THEN RAISE EXCEPTION 'PREPRODUCTION_DATABASE_REQUIRED'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='uppulse_stage_writer' AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb) THEN RAISE EXCEPTION 'STAGE_ROLE_REQUIRED'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS uppulse_stage;
REVOKE ALL ON SCHEMA uppulse_stage FROM PUBLIC;
CREATE TABLE IF NOT EXISTS uppulse_stage.price_batches (
 batch_id text PRIMARY KEY CHECK (batch_id ~ '^[a-f0-9]{64}$'),
 merchant text NOT NULL CHECK (merchant ~ '^[0-9]{2,12}$'),
 status text NOT NULL CHECK (status IN ('PRICE_READY','PRICE_REVIEW_REQUIRED','PRICE_NO_CHANGES')),
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND payload->>'kind'='PRICE_ONLY' AND payload->>'merchant'=merchant AND payload->>'status'=status),
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON uppulse_stage.price_batches FROM PUBLIC,uppulse_stage_writer;
GRANT USAGE ON SCHEMA uppulse_stage TO uppulse_stage_writer;
GRANT SELECT,INSERT ON uppulse_stage.price_batches TO uppulse_stage_writer;
-- Mirror tables are provisioned independently as read-only for this role.
COMMIT;
