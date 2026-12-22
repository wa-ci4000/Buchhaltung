const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const root=require('node:path').join(__dirname,'../renderer/');
const dom=new JSDOM(fs.readFileSync(root+'index.html','utf8'),{runScripts:'outside-only',url:'https://localhost/'});
const w=dom.window;const el=id=>w.document.getElementById(id);
let saved=[],attached=0,printed;
w.wa={officePrint:async data=>{printed=data.html},getAppVersion:async()=>'1.2.11',state:async()=>({unlocked:true,hasVault:true,user:'Test'}),list:async()=>[{id:'test',serie:'test',typ:'A',datum:'2025-01-31',wdh:'monatlich',konto:'4210',ust:0,betrag:20,posten:'Miete',files:[]}],officeList:async()=>[{id:'legacy',kind:'service',title:'Service',description:'Text'}],cfgGet:async()=>({klein:'nein'}),save:async b=>{saved.push(b);return {id:b.id||'new',serie:b.serie}},addFile:async()=>{attached++;throw Error('Anhang fehlgeschlagen')}};
w.ResizeObserver=class{observe(){}};
w.TextEncoder=TextEncoder;w.matchMedia=()=>({matches:false,addEventListener(){}});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
const vm=require('vm');
for(const t of w.document.scripts)vm.runInContext(fs.readFileSync(root+t.getAttribute('src'),'utf8'),dom.getInternalVMContext());
setTimeout(async()=>{
try{
assert.equal(el('app').hidden,false,el('lock').textContent);
assert.match(el('catalogList').textContent,/Service/);
await el('catalogPdfShort').onclick();
assert.match(printed,/Auf Anfrage/);
assert.match(printed,/Service/);
el('catalogList').querySelector('[data-office="convertService"]').click();
assert.equal(el('catalogPosition').querySelectorAll('input')[2].value,'');
await el('fort').onclick();
assert.ok(saved.length>1);assert.equal(saved[1].datum,'2025-03-31');assert.equal(saved[1].konto,'4210');assert.equal(saved[1].ust,0);
el('neu').click();el('d_betrag').value='13,25';el('d_posten').value='Test';
Object.defineProperty(el('d_files'),'files',{value:[{size:10,arrayBuffer:async()=>new ArrayBuffer(10)}],configurable:true});
await el('d_s').onclick();
assert.equal(attached,1);assert.equal(el('d_id').value,'new');
Object.defineProperty(el('d_files'),'files',{value:[]});
await el('d_s').onclick();assert.equal(saved.at(-1).id,'new');assert.equal(saved.at(-1).betrag,13.25);
console.log('UI OK',saved.length);
}finally{w.close()}
},100);
