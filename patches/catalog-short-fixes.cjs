'use strict';
// Kurz-PDF des Leistungskatalogs richtig umsetzen (statt Teile per CSS auszublenden): keine Anrede ohne Text, kein „Preisangaben“-Feld
// ohne Preise, kompaktere Zeilen. Außerdem echte Verhaltenstests statt reiner Quelltext-Prüfungen.
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const file=path.join(root,'desktop/renderer/office.js');let s=fs.readFileSync(file,'utf8');
function swap(a,b){const n=s.split(a).length-1;if(n!==1)throw Error('Anker '+n+'x gefunden: '+a.slice(0,70));s=s.replace(a,()=>b);}
if(s.includes("const short=mode==='short'")){console.log('catalog short fixes: schon angewendet');}
else{
  swap("function catalogHtml(items){\n    const ref=","function catalogHtml(items,mode){\n    const short=mode==='short';\n    const ref=");
  swap("{const l=item.line;return `<div class=\"invItem\">","{const l=item.line;if(short)return `<div class=\"invItem catShort\"><span class=\"invBadge\">${i+1}</span><div><strong>${escape(l.label)}${l.annotation?' ('+escape(l.annotation)+')':''}</strong><div class=\"catShortPrice\">${money(l.cents)} netto je Einheit</div></div></div>`;return `<div class=\"invItem\">");
  swap("${field('PREISANGABEN','netto je Einheit')}","${short?field('ANSICHT','Kurzfassung'):field('PREISANGABEN','netto je Einheit')}");
  swap("</div>Sehr geehrte Damen und Herren,\n      <div class=\"invIntro\">hier finden Sie eine Übersicht","</div>${short?'<div style=\"height:12pt\"></div>':`Sehr geehrte Damen und Herren,\n      <div class=\"invIntro\">hier finden Sie eine Übersicht");
  swap("<b class=\"invAmount\">PREIS</b></div>\n      ${rows}","<b class=\"invAmount\">PREIS</b></div>`}\n      ${rows}");
  swap("      <div class=\"invPay\" style=\"margin-top:22pt\">","      ${short?'':`<div class=\"invPay\" style=\"margin-top:22pt\">");
  swap("www.wa-ci.de</div></div></div>\n      <div class=\"invFoot\">","www.wa-ci.de</div></div>`}</div>\n      <div class=\"invFoot\">");
  swap("margin-top:2pt}</style>","margin-top:2pt}.invItem.catShort .catShortPrice{font-weight:700;font-size:10pt;margin-top:3pt}.invItem.catShort{grid-template-columns:30pt 1fr;padding-top:7pt;padding-bottom:7pt;align-items:center}</style>");
  swap("    let html=catalogHtml(items);\n    if(!detailed)html=html.replace('</style>','.invItem{grid-template-columns:30pt 1fr!important}.invItem em,.invAmount,.invPay,.invIntro,.invCols{display:none!important}</style>');\n","    const html=catalogHtml(items,detailed?'full':'short');\n");
  fs.writeFileSync(file,s);console.log('catalog short fixes: angewendet');
}
const testDir=path.join(root,'desktop/test');fs.mkdirSync(testDir,{recursive:true});
fs.copyFileSync(path.join(__dirname,'test-catalog-pdf.cjs'),path.join(testDir,'catalog-pdf.cjs'));
fs.copyFileSync(path.join(__dirname,'test-catalog-behavior.cjs'),path.join(testDir,'catalog-behavior.cjs'));
