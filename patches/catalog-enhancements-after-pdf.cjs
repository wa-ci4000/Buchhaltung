'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const rd=f=>fs.readFileSync(path.join(root,'desktop',f),'utf8'),wr=(f,s)=>fs.writeFileSync(path.join(root,'desktop',f),s);
function once(file,a,b){let s=rd(file),n=s.split(a).length-1;if(n!==1)throw Error(file+': anchor count '+n);wr(file,s.replace(a,b));}
// Keep the existing WA-Ci PDF design and turn its single export into two variants.
once('renderer/index.html',
'<button id="catalogPdf" class="btn" type="button">Als PDF exportieren</button>',
'<button id="catalogPdfShort" class="btn" type="button">Kurz-PDF</button><button id="catalogPdfDetailed" class="btn" type="button">Ausführliches PDF</button>');
once('renderer/index.html','<div id="catalogList"></div></section>','<p class="note">Bausteine per Drag &amp; Drop oder mit den Pfeilen sortieren. Die Reihenfolge wird gespeichert.</p><div id="catalogList"></div></section>');
// Persist explicit order in the existing catalogItem data model.
once('src/store.js',"data={kind,number:old.number,deleted:true};","data={kind,number:old.number,deleted:true,...(kind==='catalogItem'?{sortOrder:Number.isSafeInteger(old.sortOrder)?old.sortOrder:0}:{})};");
once('src/store.js',"data={kind,title,line:a.line};","data={kind,title,line:a.line,sortOrder:Number.isSafeInteger(a.sortOrder)&&a.sortOrder>=0?a.sortOrder:0};");
// Stable order: old entries stay alphabetical until the first manual reorder migrates all entries.
once('renderer/office.js',
"  function catalogItems(){return records.filter(r=>r.kind==='catalogItem').sort((a,b)=>a.title.localeCompare(b.title,'de'));}",
"  function catalogItems(){const items=records.filter(r=>r.kind==='catalogItem');const complete=items.every(item=>Number.isSafeInteger(item.sortOrder)&&item.sortOrder>=0);return items.sort((a,b)=>complete?(a.sortOrder-b.sortOrder||a.title.localeCompare(b.title,'de')):a.title.localeCompare(b.title,'de'));}");
once('renderer/office.js',
"    const items=records.filter(r=>r.kind==='catalogItem').sort((a,b)=>a.title.localeCompare(b.title,'de'));",
"    const items=catalogItems();");
once('renderer/office.js',
"    el('catalogList').innerHTML=items.map(item=>'<div class=\"office-row\"><div><strong>'+escape(item.title)+'</strong><p>'+",
"    el('catalogList').innerHTML=items.map((item,index)=>'<article class=\"office-row catalog-row\" draggable=\"true\" data-catalog-row=\"'+escape(item.id)+'\"><div><strong>'+escape(item.title)+'</strong><p>'+");
once('renderer/office.js',
"money(item.line.cents)+' netto je Einheit</p></div><div>'+button('Bearbeiten','editCatalog',item.id)+button('Löschen','deletePreset',item.id)+'</div></div>').join('')",
"money(item.line.cents)+' netto je Einheit</p></div><div class=\"catalog-actions\"><button type=\"button\" class=\"btn\" data-catalog-move=\"up\" data-id=\"'+escape(item.id)+'\" '+(index===0?'disabled':'')+'>↑</button><button type=\"button\" class=\"btn\" data-catalog-move=\"down\" data-id=\"'+escape(item.id)+'\" '+(index===items.length-1?'disabled':'')+'>↓</button>'+button('Bearbeiten','editCatalog',item.id)+button('Löschen','deletePreset',item.id)+'</div></article>').join('')");
once('renderer/office.js',"    editing={id,revision,kind:'catalogItem'};","    editing={id,revision,kind:'catalogItem',sortOrder:Number.isSafeInteger(item.sortOrder)?item.sortOrder:catalogItems().length};");
// Add drag-and-drop persistence and export buttons.
const insert=[
"  async function exportCatalogPdf(detailed){",
"    const items=catalogItems();if(!items.length){alert('Der Leistungskatalog ist leer. Lege zuerst Bausteine an.');return}",
"    let html=catalogHtml(items);",
"    if(!detailed)html=html.replace('</style>','.invItem{grid-template-columns:30pt 1fr!important}.invItem em,.invAmount,.invPay,.invIntro,.invCols{display:none!important}</style>');",
"    const btn=el(detailed?'catalogPdfDetailed':'catalogPdfShort');btn.disabled=true;",
"    try{await wa.officePrint({name:'WA-Ci-Leistungskatalog-'+(detailed?'ausfuehrlich':'kurz')+'-'+today(),html})}catch(err){alert(err.message)}finally{btn.disabled=false}",
"  }",
"  let draggedCatalogId=null;",
"  async function persistCatalogOrder(items){",
"    try{for(let index=0;index<items.length;index++){const item=items[index];if(item.sortOrder===index)continue;const updated=await savedChange(wa.officeSave({...item,sortOrder:index}));records=records.filter(record=>record.id!==updated.id);records.push(updated)}render()}",
"    catch(error){alert('Die Reihenfolge konnte nicht vollständig gespeichert werden: '+error.message);render()}",
"  }",
"  async function moveCatalog(id,delta){const items=catalogItems(),from=items.findIndex(item=>item.id===id),to=from+delta;if(from<0||to<0||to>=items.length)return;const [item]=items.splice(from,1);items.splice(to,0,item);await persistCatalogOrder(items)}",
"  function attachCatalogInteractions(){const list=el('catalogList');if(!list||typeof list.addEventListener!=='function')return;",
"    list.addEventListener('click',async event=>{const button=event.target.closest('[data-catalog-move]');if(!button)return;const item=catalogItems().find(candidate=>candidate.id===button.dataset.id);if(!item)return;button.disabled=true;await moveCatalog(item.id,button.dataset.catalogMove==='up'?-1:1)});",
"    list.addEventListener('dragstart',event=>{const row=event.target.closest('[data-catalog-row]');if(!row)return;draggedCatalogId=row.dataset.catalogRow;if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',draggedCatalogId)}row.classList.add('is-dragging')});",
"    list.addEventListener('dragover',event=>{const row=event.target.closest('[data-catalog-row]');if(!row||!draggedCatalogId)return;event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';list.querySelectorAll('.drop-target').forEach(node=>node.classList.remove('drop-target'));if(row.dataset.catalogRow!==draggedCatalogId)row.classList.add('drop-target')});",
"    list.addEventListener('drop',async event=>{const row=event.target.closest('[data-catalog-row]');if(!row||!draggedCatalogId)return;event.preventDefault();const dragged=draggedCatalogId,targetId=row.dataset.catalogRow;draggedCatalogId=null;list.querySelectorAll('.is-dragging,.drop-target').forEach(node=>node.classList.remove('is-dragging','drop-target'));if(dragged===targetId)return;const items=catalogItems(),from=items.findIndex(item=>item.id===dragged);if(from<0)return;const [item]=items.splice(from,1),target=items.findIndex(entry=>entry.id===targetId);if(target<0)return;items.splice(target,0,item);await persistCatalogOrder(items)});",
"    list.addEventListener('dragend',()=>{draggedCatalogId=null;list.querySelectorAll('.is-dragging,.drop-target').forEach(node=>node.classList.remove('is-dragging','drop-target'))});",
"  }",
"  attachCatalogInteractions();",
"  function renderComparison(){"
].join('\n');
once('renderer/office.js',"  function renderComparison(){",insert);
once('renderer/office.js',
"  el('catalogPdf').onclick=async()=>{\n    const items=catalogItems(),btn=el('catalogPdf');\n    if(!items.length){alert('Der Leistungskatalog ist leer. Lege zuerst Bausteine an.');return}\n    btn.disabled=true;\n    try{await wa.officePrint({name:'WA-Ci-Leistungskatalog-'+today(),html:catalogHtml(items)})}catch(err){alert(err.message)}finally{btn.disabled=false}\n  };",
"  el('catalogPdfShort').onclick=()=>exportCatalogPdf(false);\n  el('catalogPdfDetailed').onclick=()=>exportCatalogPdf(true);");
fs.appendFileSync(path.join(root,'desktop/renderer/style.css'),'\n.catalog-row{gap:12px}.catalog-row[draggable="true"]{cursor:grab}.catalog-row.is-dragging{opacity:.45}.catalog-row.drop-target{border-top:3px solid var(--ac)}.catalog-actions{display:flex;flex-wrap:wrap;align-items:center;gap:4px}.catalog-actions .btn{margin:0}\n');
const testDir=path.join(root,'desktop/test');fs.mkdirSync(testDir,{recursive:true});
fs.writeFileSync(path.join(testDir,'catalog-pdf.cjs'),"'use strict';const a=require('assert'),fs=require('fs');const h=fs.readFileSync('renderer/index.html','utf8'),o=fs.readFileSync('renderer/office.js','utf8');a(h.includes('id=\"catalogPdfShort\"')&&h.includes('id=\"catalogPdfDetailed\"'),'Both PDF variants must be present');a(o.includes('catalogHtml(items)'),'Existing WA-Ci PDF layout must be reused');a(o.includes('.invItem em,.invAmount,.invPay,.invIntro,.invCols{display:none!important}'),'Short PDF must contain headings only');console.log('Katalog-PDF-Varianten OK');");
fs.writeFileSync(path.join(testDir,'catalog-button.cjs'),"'use strict';const a=require('assert'),fs=require('fs');const o=fs.readFileSync('renderer/office.js','utf8'),s=fs.readFileSync('src/store.js','utf8');a(o.includes('draggable=\"true\"')&&o.includes('persistCatalogOrder'),'Drag & Drop and persistent order must be implemented');a(s.includes('sortOrder:Number.isSafeInteger(a.sortOrder)'),'Store must persist catalog order');console.log('Katalog-Sortierung OK');");
console.log('catalog enhancements applied');
