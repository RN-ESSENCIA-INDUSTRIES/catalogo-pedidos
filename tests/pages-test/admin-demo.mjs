// Inserted exclusively into the generated TEST document, never the commercial source.
export const adminDemo = `
const testAdminOrders = {
 orders:[{id:'test-order-001',numero:'TEST-001',source:'central',status:'reserved',
  customer_name:'CLIENTE TESTE 01',created_at:'2026-01-15T12:00:00Z',units:2,total:426,
  items:[{product_name:'Modelo Teste A',variant:'Marsala',size:'P = 36',qty:2,line_total:426}]},
 {id:'test-order-002',numero:'TEST-002',source:'central',status:'paid',
  customer_name:'CLIENTE TESTE 02',created_at:'2026-01-14T12:00:00Z',units:1,total:213,
  items:[{product_name:'Modelo Teste B',variant:'Royal',size:'M = 38',qty:1,line_total:213}]}],
 summary:{orders:1,units:1,total:213}};
const testAdminClients={clients:[
 {user_id:'test-client-001',full_name:'CLIENTE TESTE 01',email:'cliente01@example.invalid',is_vip:true,wholesale_no_min:false,created_at:'2026-01-01',orders_count:1,units_total:2,spent_total:426,custom_prices:{}},
 {user_id:'test-client-002',full_name:'CLIENTE TESTE 02',email:'cliente02@example.invalid',is_vip:false,wholesale_no_min:false,created_at:'2026-01-01',orders_count:1,units_total:1,spent_total:213,custom_prices:{}}
]};
almamackRpc=async function(name){
 if(!adminUnlocked||name!=='catalog_v13_admin_orders')throw new Error('Operação indisponível no TESTE');
 return structuredClone({...testAdminOrders,orders:[...testReservations.values(),...testAdminOrders.orders]});
};
api=async function(path){if(adminUnlocked&&path==='rpc/almamack_admin_list_clients')return structuredClone(testAdminClients);throw new Error('Operação indisponível no TESTE')};
// Preview permission for the visual identity screen only; no role or authentication claims.
canEditVisualIdentity=()=>adminUnlocked;
checkSupabaseSettingsConnection=async function(){
 setSupabaseSettingsState('bad','TESTE — sem conexão comercial');
 document.getElementById('supabaseSettingsHint').textContent='TESTE — integração comercial desativada';
 return false;
};
function testAdminOpen(){
 closeAccountDrawer();closeLogin();adminUnlocked=true;
 openSettings();testLockAdminControls();
}
openPrivateArea=testAdminOpen;
openAdminFromDrawer=testAdminOpen;
openOrdersSettings=function(){
 if(!adminUnlocked)return;
 ordersPanelOpen=true;document.getElementById('ordersAdmin').classList.remove('hide');
 document.body.classList.add('modal-open');loadAdminOrders();
};
openOwnerSecurity=function(){
 if(!adminUnlocked)return;
 document.getElementById('ownerSecurityModal').classList.remove('hide');
 document.getElementById('ownerInitBox').classList.add('hide');
 document.getElementById('ownerActiveBox').classList.remove('hide');
 document.getElementById('ownerSecurityStatus').textContent='DEMONSTRAÇÃO · Nenhuma conta Owner autenticada. Campos e ações de segurança bloqueados.';
 document.body.classList.add('modal-open');
 testLockAdminControls();
};
const testAdminPanels=['privatePanel','admin','ordersAdmin','clientsAdmin','visualMediaAdmin','visualIdentityAdmin','ownerSecurityModal'];
const testAdminNavigation=new Set(['closeSettings()','openProductsSettings()','openOrdersSettings()','openClientsSettings()','openOwnerSecurity()','openVisualIdentitySettings()','openVisualMediaSettings()','logoutAdmin()','loadAdminOrders()','loadAdminClients()','closeOwnerSecurity()',
 ...testAdminPanels.map(id=>"closeAdminSubpage('"+id+"')")]);
function testLockAdminControls(){
 for(const id of testAdminPanels){
  const panel=document.getElementById(id);if(!panel)continue;
  // Default deny: new inputs/buttons remain unavailable until reviewed.
  for(const el of panel.querySelectorAll('input,textarea,select,button')){
   const allowed=el===testBlingRefresh||el.id==='visualMediaProduct'||(el.tagName==='BUTTON'&&testAdminNavigation.has(el.getAttribute('onclick')));
   if(!allowed&&!el.disabled)el.disabled=true;
  }
 }
}
for(const id of testAdminPanels){
 const panel=document.getElementById(id);
 const badge=document.createElement('div');
 badge.className='testAdminBadge';badge.textContent='AMBIENTE TESTE · DEMONSTRAÇÃO / SOMENTE CONSULTA';
 (panel.querySelector('.adminWorkspaceHeader')||panel.querySelector('.appDialog')).appendChild(badge);
 new MutationObserver(testLockAdminControls).observe(panel,{childList:true,subtree:true});
}
// Do not offer real integrations, downloads or security operations even if invoked directly.
connectCentralAdmin=testUnavailable;runCentralMigration=testUnavailable;
migrateCatalogToCentral=testUnavailable;syncCatalogNow=testUnavailable;
exportData=testUnavailable;downloadUpdatedHTML=testUnavailable;
initializeOwner=testUnavailable;changeOwnerRecoveryKey=testUnavailable;
saveStaffAccess=testUnavailable;removeStaffAccess=testUnavailable;
catalogV13AdminAction=testUnavailable;
testLockAdminControls();
`;
