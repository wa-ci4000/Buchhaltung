'use strict';
const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Store}=require('../src/store');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'waci-client-'));
const timeout=setTimeout(()=>app.exit(1),45000);
app.whenReady().then(async()=>{
  const store=await Store.open(tmp);store.create('Test','Kunden-Testpassphrase');
  for(const [name,fn] of Object.entries({
    state:()=>store.state(),list:()=>store.list(),cfgGet:()=>store.cfgGet(),
    business:a=>store.business(a),officeList:()=>store.officeList(),officeSave:a=>store.officeSave(a)
  }))ipcMain.handle(name,(_,a)=>({ok:true,data:fn(a)}));
  const win=new BrowserWindow({webPreferences:{preload:path.join(__dirname,'../preload.js')}});
  const wc=win.webContents,js=code=>wc.executeJavaScript(code);
  await win.loadFile(path.join(__dirname,'../renderer/index.html'));
  await js("begin(false)");
  await js("$('#menuToggle').click(); $('#nav [data-t=clients]').click(); $('#newClient').click()");
  if(!await js("document.activeElement.matches('#masterEditor [name=title]')"))throw Error('Namensfeld ohne Fokus');
  for(const [field,value] of Object.entries({title:'Testfirma',address:'Testweg 7',contact:'Frau Muster'})){
    await js("document.querySelector('#masterEditor [name="+field+"]').focus()");
    await wc.insertText(value);
  }
  await js("$('#masterEditor .btn.p').click()");
  for(let i=0;i<50&&!store.officeList().length;i++)await new Promise(r=>setTimeout(r,100));
  const customer=store.officeList()[0];
  if(customer?.title!=='Testfirma'||customer.address!=='Testweg 7'||customer.contact!=='Frau Muster')throw Error('Kundendaten fehlen');
  store.lock();win.destroy();clearTimeout(timeout);fs.rmSync(tmp,{recursive:true,force:true});app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
