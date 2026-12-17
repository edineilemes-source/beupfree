-- Only in the dedicated private comparison/history database, never in source DBs.
BEGIN;
CREATE SCHEMA IF NOT EXISTS uppulse_model_index;
CREATE TABLE IF NOT EXISTS uppulse_model_index.snapshots(
 id text PRIMARY KEY CHECK(id~'^[a-f0-9]{64}$'),source_sha text NOT NULL CHECK(source_sha~'^[a-f0-9]{40}$'),
 observed_at timestamptz NOT NULL,offer_count integer NOT NULL CHECK(offer_count>0),model_count integer NOT NULL CHECK(model_count>0)
);
CREATE TABLE IF NOT EXISTS uppulse_model_index.active(
 slot integer PRIMARY KEY CHECK(slot=1),snapshot_id text NOT NULL REFERENCES uppulse_model_index.snapshots(id)
);
CREATE TABLE IF NOT EXISTS uppulse_model_index.offers(
 snapshot_id text NOT NULL REFERENCES uppulse_model_index.snapshots(id),
 model_id text NOT NULL CHECK(model_id~'^[a-f0-9]{64}$'),offer_id text NOT NULL,source_product_id text NOT NULL,
 merchant text NOT NULL,merchant_key text NOT NULL,provider text NOT NULL,
 name text NOT NULL,brand text NOT NULL,gender text,age_group text,audience text,style text NOT NULL,
 activities text[] NOT NULL,colors text[] NOT NULL,size numeric,
 price_cents bigint NOT NULL CHECK(price_cents>0),discount numeric CHECK(discount BETWEEN 0 AND 100),
 last_seen_at timestamptz,search_text text NOT NULL,payload jsonb NOT NULL,
 PRIMARY KEY(snapshot_id,provider,merchant_key,offer_id)
);
CREATE INDEX IF NOT EXISTS model_offers_group ON uppulse_model_index.offers(snapshot_id,model_id,price_cents,offer_id);
CREATE INDEX IF NOT EXISTS model_offers_brand ON uppulse_model_index.offers(snapshot_id,brand,gender,size);
CREATE INDEX IF NOT EXISTS model_offers_merchant ON uppulse_model_index.offers(snapshot_id,merchant,model_id);
CREATE INDEX IF NOT EXISTS model_offers_price ON uppulse_model_index.offers(snapshot_id,price_cents,model_id);
CREATE INDEX IF NOT EXISTS model_offers_colors ON uppulse_model_index.offers USING gin(colors);
CREATE INDEX IF NOT EXISTS model_offers_activities ON uppulse_model_index.offers USING gin(activities);
REVOKE ALL ON SCHEMA uppulse_model_index FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA uppulse_model_index FROM PUBLIC;
COMMIT;
