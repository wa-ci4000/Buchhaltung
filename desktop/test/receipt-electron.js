'use strict';
const {app,BrowserWindow}=require('electron');
const path=require('node:path');
require('electron').ipcMain.handle('receiptText',async(_,a)=>({ok:true,data:await require('../src/receipt-text')(Buffer.from(a),process.env.RECEIPT_BIN)}));
const timeout=setTimeout(()=>{console.error('Zeitlimit für lokalen Belegleser');app.exit(1)},90000);
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,preload:path.join(__dirname,'../preload.js')}});
  win.webContents.on('console-message',(_,level,text)=>{if(level>=2)console.log(text)});
  await win.loadFile(path.join(__dirname,'../renderer/index.html'));
  const result=await win.webContents.executeJavaScript(`(async()=>{
    const canvas=document.createElement('canvas');canvas.width=800;canvas.height=160;
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,800,160);
    ctx.fillStyle='black';ctx.font='42px Arial';ctx.fillText('Gesamtbetrag 123,45 EUR',25,90);
    const blob=await new Promise(r=>canvas.toBlob(r));
    await receiptReader.scan(new File([blob],'beleg.png',{type:'image/png'}));
    return document.querySelector('#d_betrag').value;
  })()`);
  if(Number(result)!==123.45)throw Error('Bruttobetrag aus Bild nicht erkannt');
  clearTimeout(timeout);app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
