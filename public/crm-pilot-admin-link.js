// The admin UI is rebuilt on navigation; add this independent entry after each render.
// It is navigation only. The /api/admin/pilot-payments handler enforces authorization.
(function(){
  'use strict';
  function addLink(){
    const menu=document.querySelector('.admin-quick-actions');
    if(!menu||menu.querySelector('[data-pilot-payments-link]'))return;
    const link=document.createElement('a');
    link.href='/crm-pilot-payments.html';
    link.className='button button-outline';
    link.dataset.pilotPaymentsLink='true';
    link.textContent='Ingresos piloto';
    menu.append(link);
  }
  window.addEventListener('edigital:render',addLink);
  addLink();
})();
