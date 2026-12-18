import {readLimitedBody} from './read-limited-body.js';
import {getCommercialPlan} from './public/crm-commercial-plans.js';

// Admin-only ledger of externally verified pilot payments. It never charges, activates,
// renews or changes access. Disabled by default, even if the database table exists.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields='id,business_id,plan,amount_minor,currency,period_start,recorded_at';
const reply=(data,status=200,cookies=[])=>{
  const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  for(const c of cookies)headers.append('Set-Cookie',c);
  return new Response(JSON.stringify(data),{status,headers});
};
const validId=x=>typeof x==='string'&&UUID.test(x);
export function validatePilotPayment(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  // Reject extra fields, especially raw bank information and client-controlled money.
  if(Object.keys(value).some(k=>!['business_id','plan','period','verified_external'].includes(k)))return null;
  const plan=getCommercialPlan(value.plan);
  if(!validId(value.business_id)||!plan||value.verified_external!==true)return null;
  if(typeof value.period!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(value.period))return null;
  return {business_id:value.business_id.toLowerCase(),plan:value.plan,
    period_start:value.period+'-01',amount_minor:plan.amount_minor,currency:'PEN'};
}
export async function handlePilotPayments(req,env,s) {
  const cookies=Array.isArray(s?.cookies)?s.cookies:[];
  if(!s?.user||s.user.role!=='admin'||!validId(s.user.id)||typeof s.access!=='string'||!s.access)
    return reply({error:'Acceso exclusivo del administrador.'},403,cookies);
  if(env.PILOT_BILLING_ENABLED!=='true')
    return reply({error:'Registro de pagos piloto no habilitado.',enabled:false},503,cookies);
  if(!env.SUPABASE_SERVICE_ROLE_KEY||!env.SUPABASE_ANON_KEY||!env.SUPABASE_URL)
    return reply({error:'Configuración del registro pendiente.',enabled:false},503,cookies);
  const url=new URL(req.url),method=req.method.toUpperCase();
  if(method!=='GET'&&method!=='POST')return reply({error:'Método no permitido.'},405,cookies);
  let id,entry;
  if(method==='POST'){
    if(req.headers.get('Origin')!==url.origin)return reply({error:'Origen no autorizado.'},403,cookies);
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return reply({error:'Se requiere JSON.'},415,cookies);
    try { entry=validatePilotPayment(JSON.parse(await readLimitedBody(req,1024))); }
    catch(error){return reply({error:'Solicitud inválida.'},error?.code==='BODY_TOO_LARGE'?413:400,cookies);}
    if(!entry)return reply({error:'Completa empresa, plan, período y confirmación de pago externo.'},400,cookies);
    id=entry.business_id;
  }else{
    id=url.searchParams.get('business_id');
    if(!validId(id))return reply({error:'Selecciona una empresa válida.'},400,cookies);
    id=id.toLowerCase();
  }
  const base=String(env.SUPABASE_URL).replace(/\/$/,'')+'/rest/v1/';
  try {
    // Check with session JWT and RLS, before any privileged ledger read/write.
    const membership=await fetch(base+'businesses?select=id&id=eq.'+id+'&limit=1',{
      redirect:'error',headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:'Bearer '+s.access,Accept:'application/json'}});
    if(!membership.ok)return reply({error:'No se pudo verificar el acceso a la empresa.'},403,cookies);
    const allowed=await membership.json();
    if(!Array.isArray(allowed)||!allowed.some(x=>x?.id===id))return reply({error:'Empresa no autorizada.'},403,cookies);
    const key=env.SUPABASE_SERVICE_ROLE_KEY;
    const headers={apikey:key,Authorization:'Bearer '+key,Accept:'application/json'};
    if(method==='GET'){
      const r=await fetch(base+'ed_pilot_payment_ledger?select='+fields+'&business_id=eq.'+id+'&order=period_start.desc&limit=100',{redirect:'error',headers});
      if(!r.ok)return reply({error:'Registro no disponible; verifica la migración.'},503,cookies);
      const list=await r.json();
      if(!Array.isArray(list)||list.some(x=>x?.business_id!==id))return reply({error:'No se pudo verificar el resultado.'},502,cookies);
      return reply({enabled:true,records:list},200,cookies);
    }
    // Server assigns the operator, amount and currency. One immutable record per tenant/period.
    const r=await fetch(base+'ed_pilot_payment_ledger?select='+fields,{
      method:'POST',redirect:'error',headers:{...headers,'Content-Type':'application/json',Prefer:'return=representation'},
      body:JSON.stringify({...entry,recorded_by:s.user.id})
    });
    if(r.status===409)return reply({error:'Ya existe un registro para este período. Consulta el historial antes de repetir.'},409,cookies);
    if(!r.ok)return reply({error:'No se pudo registrar la confirmación.'},502,cookies);
    const rows=await r.json();
    if(!Array.isArray(rows)||rows.length!==1||rows[0]?.business_id!==id||rows[0]?.period_start!==entry.period_start)
      return reply({error:'Resultado no confirmado; consulta el historial antes de repetir.'},502,cookies);
    return reply({ok:true,record:rows[0]},201,cookies);
  }catch{return reply({error:'Registro no disponible. Consulta el historial antes de repetir.'},502,cookies);}
}
