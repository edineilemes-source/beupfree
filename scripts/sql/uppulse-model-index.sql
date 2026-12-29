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

-- Copy the retained rows once into list partitions. Subsequent retention drops
-- whole obsolete partitions; the ingest writer only inserts into the parent.
CREATE OR REPLACE FUNCTION uppulse_model_index.compact_snapshots(protected_ids text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $compact$
DECLARE active_id text; rollback_id text; kept text[]; sid text; part text; acl record;
 old_count bigint; kept_count bigint; copied bigint; removed integer; partitioned boolean;
 incoming_ids text[]; bound text; actual_count bigint; expected_count bigint;
BEGIN
 IF protected_ids IS NULL OR EXISTS(SELECT 1 FROM unnest(protected_ids) p WHERE p IS NULL OR p !~ '^[a-f0-9]{64}$') THEN
  RAISE EXCEPTION 'MODEL_RETENTION_INVALID_PROTECTION';
 END IF;
 LOCK TABLE uppulse_model_index.snapshots,uppulse_model_index.offers,uppulse_model_index.active IN SHARE ROW EXCLUSIVE MODE;
 SELECT snapshot_id INTO active_id FROM uppulse_model_index.active WHERE slot=1;
 IF active_id IS NULL THEN
  IF EXISTS(SELECT 1 FROM uppulse_model_index.snapshots) OR cardinality(protected_ids)>0 THEN RAISE EXCEPTION 'MODEL_RETENTION_NO_ACTIVE'; END IF;
  RETURN jsonb_build_object('removedSnapshots',0,'removedOffers',0);
 END IF;
 IF cardinality(protected_ids)=0 OR EXISTS(SELECT 1 FROM unnest(protected_ids) p WHERE NOT EXISTS(SELECT 1 FROM uppulse_model_index.snapshots s WHERE s.id=p)) THEN
  RAISE EXCEPTION 'MODEL_RETENTION_MISSING_PROTECTION';
 END IF;
 SELECT id INTO rollback_id FROM uppulse_model_index.snapshots WHERE id<>active_id ORDER BY observed_at DESC,id DESC LIMIT 1;
 SELECT array_agg(id),sum(offer_count) INTO kept,kept_count FROM uppulse_model_index.snapshots WHERE id=active_id OR id=rollback_id OR id=ANY(protected_ids);
 SELECT coalesce(sum(offer_count),0),count(*)-cardinality(kept) INTO old_count,removed FROM uppulse_model_index.snapshots;
 SELECT relkind='p' INTO partitioned FROM pg_class WHERE oid='uppulse_model_index.offers'::regclass;
 IF NOT partitioned THEN
  IF removed=0 THEN RETURN jsonb_build_object('removedSnapshots',0,'removedOffers',0); END IF;
  CREATE TABLE uppulse_model_index.offers_rebuilt (LIKE uppulse_model_index.offers INCLUDING ALL EXCLUDING INDEXES) PARTITION BY LIST(snapshot_id);
  ALTER TABLE uppulse_model_index.offers_rebuilt ADD FOREIGN KEY(snapshot_id) REFERENCES uppulse_model_index.snapshots(id);
  FOREACH sid IN ARRAY kept LOOP
   part:='offers_p_'||left(sid,48);
   EXECUTE format('CREATE TABLE uppulse_model_index.%I PARTITION OF uppulse_model_index.offers_rebuilt FOR VALUES IN (%L)',part,sid);
   INSERT INTO uppulse_model_index.offers_rebuilt SELECT * FROM uppulse_model_index.offers WHERE snapshot_id=sid;
   GET DIAGNOSTICS copied=ROW_COUNT;
   IF copied<>(SELECT offer_count FROM uppulse_model_index.snapshots WHERE id=sid) THEN RAISE EXCEPTION 'MODEL_RETENTION_COUNT'; END IF;
  END LOOP;
  CREATE TABLE uppulse_model_index.offers_incoming PARTITION OF uppulse_model_index.offers_rebuilt DEFAULT;
  ALTER TABLE uppulse_model_index.offers_rebuilt ADD CONSTRAINT offers_rebuilt_pkey PRIMARY KEY(snapshot_id,provider,merchant_key,offer_id);
  CREATE INDEX rebuilt_group ON uppulse_model_index.offers_rebuilt(snapshot_id,model_id,price_cents,offer_id);
  CREATE INDEX rebuilt_brand ON uppulse_model_index.offers_rebuilt(snapshot_id,brand,gender,size);
  CREATE INDEX rebuilt_merchant ON uppulse_model_index.offers_rebuilt(snapshot_id,merchant,model_id);
  CREATE INDEX rebuilt_price ON uppulse_model_index.offers_rebuilt(snapshot_id,price_cents,model_id);
  CREATE INDEX rebuilt_colors ON uppulse_model_index.offers_rebuilt USING gin(colors);
  CREATE INDEX rebuilt_activities ON uppulse_model_index.offers_rebuilt USING gin(activities);
  -- Copy only the original explicit read/insert grants. No new principal.
  FOR acl IN SELECT r.rolname,a.privilege_type,a.is_grantable FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid=a.grantee WHERE c.oid='uppulse_model_index.offers'::regclass AND a.grantee<>c.relowner LOOP
   IF acl.privilege_type NOT IN ('SELECT','INSERT') OR acl.is_grantable THEN RAISE EXCEPTION 'MODEL_RETENTION_ACL'; END IF;
   EXECUTE format('GRANT %s ON uppulse_model_index.offers_rebuilt TO %I',acl.privilege_type,acl.rolname);
  END LOOP;
  REVOKE ALL ON uppulse_model_index.offers_rebuilt FROM PUBLIC;
  ALTER TABLE uppulse_model_index.offers RENAME TO offers_retired;
  ALTER TABLE uppulse_model_index.offers_rebuilt RENAME TO offers;
  DROP TABLE uppulse_model_index.offers_retired RESTRICT;
  ALTER INDEX uppulse_model_index.offers_rebuilt_pkey RENAME TO offers_pkey;
  ALTER INDEX uppulse_model_index.rebuilt_group RENAME TO model_offers_group;
  ALTER INDEX uppulse_model_index.rebuilt_brand RENAME TO model_offers_brand;
  ALTER INDEX uppulse_model_index.rebuilt_merchant RENAME TO model_offers_merchant;
  ALTER INDEX uppulse_model_index.rebuilt_price RENAME TO model_offers_price;
  ALTER INDEX uppulse_model_index.rebuilt_colors RENAME TO model_offers_colors;
  ALTER INDEX uppulse_model_index.rebuilt_activities RENAME TO model_offers_activities;
 ELSE
  -- The default receives exactly one successful capture between maintenance
  -- runs. Seal it without copying any data, then recreate an empty default.
  SELECT array_agg(DISTINCT snapshot_id) INTO incoming_ids FROM uppulse_model_index.offers_incoming;
  IF coalesce(cardinality(incoming_ids),0)>1 THEN RAISE EXCEPTION 'MODEL_RETENTION_INCOMING'; END IF;
  IF cardinality(incoming_ids)=1 THEN
   sid:=incoming_ids[1];part:='offers_p_'||left(sid,48);
   ALTER TABLE uppulse_model_index.offers DETACH PARTITION uppulse_model_index.offers_incoming;
   EXECUTE format('ALTER TABLE uppulse_model_index.offers_incoming RENAME TO %I',part);
   EXECUTE format('ALTER TABLE uppulse_model_index.offers ATTACH PARTITION uppulse_model_index.%I FOR VALUES IN (%L)',part,sid);
   CREATE TABLE uppulse_model_index.offers_incoming PARTITION OF uppulse_model_index.offers DEFAULT;
  END IF;
  FOR sid IN SELECT id FROM uppulse_model_index.snapshots WHERE NOT(id=ANY(kept)) LOOP
   part:='offers_p_'||left(sid,48);
   SELECT pg_get_expr(c.relpartbound,c.oid) INTO bound FROM pg_class c JOIN pg_inherits i ON i.inhrelid=c.oid WHERE c.oid=to_regclass('uppulse_model_index.'||part) AND i.inhparent='uppulse_model_index.offers'::regclass;
   IF bound IS DISTINCT FROM format('FOR VALUES IN (%L)',sid) THEN RAISE EXCEPTION 'MODEL_RETENTION_PARTITION_SCOPE'; END IF;
   EXECUTE format('SELECT count(*) FROM uppulse_model_index.%I',part) INTO actual_count;
   SELECT offer_count INTO expected_count FROM uppulse_model_index.snapshots WHERE id=sid;
   IF actual_count<>expected_count THEN RAISE EXCEPTION 'MODEL_RETENTION_COUNT'; END IF;
   EXECUTE format('DROP TABLE uppulse_model_index.%I RESTRICT',part);
  END LOOP;
 END IF;
 DELETE FROM uppulse_model_index.snapshots WHERE NOT(id=ANY(kept));
 RETURN jsonb_build_object('removedSnapshots',removed,'removedOffers',old_count-kept_count);
END $compact$;
REVOKE ALL ON FUNCTION uppulse_model_index.compact_snapshots(text[]) FROM PUBLIC;
COMMIT;
