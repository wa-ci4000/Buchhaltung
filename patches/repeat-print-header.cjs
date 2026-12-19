'use strict';
// Kopfbild (Logo) auf jeder Seite von Angebot, Rechnung und Leistungskatalog (PDF) + Abstand zum oberen Seitenrand ab Seite 2.
const fs=require('fs'),path=require('path'),root=path.resolve(process.argv[2]||'.');
const rd=f=>fs.readFileSync(path.join(root,'desktop',f),'utf8'),wr=(f,s)=>fs.writeFileSync(path.join(root,'desktop',f),s);
function swap(file,oldS,newS,marker){
  const s=rd(file); if(s.includes(marker)){console.log(file+': schon angewendet');return;}
  if(s.split(oldS).length!==2)throw Error(file+': Anker nicht eindeutig: '+oldS.slice(0,60));
  wr(file,s.replace(oldS,()=>newS));console.log(file+': angepasst');
}
const HELP_OLD="  const footer = html.slice(opening.index, end);\n  const cleanHtml = html.slice(0, opening.index) + html.slice(end);\n", HELP_NEW="  const footer = html.slice(opening.index, end);\n  let cleanHtml = html.slice(0, opening.index) + html.slice(end);\n  // Kopfbild (Logo) als native PDF-Kopfzeile: erscheint auf JEDER Seite, der obere Seitenrand schafft Abstand für den Inhalt\n  let headerTemplate = '<span></span>';\n  const head = /<img\\b[^>]*class=[\"'][^\"']*\\binvHead\\b[^\"']*[\"'][^>]*>/i.exec(cleanHtml);\n  if (head) {\n    cleanHtml = cleanHtml.slice(0, head.index) + cleanHtml.slice(head.index + head[0].length);\n    headerTemplate = '<style>' +\n      'html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;}' +\n      '.invHeadWrap{display:block!important;position:fixed!important;left:0!important;right:-0.75pt!important;top:-0.75pt!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +\n      '.invHeadWrap>img{display:block!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;}' +\n      '</style><div class=\"invHeadWrap\">' + head[0] + '</div>';\n  }\n";
const RET_OLD="  return { html: cleanHtml, footerTemplate };", RET_NEW="  return { html: cleanHtml, headerTemplate, footerTemplate };";
for(const f of ['main.js','invoice-print.js']){
  swap(f,HELP_OLD,HELP_NEW,'invHeadWrap');
  swap(f,RET_OLD,RET_NEW,'headerTemplate, footerTemplate');
}
swap('main.js',"footerTemplate:printData.footerTemplate,","headerTemplate:printData.headerTemplate,footerTemplate:printData.footerTemplate,",'headerTemplate:printData.headerTemplate');
swap('renderer/office.js',"@page{size:A4;margin:0 0 1.7in 0}","@page{size:A4;margin:1.84in 0 1.7in 0}@page:first{margin:1.62in 0 1.7in 0}",'@page:first');
fs.mkdirSync(path.join(root,'desktop/test'),{recursive:true});
fs.copyFileSync(path.join(__dirname,'test-repeat-header.cjs'),path.join(root,'desktop/test/repeat-header.cjs'));
