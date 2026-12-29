export const currentVersionPlaceholder = 'TEST_BUILD_VERSION_PLACEHOLDER';

export const updateNotice = `
const testBuildVersion = '${currentVersionPlaceholder}';
const testUpdateBanner = document.getElementById('testUpdateBanner');
const testUpdateButton = document.getElementById('testUpdateRefresh');
const testUpdateMessage = document.getElementById('testUpdateMessage');
const testOrderNotice = document.getElementById('testOrderUpdateNotice');
const testOrderView = document.getElementById('pedido');
const testProcessingView = document.getElementById('orderProcessing');
const testConfirmationView = document.getElementById('appModal');
let testUpdateAvailable = false;
let testVersionCheckInProgress = false;

function testUpdateBlocked(){
 return order.length>0 || checkoutBusy ||
   [testOrderView,testProcessingView,testConfirmationView].some(view=>!view.classList.contains('hide'));
}

function renderTestUpdateNotice(){
 const blocked=testUpdateBlocked();
 testUpdateBanner.hidden=!testUpdateAvailable;
 testOrderNotice.hidden=!testUpdateAvailable;
 testUpdateButton.disabled=blocked;
 const message=blocked?'Você pode atualizar depois de concluir o pedido.':'Atualize a página para finalizar.';
 if(testUpdateMessage.textContent!==message)testUpdateMessage.textContent=message;
}

async function checkTestBuildVersion(){
 if(document.visibilityState!=='visible'||testVersionCheckInProgress)return;
 testVersionCheckInProgress=true;
 try{
   // Only the generated public version marker can be requested. The catalog's fetch stays blocked.
   const response=await globalThis.fetch('/version.json',{
     cache:'no-store',credentials:'omit',mode:'same-origin',redirect:'error',
     signal:AbortSignal.timeout(5000)
   });
   if(!response.ok)return;
   const {version}=await response.json();
   if(typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version))return;
   testUpdateAvailable=version!==testBuildVersion;
   renderTestUpdateNotice();
 }catch{
   // A failed check has no effect on the catalog or the current order.
 }finally{
   testVersionCheckInProgress=false;
 }
}

testUpdateButton.addEventListener('click',()=>{
 if(testUpdateAvailable&&!testUpdateBlocked())location.reload();
});
const testNoticeObserver = new MutationObserver(renderTestUpdateNotice);
testNoticeObserver.observe(document.getElementById('headerCartCount'),{childList:true,characterData:true,subtree:true});
for(const view of [testOrderView,testProcessingView,testConfirmationView]){
 testNoticeObserver.observe(view,{attributes:true,attributeFilter:['class']});
}
renderTestUpdateNotice();
document.addEventListener('visibilitychange',checkTestBuildVersion);
setInterval(checkTestBuildVersion,60000);
`;

export const updateBanner = `<div id="testUpdateBanner" hidden>
 <div role="status"><strong>Nova atualização do sistema.</strong> <span id="testUpdateMessage"></span></div>
 <button type="button" id="testUpdateRefresh">Atualizar página</button>
</div>`;

export const orderNotice = `<p id="testOrderUpdateNotice" role="status" hidden>Nova atualização do sistema. Você pode atualizar depois de concluir o pedido.</p>`;

export const updateStyles = `
#testUpdateBanner[hidden],#testOrderUpdateNotice[hidden]{display:none!important}
.compactFashionHeader:has(#testUpdateBanner:not([hidden])){flex-direction:column!important;height:auto!important;gap:4px}
#testUpdateBanner,#testOrderUpdateNotice{color:#fff;background:#671b2b;padding:8px 12px;border-radius:6px;font:500 13px/1.4 system-ui,sans-serif}
#testUpdateBanner{box-sizing:border-box;width:min(calc(100% - 16px),1160px);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px 12px}
#testUpdateRefresh{background:#fff;color:#671b2b;border:1px solid #fff;border-radius:5px;padding:6px 12px;font:700 13px/1.4 system-ui,sans-serif}
#testUpdateRefresh:disabled{opacity:.75;cursor:not-allowed}
#testOrderUpdateNotice{margin:0 0 10px}
`;
