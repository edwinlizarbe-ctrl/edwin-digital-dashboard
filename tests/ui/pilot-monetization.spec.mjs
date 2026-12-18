import {test,expect} from '@playwright/test';

test('pilot pricing: mobile comparison and local proposal, no API requests',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});
  const calls=[];await page.route('**/api/**',route=>{calls.push(route.request().url());return route.abort();});
  await page.goto('/crm-commercial-plans.html');
  await expect(page.getByRole('heading',{name:'Emprendedor'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Profesional'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Agencia'})).toBeVisible();
  await page.getByRole('button',{name:'Preparar mensaje para el plan Profesional'}).click();
  await expect(page.getByRole('textbox',{name:'Mensaje para copiar'})).toHaveValue(/Profesional.*99.*precio referencial/);
  await expect(page.getByText('No se envía ninguna solicitud desde esta página.')).toBeVisible();
  expect(calls).toHaveLength(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);
  await page.screenshot({path:testInfo.outputPath('planes-piloto-movil.png'),fullPage:true,animations:'disabled'});
});

test('pilot ledger: a client cannot display or request an admin payment form',async({page})=>{
 let requests=[];
 await page.route('**/api/**',route=>{
   requests.push(new URL(route.request().url()).pathname);
   return route.fulfill({json:{user:{role:'client'}}});
 });
 await page.goto('/crm-pilot-payments.html');
 await expect(page.getByRole('status')).toHaveText('Acceso exclusivo del administrador.');
 await expect(page.getByRole('button',{name:'Registrar pago verificado'})).toBeHidden();
 expect(requests).toEqual(['/api/me']);
});

test('pilot ledger: disabled feature prevents payment recording',async({page})=>{
 const id='11111111-1111-4111-8111-111111111111';let writes=0;
 await page.route('**/api/**',route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()==='POST')writes++;
   if(path==='/api/me')return route.fulfill({json:{user:{role:'admin'}}});
   if(path==='/api/businesses')return route.fulfill({json:{businesses:[{id,name:'Empresa ficticia'}]}});
   return route.fulfill({status:503,json:{error:'Registro de pagos piloto no habilitado.',enabled:false}});
 });
 await page.goto('/crm-pilot-payments.html');
 await page.getByLabel('Empresa autorizada').selectOption(id);
 await expect(page.getByRole('status')).toHaveText('Registro de pagos piloto no habilitado.');
 await expect(page.getByRole('button',{name:'Registrar pago verificado'})).toBeDisabled();
 expect(writes).toBe(0);
});
