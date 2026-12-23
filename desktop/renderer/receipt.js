'use strict';
const receiptReader=(()=>{
  const input=document.querySelector('#d_betrag'), status=document.querySelector('#receiptStatus');
  let generation=0, automatic='';
  function reset(){generation++;automatic='';status.textContent=''}
  function amount(text){
    const lines=text.split(/\r?\n/);
    const totals=new Set();
    for(let i=0;i<lines.length;i++){
      const line=lines[i];
      if(!/\b(rechnungsbetrag|rechnungsendbetrag|gesamtbetrag|endsumme|endbetrag|gesamtsumme|bruttobetrag|gesamt(?:\s+brutto)?|zu zahlen|zahlbetrag|grand total|amount due|total)\b/i.test(line)||/\b(netto|net|tax|ust|mwst|subtotal)\b/i.test(line))continue;
      const price=/(?<![\d.,-])(?:\d{1,3}(?:[.\s]\d{3})+|\d+)[,.]\d{2}(?!\d)/g;
      let candidates=line.match(price);
      if(!candidates && /^\s*(?:EUR|€)?\s*\d/.test(lines[i+1]||''))candidates=lines[i+1].match(price);
      if(candidates?.length===1){const n=candidates[0].replace(/\s/g,'');totals.add(Number(n.slice(0,-3).replace(/[.,]/g,'')+'.'+n.slice(-2)))}
    }
    return totals.size===1?[...totals][0]:null;
  }
  async function recognize(image){
      const bitmap=image instanceof HTMLCanvasElement?image:await createImageBitmap(image);
      const ratio=Math.min(1,2200/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close?.();
    if(typeof mobile!=='undefined')return amount(mobile.call('receiptText',canvas.toDataURL('image/jpeg',.92).split(',')[1]));
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    return amount(await wa.receiptText(new Uint8Array(await blob.arrayBuffer())));
  }
  async function fromPDF(file,token){
    const pdfjs=await import('./receipt-pdf.js');
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('receipt-pdf-worker.js',location.href).href;
    const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise;
    try{
      const pages=[...new Set([pdf.numPages,1,Math.max(1,pdf.numPages-1)])];
      const scans=[];
      for(const n of pages){
        if(token!==generation)return null;
        const page=await pdf.getPage(n),content=await page.getTextContent();
        let y=null,text='';
        for(const item of content.items){if(!item.str)continue;const next=item.transform[5];text+=(y===null||Math.abs(y-next)<5?' ':'\n')+item.str;y=next}
        const result=amount(text);if(result)return result;
        if(text.trim().length<100)scans.push(page);
      }
      for(const page of scans){
        if(token!==generation)return null;
        const size=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(2,2200/Math.max(size.width,size.height))});
        const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
        await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
        const result=await recognize(canvas);if(result)return result;
      }
      return null;
    }finally{await pdf.destroy()}
  }
  async function scan(file){
    const token=++generation;
    if(automatic && input.value===automatic){input.value='';input.dispatchEvent(new Event('input'))}
    automatic='';status.textContent='';
    if(!file||file.size>25e6||input.value)return;
    status.textContent='Rechnungsbetrag wird auf diesem Gerät gelesen …';
    try{
      let value=null;
      if(file.type==='application/pdf'||/\.pdf$/i.test(file.name))value=await fromPDF(file,token);
      else if(file.type.startsWith('image/'))value=await recognize(file);
      if(token!==generation || input.value)return;
      if(value>0){input.value=value.toFixed(2);input.dispatchEvent(new Event('input'));automatic=input.value;status.textContent='Bruttobetrag aus dem Beleg übernommen. Bitte prüfen.'}
      else status.textContent='Kein eindeutiger Gesamtbetrag erkannt. Bitte Betrag eintragen.';
    }catch(error){console.warn('Belegleser:',String(error?.message||error));if(token===generation)status.textContent='Beleg konnte nicht gelesen werden. Bitte Betrag eintragen.'}
  }
  input.addEventListener('input',reset);
  document.querySelector('#dlg').addEventListener('close',reset);
  document.querySelector('#d_files').addEventListener('change',e=>scan(e.target.files.length===1?e.target.files[0]:null));
  return {reset,scan,amount};
})();
