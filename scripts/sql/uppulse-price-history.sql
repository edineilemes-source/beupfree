-- Apply only to an explicitly provisioned price-history database, never
-- automatically at web startup, never the audited source databases.
BEGIN;
CREATE SCHEMA IF NOT EXISTS uppulse_price_history;
CREATE TABLE IF NOT EXISTS uppulse_price_history.batches(
 batch_id text PRIMARY KEY CHECK(batch_id~'^[a-f0-9]{64}$'),
 manifest_sha text NOT NULL CHECK(manifest_sha~'^[a-f0-9]{64}$'),
 observed_at timestamptz NOT NULL,
 content_sha text NOT NULL CHECK(content_sha~'^[a-f0-9]{64}$'),
 row_count integer NOT NULL CHECK(row_count>0),
 UNIQUE(batch_id,observed_at)
);
CREATE TABLE IF NOT EXISTS uppulse_price_history.observations(
 batch_id text NOT NULL,provider text NOT NULL CHECK(length(provider) BETWEEN 1 AND 256),
 merchant_key text NOT NULL CHECK(length(merchant_key) BETWEEN 1 AND 256),
 variant_key text NOT NULL CHECK(length(variant_key) BETWEEN 1 AND 256),
 offer_key text NOT NULL CHECK(length(offer_key) BETWEEN 1 AND 256),
 price_cents bigint NOT NULL CHECK(price_cents BETWEEN 1 AND 9999999999),
 previous_cents bigint,advertised_discount numeric,
 currency text NOT NULL CHECK(currency='BRL'),available boolean NOT NULL,
 observed_at timestamptz NOT NULL,source_updated_at timestamptz,
 size numeric CHECK(size>0),color text CHECK(length(color) BETWEEN 1 AND 256),price_status text NOT NULL,
 PRIMARY KEY(batch_id,provider,merchant_key,variant_key,offer_key),
 FOREIGN KEY(batch_id,observed_at) REFERENCES uppulse_price_history.batches(batch_id,observed_at),
 CHECK(source_updated_at IS NULL OR source_updated_at<=observed_at),
 CHECK((price_status='REGULAR_PRICE' AND previous_cents IS NULL AND advertised_discount IS NULL)
 OR (price_status='PROMOTION_CONFIRMED' AND previous_cents IS NOT NULL AND previous_cents>price_cents
 AND previous_cents<=9999999999 AND advertised_discount IS NOT NULL AND advertised_discount>0 AND advertised_discount<=100))
);
CREATE INDEX IF NOT EXISTS observations_identity_time ON uppulse_price_history.observations
(provider,merchant_key,variant_key,offer_key,observed_at DESC);
CREATE OR REPLACE FUNCTION uppulse_price_history.immutable_observation() RETURNS trigger
 LANGUAGE plpgsql AS $price_history$ BEGIN RAISE EXCEPTION 'PRICE_HISTORY_IMMUTABLE'; END $price_history$;
CREATE OR REPLACE TRIGGER immutable_batch BEFORE UPDATE OR DELETE ON uppulse_price_history.batches
 FOR EACH ROW EXECUTE FUNCTION uppulse_price_history.immutable_observation();
CREATE OR REPLACE TRIGGER immutable_observation BEFORE UPDATE OR DELETE ON uppulse_price_history.observations
 FOR EACH ROW EXECUTE FUNCTION uppulse_price_history.immutable_observation();
REVOKE ALL ON SCHEMA uppulse_price_history FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA uppulse_price_history FROM PUBLIC;
-- The publisher owns neither schema nor tables; operator grants only SELECT, INSERT
-- and schema USAGE; a separate read-only role serves the website.
COMMIT;
