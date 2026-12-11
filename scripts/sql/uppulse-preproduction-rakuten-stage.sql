-- Separate pre-production database only, provisioned as administrator.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'uppulse_preproduction' THEN RAISE EXCEPTION 'PREPRODUCTION_DATABASE_REQUIRED'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='uppulse_stage_writer' AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication AND NOT rolbypassrls) THEN RAISE EXCEPTION 'STAGE_ROLE_REQUIRED'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS uppulse_stage;
REVOKE ALL ON SCHEMA uppulse_stage FROM PUBLIC;
CREATE TABLE IF NOT EXISTS uppulse_stage.rakuten_batches (
 batch_id text PRIMARY KEY CHECK(batch_id ~ '^[a-f0-9]{64}$'),
 offers_hash text NOT NULL CHECK(offers_hash ~ '^[a-f0-9]{64}$'),
 row_count integer NOT NULL CHECK(row_count BETWEEN 1 AND 200000),
 manifest jsonb NOT NULL CHECK(manifest->>'status'='ENTRY_PLAN_READY' AND manifest->>'publicationAllowed'='false'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS uppulse_stage.rakuten_offers (
 batch_id text NOT NULL REFERENCES uppulse_stage.rakuten_batches(batch_id),
 identity_key text NOT NULL CHECK(identity_key ~ '^[a-f0-9]{64}$'),
 payload jsonb NOT NULL CHECK(payload->>'identityKey'=identity_key AND payload->>'provider'='rakuten' AND payload->>'mid'='43984' AND payload->>'sid'='4787117' AND payload->>'publicationAllowed'='false' AND payload->>'status'='STAGED_REVIEW'),
 PRIMARY KEY(batch_id,identity_key)
);
REVOKE ALL ON uppulse_stage.rakuten_batches,uppulse_stage.rakuten_offers FROM PUBLIC,uppulse_stage_writer;
GRANT USAGE ON SCHEMA uppulse_stage TO uppulse_stage_writer;
GRANT SELECT,INSERT ON uppulse_stage.rakuten_batches,uppulse_stage.rakuten_offers TO uppulse_stage_writer;
COMMIT;
