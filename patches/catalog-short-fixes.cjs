'use strict';
// Leistungskatalog als PDF: kurze Fassung (nur Bezeichnung, aber MIT Preisen – gleiche Preisdarstellung wie der ausführliche Katalog:
// Rabatt durchgestrichen, Intervall „netto je Monat/Jahr“) statt Ausblenden per CSS. Dazu echte Verhaltenstests.
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const file=path.join(root,'desktop/renderer/office.js');let s=fs.readFileSync(file,'utf8');
function swap(a,b){const n=s.split(a).length-1;if(n!==1)throw Error('Anker '+n+'x gefunden: '+a.slice(0,70));s=s.replace(a,()=>b);}
if(s.includes("const short=mode==='short'")){console.log('catalog short fixes: schon angewendet');}
else{
  swap("function catalogHtml(items){\n    const ref=","function catalogHtml(items,mode){\n    const short=mode==='short';\n    const ref=");
  swap("{const l=item.line;return `<div class=\"invItem\">","{const l=item.line;if(short)return `<div class=\"invItem catShort\"><span class=\"invBadge\">${i+1}</span><div><strong>${escape(l.label)}${l.annotation?' ('+escape(l.annotation)+')':''}</strong></div><strong class=\"invAmount\">${linePriceMarkup({...l,qty:1000})}${recurring(l)?'<small>netto je '+(l.period==='month'?'Monat':'Jahr')+'</small>':''}</strong></div>`;return `<div class=\"invItem\">");
  swap("<b>Leistungsübersicht</b>","<b>Leistungsübersicht${short?' (Kurzfassung)':''}</b>");
  swap("hier finden Sie eine Übersicht unserer Leistungen mit den aktuellen Preisen.","${short?'hier finden Sie eine kompakte Übersicht unserer Leistungen mit den aktuellen Preisen.':'hier finden Sie eine Übersicht unserer Leistungen mit den aktuellen Preisen.'}");
  swap("margin-top:2pt}</style>","margin-top:2pt}.invItem.catShort{padding-top:7pt;padding-bottom:7pt;align-items:center}</style>");
  swap("    let html=catalogHtml(items);\n    if(!detailed)html=html.replace('</style>','.invItem{grid-template-columns:30pt 1fr!important}.invItem em,.invAmount,.invPay,.invIntro,.invCols{display:none!important}</style>');\n","    const html=catalogHtml(items,detailed?'full':'short');\n");
  fs.writeFileSync(file,s);console.log('catalog short fixes: angewendet');
}
const testDir=path.join(root,'desktop/test');fs.mkdirSync(testDir,{recursive:true});
fs.copyFileSync(path.join(__dirname,'test-catalog-pdf.cjs'),path.join(testDir,'catalog-pdf.cjs'));
fs.copyFileSync(path.join(__dirname,'test-catalog-behavior.cjs'),path.join(testDir,'catalog-behavior.cjs'));
fs.copyFileSync(path.join(__dirname,'test-catalog-short-pdf.cjs'),path.join(testDir,'catalog-short-pdf.cjs'));
