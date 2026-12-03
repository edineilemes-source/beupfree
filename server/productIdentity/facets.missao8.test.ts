import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalFilters,publicFacets} from '../publicCatalog/operational';
import {PgCatalogSearchProjectionRepository} from '../catalogSearchProjection/repository';

test('original V4 activities remain stored; field, society and futsal are independent customer filters',()=>{
  assert.deepEqual(operationalFilters({modalidade:'Futebol de Campo'}).activities,['FOOTBALL','SOCCER']);
  assert.deepEqual(operationalFilters({modalidade:'Futebol de Salão (Futsal)'}).activities,['FUTSAL']);
  assert.deepEqual(operationalFilters({modalidade:'Futebol Society'}).activities,['FUTEBOL_SOCIETY','SOCCER_SOCIETY']);
  assert.deepEqual(operationalFilters({modalidade:'Futebol'}).activities,[]);
  assert.equal(operationalFilters({modalidade:'Futebol'}).impossible,true);
  const facets=publicFacets({activities:[
    {value:'FOOTBALL',count:3},{value:'FUTSAL',count:2},
    {value:'RUNNING',count:7},
  ],total:12});
  assert.equal(facets.modalidades.length,21);
  assert.equal(facets.modalidades.find(x=>x.label==='Futebol de Campo')?.count,3);
  assert.equal(facets.modalidades.find(x=>x.label==='Futebol de Salão (Futsal)')?.count,2);
  assert.equal(facets.modalidades.find(x=>x.label==='Corrida e Caminhada')?.count,7);
  assert.ok(!facets.modalidades.some(x=>x.label==='Futebol'));
});
test('display facet SQL deduplicates original code aliases per row into approved sports only',async()=>{
  let sql='';const repo=new PgCatalogSearchProjectionRepository({
    query:async(q:string)=>{sql=q;return {rows:[{facets:{}}]};}
  } as any);
  await repo.getFacets({available:true});
  assert.match(sql,/SELECT DISTINCT CASE WHEN item IN/);
  assert.match(sql,/WHEN item IN \('RUNNING','WALKING'\) THEN 'Corrida e Caminhada'/);
  assert.match(sql,/WHEN item IN \('FOOTBALL','SOCCER'\) THEN 'Futebol de Campo'/);
  assert.match(sql,/WHEN item IN \('FUTSAL'\) THEN 'Futebol de Salão \(Futsal\)'/);
  assert.match(sql,/WHERE activity IS NOT NULL GROUP BY activity/);
  assert.match(sql,/FROM unnest\(activities\) item/);
  assert.ok(!sql.includes("WHEN item='FUTSAL' THEN 'FOOTBALL'"));
});
