const fs=require('fs'),vm=require('vm');
const fake=()=>({querySelector:()=>({})});const document={getElementById:fake,addEventListener(){}};
const c=vm.createContext({document,ResizeObserver:class {observe(){}}});
vm.runInContext(fs.readFileSync('desktop/renderer/office.js','utf8').replace('return {load:r=>','return {paper,invoiceStyle,load:r=>'),c);
const office=vm.runInContext('office',c);
const d={kind:'invoice',seller:'WA-Ci GbR\nAlte Kellerbergstraße 5\n73547 Lorch',customer:'Testkunde\nMusterstraße 1\n73525 Schwäbisch Gmünd',date:'2026-11-03',number:'2026-001',service:'15.05.2026 – 03.11.2026',taxId:'83083/78746',smallBusiness:true,intro:'Die vereinbarten Leistungen finden Sie nachfolgend:',lines:[{qty:1000,cents:500000,tax:0,label:'Webseite',description:'Neue Schulwebsite schule.example: eigenes CMS mit Redaktion, Rechten und Freigaben; mobilfreundlich im Designsystem; PHP, per FTP installierbar; SEO mit Sitemap; live seit 14.10.2026.'}],notes:'WA-Ci GbR\nDE89 1001 7997 7950 9800 51\nHOLVDEB1\nHolvi Payment Services Oy,\nZweigniederlassung\nDeutschland\nRechnung 2026-001'};
for(const n of [1,20]){fs.writeFileSync(require('path').join(process.env.RUNNER_TEMP,'invoice-'+n+'.html'),'<meta charset="utf-8"><style>'+office.invoiceStyle+'</style>'+office.paper({...d,lines:Array(n).fill(d.lines[0])}));}
const offer={...d,kind:'quote',notes:'',due:'2026-12-15',final:false};
fs.writeFileSync(require('path').join(process.env.RUNNER_TEMP,'offer.html'),
  '<meta charset="utf-8"><style>'+office.invoiceStyle+'</style>'+office.paper(offer));
