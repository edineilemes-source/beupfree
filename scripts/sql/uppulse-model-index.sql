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

-- Snapshot retention is an administrative operation, never a web/writer grant.
-- Preserve the active snapshot, newest rollback and any explicitly protected
-- receipt/live preview. Lock in the same order as persistModelIndex.
CREATE OR REPLACE FUNCTION uppulse_model_index.prune_snapshots(protected_ids text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $retention$
DECLARE active_id text; rollback_id text; obsolete_ids text[]; removed_offers bigint; removed_snapshots bigint;
BEGIN
 IF protected_ids IS NULL OR EXISTS(SELECT 1 FROM unnest(protected_ids) p WHERE p IS NULL OR p !~ '^[a-f0-9]{64}$') THEN
  RAISE EXCEPTION 'MODEL_RETENTION_INVALID_PROTECTION';
 END IF;
 LOCK TABLE uppulse_model_index.snapshots, uppulse_model_index.offers, uppulse_model_index.active IN SHARE ROW EXCLUSIVE MODE;
 SELECT snapshot_id INTO active_id FROM uppulse_model_index.active WHERE slot=1;
 IF active_id IS NULL THEN
  IF EXISTS(SELECT 1 FROM uppulse_model_index.snapshots) OR cardinality(protected_ids)>0 THEN
   RAISE EXCEPTION 'MODEL_RETENTION_NO_ACTIVE';
  END IF;
  RETURN jsonb_build_object('removedSnapshots',0,'removedOffers',0);
 END IF;
 IF cardinality(protected_ids)=0 OR EXISTS(
  SELECT 1 FROM unnest(protected_ids) p WHERE NOT EXISTS(SELECT 1 FROM uppulse_model_index.snapshots s WHERE s.id=p)
 ) THEN RAISE EXCEPTION 'MODEL_RETENTION_MISSING_PROTECTION'; END IF;
 SELECT id INTO rollback_id FROM uppulse_model_index.snapshots WHERE id<>active_id ORDER BY observed_at DESC,id DESC LIMIT 1;
 SELECT coalesce(array_agg(id),ARRAY[]::text[]) INTO obsolete_ids FROM uppulse_model_index.snapshots
 WHERE id<>active_id AND id IS DISTINCT FROM rollback_id AND NOT(id=ANY(protected_ids));
 DELETE FROM uppulse_model_index.offers WHERE snapshot_id=ANY(obsolete_ids);
 GET DIAGNOSTICS removed_offers=ROW_COUNT;
 DELETE FROM uppulse_model_index.snapshots WHERE id=ANY(obsolete_ids);
 GET DIAGNOSTICS removed_snapshots=ROW_COUNT;
 RETURN jsonb_build_object('removedSnapshots',removed_snapshots,'removedOffers',removed_offers);
END $retention$;
REVOKE ALL ON FUNCTION uppulse_model_index.prune_snapshots(text[]) FROM PUBLIC;
COMMIT;
