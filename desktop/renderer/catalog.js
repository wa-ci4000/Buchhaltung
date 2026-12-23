'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.serviceCatalog=api;
})(typeof window!=='undefined'?window:null,function(){
  function sortCatalogItems(items){
    return [...(items||[])].sort((a,b)=>{
      const ao=Number.isSafeInteger(a.sortOrder)?a.sortOrder:Number.MAX_SAFE_INTEGER;
      const bo=Number.isSafeInteger(b.sortOrder)?b.sortOrder:Number.MAX_SAFE_INTEGER;
      return ao-bo || Number(a.revision||0)-Number(b.revision||0) ||
        String(a.title||'').localeCompare(String(b.title||''),'de') ||
        String(a.id||'').localeCompare(String(b.id||''));
    });
  }
  function escapeHtml(value){
    return String(value??'').replace(/[&<>"']/g,char=>({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[char]));
  }
  function buildPdfHtml(items,{detailed=false,date=new Date()}={}){
    const stamp=date instanceof Date?date.toLocaleDateString('de-DE'):String(date||'');
    const entries=sortCatalogItems(items).map(item=>{
      const description=String(item.description||'').trim();
      return '<section class="service"><h2>'+escapeHtml(item.title)+'</h2>'+
        (detailed&&description?'<p>'+escapeHtml(description)+'</p>':'')+'</section>';
    }).join('');
    const subtitle=detailed?'Ausführliche Fassung':'Kurzfassung';
    return '<!doctype html><html lang="de"><head><meta charset="utf-8">'+

      '<title>Leistungskatalog – '+subtitle+'</title><style>'+
      '@page{size:A4;margin:18mm 20mm 20mm}*{box-sizing:border-box}'+
      'body{margin:0;color:#172d38;font:10.5pt/1.55 Arial,sans-serif}'+
      'header{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:12px;border-bottom:3px solid #0074ac}'+
      '.brand{font-size:10pt;font-weight:700;letter-spacing:1.5px;color:#0074ac}'+
      '.meta{font-size:8.5pt;color:#536572;text-align:right}'+
      'h1{font-size:25pt;line-height:1.2;margin:25px 0 5px;color:#172d38}'+
      '.subtitle{margin:0 0 20px;color:#536572;font-size:9pt}'+
      '.service{padding:10px 0 12px;border-bottom:1px solid #d5e0e7;break-inside:avoid}'+
      '.service h2{margin:0;font-size:13pt;line-height:1.35;color:#12364b;font-weight:700}'+
      '.service p{margin:5px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;color:#405563;font-size:10pt}'+
      'footer{margin-top:24px;padding-top:8px;border-top:1px solid #d5e0e7;color:#788894;font-size:8pt}'+
      '</style></head><body><header><div class="brand">WA—CI · LEISTUNGEN</div>'+
      '<div class="meta">Stand: '+escapeHtml(stamp)+'</div></header>'+
      '<h1>Leistungskatalog</h1><p class="subtitle">'+subtitle+'</p>'+
      entries+'<footer>WA-Ci GbR</footer></body></html>';
  }
  return {sortCatalogItems,escapeHtml,buildPdfHtml};
});
