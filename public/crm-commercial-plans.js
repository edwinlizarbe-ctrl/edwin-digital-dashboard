// Commercial pilot catalogue. Prices are proposals, NOT access entitlements or checkout offers.
// Integers in PEN minor units avoid floating point arithmetic.
export const COMMERCIAL_PLANS = Object.freeze({
  emprendedor: Object.freeze({name:'Emprendedor', amount_minor:4900, audience:'Pequeños negocios', description:'Organización de oportunidades y seguimiento comercial.'}),
  profesional: Object.freeze({name:'Profesional', amount_minor:9900, audience:'Consultores y especialistas', description:'Seguimiento y revisión periódica de resultados.'}),
  agencia: Object.freeze({name:'Agencia', amount_minor:19900, audience:'Agencias y equipos', description:'Propuesta de atención para operaciones con varios clientes.'})
});
export function getCommercialPlan(id) {
  return typeof id === 'string' && Object.hasOwn(COMMERCIAL_PLANS,id) ? COMMERCIAL_PLANS[id] : null;
}
export function formatPEN(amountMinor) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) throw new RangeError('Importe inválido');
  return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(amountMinor/100);
}
export function pilotProposal(id) {
  const plan=getCommercialPlan(id);
  if(!plan) throw new RangeError('Plan no válido');
  return 'Me interesa evaluar Edwin CRM · Plan '+plan.name+' · '+formatPEN(plan.amount_minor)+' al mes (precio referencial). Quisiera conocer la demo y confirmar disponibilidad, alcance y condiciones del piloto. No es una orden de compra ni una suscripción.';
}
