"""Exercise the real WebView bridge on an isolated emulator."""
import json,os,urllib.request
from websocket import create_connection
page=json.load(urllib.request.urlopen('http://localhost:19222/json/list'))[0]
ws=create_connection(page['webSocketDebuggerUrl'],suppress_origin=True,timeout=120)
script="""(async()=>{
 await wa.create({user:'Emulator',pass:'nur-zum-testen-23'});
 const {id}=await wa.save({typ:'A',datum:'2026-06-01',betrag:2.75,ust:0,konto:'4980',posten:'Android-Test'});
 await wa.addFile({buchungId:id,name:'test.txt',mime:'text/plain',data:new Uint8Array([1,2,3])});
 await wa.lock();await wa.unlock({pass:'nur-zum-testen-23'});
 const rows=await wa.list();
 if(rows.length!==1||rows[0].betrag!==2.75||rows[0].files.length!==1)throw Error('Buchung fehlt');
 await begin(false);
 if(!document.querySelector('#buch').classList.contains('on'))throw Error('Startansicht');
 document.querySelector('#menuToggle').click();document.querySelector('#nav [data-t=clients]').click();
 if(document.querySelector('#sideMenu').open)throw Error('Navigation bleibt geöffnet');
 tab('clients');document.querySelector('#newClient').click();
 const master=document.querySelector('#masterEditor form');master.elements.title.value='Muster GmbH';
 master.elements.address.value='Musterstraße 1';master.querySelector('.btn.p').click();
 await until(()=>!document.querySelector('#masterEditor').open);
 tab('projects');document.querySelector('#newProject').click();master.elements.title.value='Webseite';
 master.elements.customerId.selectedIndex=1;master.querySelector('[name=links]').checked=true;master.querySelector('.btn.p').click();
 await until(()=>!document.querySelector('#masterEditor').open);
 if(!document.querySelector('#projectsList').textContent.includes('test.txt'))throw Error('Projektbeleg fehlt');
 tab('tasks');document.querySelector('#taskNew').click();
 document.querySelector('#taskEditor [name=title]').value='Termin planen';
 document.querySelector('#taskEditor form').requestSubmit(document.querySelector('#taskEditor .btn.p'));
 await until(()=>!document.querySelector('#taskEditor').open);
 if(!document.querySelector('#taskList').textContent.includes('Termin planen'))throw Error('Aufgabe fehlt');
 tab('quotes');document.querySelector('#quoteNew').click();
 const df=document.querySelector('#docEditor form');df.elements.customer.value='Testkunde';df.elements.seller.value='Testfirma';
 const pos=document.querySelectorAll('.position input');pos[0].value='Beratung';pos[1].value='2';pos[2].value='50';
 document.querySelector('.billingPeriod').value='month';
 df.requestSubmit(df.querySelector('button.btn.p'));
 await until(()=>!document.querySelector('#docEditor').open);
 const quote=(await wa.officeList()).find(d=>d.kind==='quote');
 if(!quote || quote.lines[0].period!=='month'||quote.lines[0].cents!==5000)throw Error('Angebot fehlt');
 document.querySelector('#quoteList [data-office=view]').click();
 if(!document.querySelector('#paper').textContent.includes('100,00'))throw Error('Gesamtbetrag fehlt');
 const offer=document.querySelector('#paper .invoicePage');
 if(!offer?.querySelector('.invTitle')||!offer.textContent.includes('GÜLTIGKEIT')||/Entwurf|ZAHLUNGSZIEL/.test(offer.textContent))throw Error('Angebotslayout fehlerhaft');
 if(!document.querySelector('#paper img')||document.querySelector('#paper').textContent.includes('IBAN'))throw Error('Angebotsvorlage fehlerhaft');
 document.querySelector('#docPreview').close();
 document.querySelector('#quoteList [data-office=convert]').click();
 document.querySelector('#addPosition').click();
 const newRow=document.querySelector('#positions').lastElementChild;
 newRow.querySelector('input').value='Einrichtung';
 newRow.querySelector('.bar button').click();
 df.querySelector('.btn.p').click();
 await until(()=>!document.querySelector('#docEditor').open);
 const invoice=(await wa.officeList()).find(x=>x.kind==='invoice');
 if(invoice?.lines[0].label!=='Einrichtung'||invoice.lines[1].period!=='month'||invoice.sourceNumber!==quote.number)throw Error('Umwandlung oder Reihenfolge fehlerhaft');
 const originalConfirm=window.confirm;window.confirm=()=>true;
 try{document.querySelector('#quoteList [data-office=deleteQuote]').click();await until(()=>!document.querySelector('#quoteList [data-office=deleteQuote]'))}finally{window.confirm=originalConfirm}
 if((await wa.officeList()).some(x=>x.id===quote.id))throw Error('Angebot nach Löschung sichtbar');
 await begin(false);tab('invoices');document.querySelector('#invoiceList [data-office=view]').click();
 const page=document.querySelector('#paper .invoicePage');
 const vw=document.querySelector('#paperViewport');
 if(document.querySelector('#paperZoom').value!=='fit')throw Error('Standardzoom fehlt');
 if(Math.abs(page.getBoundingClientRect().width-vw.clientWidth)>2)throw Error('Breitenanpassung: '+page.getBoundingClientRect().width+' / '+vw.clientWidth);
 const zoom=document.querySelector('#paperZoom');zoom.value='2';zoom.dispatchEvent(new Event('change'));
 if(vw.scrollWidth<=vw.clientWidth)throw Error('Vergrößerung fehlgeschlagen');
 if(!page || page.textContent.includes('Entwurf') || (page.textContent.match(/HOLVDEB1/g)||[]).length!==1)throw Error('Rechnungsdruck fehlerhaft');
 document.querySelector('#docPreview').close();
 tab('buch');
 document.querySelector('#neu').click();
 const receipt=Uint8Array.from(atob(PDF_FIXTURE),c=>c.charCodeAt(0));
 await receiptReader.scan(new File([receipt],'rechnung.pdf',{type:'application/pdf'}));
 if(Number(document.querySelector('#d_betrag').value)!==5000)throw Error('PDF-Lesen: '+document.querySelector('#receiptStatus').textContent);
 document.querySelector('#d_betrag').value='';
 const sample=document.createElement('canvas');sample.width=800;sample.height=140;
 const ctx=sample.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,800,140);ctx.fillStyle='black';ctx.font='40px sans-serif';ctx.fillText('Gesamtbetrag 123,45 EUR',20,90);
 let scanError='';const warn=console.warn;console.warn=(...a)=>{scanError=a.join(' ');warn(...a)};
 const photo=await new Promise(r=>sample.toBlob(r));
 await receiptReader.scan(new File([photo],'rechnung.png',{type:'image/png'}));
 if(Number(document.querySelector('#d_betrag').value)!==123.45)throw Error('Foto-Lesen '+scanError+': '+document.querySelector('#receiptStatus').textContent);
 document.querySelector('#openReceiptCamera').click();
 async function until(test){for(let i=0;i<200;i++){if(test())return;await new Promise(r=>setTimeout(r,100))}throw Error('Kamera-Test: '+document.querySelector('#d_err').textContent)}
 await until(()=>document.querySelector('#receiptCamera video').videoWidth>0 && !document.querySelector('#takeReceipt').disabled);
 document.querySelector('#takeReceipt').click();
 await until(()=>receiptCamera.photos.length===1);
 if(receiptCamera.photos[0].type!=='image/jpeg'||!receiptCamera.photos[0].size)throw Error('JPEG fehlt');
 document.querySelector('#d_betrag').value='4.25';
 document.querySelector('#d_posten').value='Fotobeleg';
 document.querySelector('#d_s').click();
 await until(()=>!document.querySelector('#dlg').open);
 const photoRow=(await wa.list()).find(b=>b.posten==='Fotobeleg');
 if(photoRow?.files[0]?.mime!=='image/jpeg')throw Error('Fotoanhang fehlt');
 document.querySelector('#fingerprint').value=PIN_VALUE;
 ST=await wa.setSftp({enabled:true,host:'127.0.0.1',user:'wacisftptest',port:22824,folder:'.',auth:'password'});
 for(const remember of [false,true]){
   const running=doSync();
   if(!document.querySelector('#syncb[aria-busy=true]:disabled'))throw Error('Sync-Anzeige fehlt');
   await until(()=>document.querySelector('#sfPrompt').open);
   document.querySelector('#sfPassword').value=SECRET_VALUE;
   document.querySelector('#sfRemember').checked=remember;
   document.querySelector('#sfPrompt').close('ok');
   await running;
   if(document.querySelector('#syncb').disabled)throw Error('Sync-Anzeige blieb aktiv');
   const status=await wa.state();
   if(!status.lastSync || status.hasSftpPassword!==remember)throw Error('SFTP-Passwortdialog fehlgeschlagen: '+document.querySelector('#toast').textContent);
 }
 const last=(await wa.state()).lastSync;
 tab('clients');document.querySelector('#newClient').click();master.elements.title.value='Auto-Sync Test';master.querySelector('.btn.p').click();
 await until(()=>!document.querySelector('#masterEditor').open);
 await until(()=>!localStorage.getItem(pendingKey)&&!document.querySelector('#syncb').disabled);
 if((await wa.state()).lastSync<=last)throw Error('Kunde wurde nicht automatisch synchronisiert');
 await wa.lock();await wa.unlock({pass:'nur-zum-testen-23'});
 await wa.sync({});
 return true;
})()"""
import base64
from pathlib import Path
script=script.replace("PDF_FIXTURE",json.dumps(base64.b64encode((Path(os.environ["RUNNER_TEMP"])/"invoice-1.pdf").read_bytes()).decode()))
script=script.replace("PIN_VALUE",json.dumps(os.environ["TEST_HOST_PIN"])).replace("SECRET_VALUE",json.dumps(os.environ["TEST_SFTP_SECRET"]))
ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':script,'returnByValue':True,'awaitPromise':True}}))
while True:
    msg=json.loads(ws.recv())
    if msg.get('id')==1:
        if msg.get('result',{}).get('result',{}).get('value') is not True:raise RuntimeError(msg)
        print('Android-Tresor, Buchung, Anhang, Entsperren und Fotoaufnahme erfolgreich.')
        break
