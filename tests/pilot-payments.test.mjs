import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handlePilotPayments,validatePilotPayment} from '../pilot-payments.js';
import {COMMERCIAL_PLANS,formatPEN,pilotProposal} from '../public/crm-commercial-plans.js';
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ADMIN='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const origin='https://crm.example';
const env={PILOT_BILLING_ENABLED:'true',SUPABASE_URL:'https://db.example',SUPABASE_ANON_KEY:'anon-mock',SUPABASE_SERVICE_ROLE_KEY:'service-mock'};
const admin={user:{id:ADMIN,role:'admin'},access:'jwt-mock',cookies:[]};
const good={business_id:A,plan:'profesional',period:'2026-12',verified_external:true};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function get(id=A){return new Request(origin+'/api/admin/pilot-payments?business_id='+id);}
function post(value=good,headers={'Content-Type':'application/json',Origin:origin}){return new Request(origin+'/api/admin/pilot-payments',{method:'POST',headers,body:JSON.stringify(value)});}
async function mock(fn,run){const real=globalThis.fetch,calls=[];globalThis.fetch=async (url,init)=>{calls.push({url,init});return fn(url,init,calls.length);};try{await run(calls);}finally{globalThis.fetch=real;}}
test('catalogue prices are immutable PEN minor units and proposal explicitly non-binding',()=>{
 assert.deepEqual(Object.values(COMMERCIAL_PLANS).map(p=>p.amount_minor),[4900,9900,19900]);assert.ok(Object.isFrozen(COMMERCIAL_PLANS.profesional));assert.match(formatPEN(9900),/99/);assert.match(pilotProposal('profesional'),/precio referencial/);assert.match(pilotProposal('profesional'),/No es una orden de compra/);assert.throws(()=>pilotProposal('__proto__'));assert.throws(()=>formatPEN(NaN));});
test('server determines amount and currency; rejects injected values/unverified/invalid dates',()=>{
 assert.deepEqual(validatePilotPayment(good),{business_id:A,plan:'profesional',period_start:'2026-12-01',amount_minor:9900,currency:'PEN'});
 for(const changes of [{business_id:'invalid'},{plan:'__proto__'},{period:'2026-13'},{period:'2026-1'},{period:'1999-12'},{verified_external:false},{amount_minor:1},{currency:'USD'},{recorded_by:B},{note:'a card number'}])assert.equal(validatePilotPayment({...good,...changes}),null);
});
test('non-admin, malformed session, disabled feature and invalid CSRF/JSON never make upstream requests',async()=>{
 await mock(()=>{throw Error('unexpected fetch');},async calls=>{
  assert.equal((await handlePilotPayments(get(),env,{...admin,user:{id:ADMIN,role:'client'}})).status,403);
  assert.equal((await handlePilotPayments(get(),env,null)).status,403);
  assert.equal((await handlePilotPayments(get(),{...env,PILOT_BILLING_ENABLED:undefined},admin)).status,503);
  assert.equal((await handlePilotPayments(post(good,{'Content-Type':'application/json'}),env,admin)).status,403);
  assert.equal((await handlePilotPayments(post(good,{Origin:'https://wrong.example','Content-Type':'application/json'}),env,admin)).status,403);
  assert.equal((await handlePilotPayments(post(good,{Origin:origin,'Content-Type':'text/plain'}),env,admin)).status,415);
  assert.equal((await handlePilotPayments(post({...good,amount_minor:2}),env,admin)).status,400);
  assert.equal((await handlePilotPayments(post({...good,plan:'x'.repeat(3000)}),env,admin)).status,413);
  assert.equal(calls.length,0);
 });
});
test('denies unowned tenant before any service-role request',async()=>{
 await mock(()=>response([]),async calls=>{
  assert.equal((await handlePilotPayments(get(B),env,admin)).status,403);
  assert.equal((await handlePilotPayments(post({...good,business_id:B}),env,admin)).status,403);
  assert.equal(calls.length,2);for(const x of calls){assert.match(x.url,/businesses\?select=id/);assert.equal(x.init.headers.Authorization,'Bearer jwt-mock');assert.equal(x.init.redirect,'error');}
 });
});
test('history is scoped and no-store; rejects unexpected cross-tenant rows',async()=>{
 const row={id:'id',business_id:A,plan:'profesional',amount_minor:9900,currency:'PEN',period_start:'2026-12-01'};
 await mock((url,init,n)=>n===1?response([{id:A}]):response([row]),async calls=>{
  const r=await handlePilotPayments(get(),env,admin);assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.deepEqual((await r.json()).records,[row]);assert.match(calls[1].url,new RegExp('business_id=eq.'+A));assert.equal(calls[1].init.headers.Authorization,'Bearer service-mock');assert.equal(calls[1].init.redirect,'error');
 });
 await mock((url,init,n)=>n===1?response([{id:A}]):response([{...row,business_id:B}]),async()=>assert.equal((await handlePilotPayments(get(),env,admin)).status,502));
});
test('records the administrator identity, exact catalogue price, and business only after authorization',async()=>{
 await mock((url,init,n)=>n===1?response([{id:A}]):response([{...JSON.parse(init.body),id:'row'}],201),async calls=>{
  const r=await handlePilotPayments(post(),env,admin);assert.equal(r.status,201);assert.equal(calls.length,2);
  assert.deepEqual(JSON.parse(calls[1].init.body),{business_id:A,plan:'profesional',period_start:'2026-12-01',amount_minor:9900,currency:'PEN',recorded_by:ADMIN});
  assert.match(calls[1].url,/ed_pilot_payment_ledger\?select=/);assert.equal(calls[1].init.method,'POST');
 });
});
test('duplicate and unexpected upstream responses fail safely',async()=>{
 for(const [upstream,status] of [[response({},409),409],[response({},500),502],[response([],201),502],[response([{business_id:B,period_start:'2026-12-01'}],201),502]]){
  await mock((url,init,n)=>n===1?response([{id:A}]):upstream,async()=>assert.equal((await handlePilotPayments(post(),env,admin)).status,status));
 }
});
test('migration is scoped to new ledger with append-only service-role grant and unique period',()=>{
 const sql=readFileSync(new URL('../migrations/20261217_pilot_payment_ledger.sql',import.meta.url),'utf8');
 assert.match(sql,/unique\(business_id,period_start\)/i);assert.match(sql,/enable row level security/i);assert.match(sql,/revoke all .* from public, anon, authenticated, service_role/i);
 assert.match(sql,/grant select, insert on public\.ed_pilot_payment_ledger to service_role/i);assert.doesNotMatch(sql,/grant .* to (anon|authenticated)/i);
});
test('commercial links and endpoint present; production config not changed by this module',()=>{
 const commercial=readFileSync(new URL('../public/edwin-crm.html',import.meta.url),'utf8');
 const link=readFileSync(new URL('../public/crm-pilot-admin-link.js',import.meta.url),'utf8');
 const index=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
 assert.match(commercial,/href="\/crm-commercial-plans.html"/);assert.match(link,/crm-pilot-payments.html/);assert.match(link,/admin-quick-actions/);assert.match(index,/crm-pilot-admin-link.js/);assert.match(worker,/path==='\/api\/admin\/pilot-payments'\)return handlePilotPayments\(req,env,s\)/);
});
