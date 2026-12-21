-- Bounded, read-only multi-store proof from the active private model index.
WITH eligible AS MATERIALIZED (
 SELECT model_id,name,merchant,price_cents,size
 FROM uppulse_model_index.offers
 WHERE snapshot_id=$1 AND payload->>'model_evidence' IN ('REVIEWED_MODEL','CURRENT_MASTER')
), models AS MATERIALIZED (
 SELECT model_id,min(name) name,count(DISTINCT merchant)::int shop_count,count(*)::int offers
 FROM eligible GROUP BY model_id HAVING count(DISTINCT merchant)>=2
), page AS (
 SELECT * FROM models ORDER BY name,model_id OFFSET $2 LIMIT $3
), stores AS (
 SELECT e.model_id,e.merchant,min(e.price_cents) price
 FROM eligible e JOIN page p USING(model_id) GROUP BY e.model_id,e.merchant
), shared_sizes AS (
 SELECT e.model_id,e.size,count(DISTINCT e.merchant) shops
 FROM eligible e JOIN page p USING(model_id) WHERE e.size IS NOT NULL
 GROUP BY e.model_id,e.size HAVING count(DISTINCT e.merchant)>=2
), preferred AS (
 SELECT DISTINCT ON(model_id) model_id,size FROM shared_sizes
 ORDER BY model_id,shops DESC,CASE WHEN size IN (37,41) THEN 0 ELSE 1 END,size
), size_stores AS (
 SELECT e.model_id,e.merchant,min(e.price_cents) price
 FROM eligible e JOIN preferred s USING(model_id) WHERE e.size=s.size
 GROUP BY e.model_id,e.merchant
)
SELECT (SELECT count(*)::int FROM models) total,
 COALESCE(jsonb_agg(jsonb_build_object(
 'name',p.name,'offers',p.offers,
 'stores',(SELECT jsonb_agg(jsonb_build_array(merchant,price) ORDER BY price,merchant) FROM stores s WHERE s.model_id=p.model_id),
 'size',(SELECT size FROM preferred s WHERE s.model_id=p.model_id),
 'sizeStores',COALESCE((SELECT jsonb_agg(jsonb_build_array(merchant,price) ORDER BY price,merchant) FROM size_stores s WHERE s.model_id=p.model_id),'[]'::jsonb)
 ) ORDER BY p.name,p.model_id),'[]'::jsonb) rows
FROM page p;
