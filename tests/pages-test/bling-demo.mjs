export const blingDemo = `
const testBlingPanel = document.getElementById('testBlingPanel');
const testBlingRefresh = document.getElementById('testBlingRefresh');
const testBlingState = document.getElementById('testBlingState');
const testBlingDate = document.getElementById('testBlingDate');
const testBlingRows = document.getElementById('testBlingRows');
const testBlingSamples = [
 {productId:901, variantId:'test-901-Marsala-0', physical:6, virtual:4},
 {productId:902, variantId:'test-902-Royal-1', physical:5, virtual:3},
];
const testBlingDateFormat = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'medium'});
function testBlingActive(){
 return adminUnlocked && testBlingPanel.open && !document.hidden &&
   !document.getElementById('privatePanel').classList.contains('hide');
}
function testBlingRead(mode){
 if(!testBlingActive())return;
 const rows=[];
 for(const sample of testBlingSamples){
  const product=products.find(item=>item.id===sample.productId);
  const variant=product?.variants.find(item=>Object.values(item.centralRows||{}).some(row=>row.id===sample.variantId));
  const size=variant && product.sizes.find(item=>variant.centralRows[item]?.id===sample.variantId);
  if(!size){
   testBlingState.textContent='Leitura simulada indisponível. Nenhuma nova captura aplicada.';
   return;
  }
  const row=document.createElement('li');
  const title=document.createElement('strong');
  title.textContent=product.name+' · '+variant.name+' · '+size;
  const quantities=document.createElement('span');
  quantities.textContent='Físico: '+sample.physical+' · Virtual: '+sample.virtual+
    ' · Disponível no TESTE: '+currentStock(product,variant.name,size);
  row.append(title,quantities);
  rows.push(row);
 }
 const capturedAt=new Date();
 testBlingRows.replaceChildren(...rows);
 testBlingDate.dateTime=capturedAt.toISOString();
 testBlingDate.textContent=testBlingDateFormat.format(capturedAt);
 testBlingState.textContent='Leitura simulada concluída · '+mode;
}
testBlingRefresh.addEventListener('click',()=>testBlingRead('manual'));
let testBlingTimer;
testBlingPanel.addEventListener('toggle',()=>{
 clearInterval(testBlingTimer);
 if(testBlingPanel.open)testBlingTimer=setInterval(()=>testBlingRead('automática'),60_000);
});
`;

export const blingPanel = `<details id="testBlingPanel" class="settingsGroup">
 <summary>Sincronização Bling · simulação</summary>
 <div class="testBlingBody">
  <p>Dados fictícios · sem conexão comercial. A leitura automática ocorre a cada minuto com este painel aberto e visível.</p>
  <p id="testBlingState" role="status">Aguardando primeira leitura simulada.</p>
  <p>Última captura: <time id="testBlingDate">—</time></p>
  <button id="testBlingRefresh" type="button" class="secondary">Simular leitura agora</button>
  <ul id="testBlingRows" aria-label="Saldos fictícios por variante"></ul>
  <p>O saldo virtual é diagnóstico. A disponibilidade TESTE considera as reservas locais.</p>
 </div>
</details>
`;

export const blingStyles = `
#testBlingPanel{margin:12px 0;padding:14px 16px}
#testBlingPanel summary{cursor:pointer;font-weight:700;line-height:1.5}
.testBlingBody p{margin:10px 0;line-height:1.45}
#testBlingRefresh{max-width:100%;white-space:normal}
#testBlingRows{list-style:none;margin:0;padding:0}
#testBlingRows li{display:grid;gap:4px;padding:10px 0;border-bottom:1px solid var(--elody-line);overflow-wrap:anywhere}
`;
