
function prepareInvoicePrintHtml(html) {
  if (typeof html !== 'string' || !html.length) throw new TypeError('Invoice print: expected non-empty HTML.');
  const opening = /<div\b[^>]*class=["'][^"']*\binvFoot\b[^"']*["'][^>]*>/i.exec(html);
  if (!opening) throw new Error('Invoice print: .invFoot element was not found.');
  const tokens = /<\/?div\b[^>]*>/ig;
  tokens.lastIndex = opening.index + opening[0].length;
  let depth = 1, end = -1, token;
  while ((token = tokens.exec(html))) {
    if (/^<\s*\/div\b/i.test(token[0])) depth--;
    else if (!/\/\s*>$/.test(token[0])) depth++;
    if (depth === 0) { end = tokens.lastIndex; break; }
  }
  if (end < 0) throw new Error('Invoice print: .invFoot closing element is missing.');
  const footer = html.slice(opening.index, end);
  let cleanHtml = html.slice(0, opening.index) + html.slice(end);
  // Kopfbild (Logo) als native PDF-Kopfzeile: erscheint auf JEDER Seite, der obere Seitenrand schafft Abstand für den Inhalt
  let headerTemplate = '<span></span>';
  const head = /<img\b[^>]*class=["'][^"']*\binvHead\b[^"']*["'][^>]*>/i.exec(cleanHtml);
  if (head) {
    cleanHtml = cleanHtml.slice(0, head.index) + cleanHtml.slice(head.index + head[0].length);
    headerTemplate = '<style>' +
      'html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;}' +
      '.invHeadWrap{display:block!important;position:fixed!important;left:0!important;right:-0.75pt!important;top:-0.75pt!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
      '.invHeadWrap>img{display:block!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;}' +
      '</style><div class="invHeadWrap">' + head[0] + '</div>';
  }
  if (!cleanHtml.includes('</article>')) throw new Error('Invoice print: invoice article is not closed.');
  const footerTemplate = '<style>' +
    'html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;}' +
    '.invFoot{display:block!important;position:fixed!important;left:0!important;right:-0.75pt!important;bottom:-1.5pt!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;box-sizing:border-box!important;break-inside:avoid!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.invFoot>img{display:block!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;}' +
    '.invTax{position:absolute!important;left:67.2%!important;top:56%!important;font:7.6pt/12pt Arial,sans-serif!important;color:white!important;}' +
    '</style>' + footer;
  return { html: cleanHtml, headerTemplate, footerTemplate };
}

'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path'), fs = require('fs');
const { Store } = require('./src/store');

// Windows-Portable: Daten neben der .exe; sonst im Benutzerprofil (macOS: ~/Library/Application Support/wa-ci-buchhaltung/daten)
const dataDir = process.env.PORTABLE_EXECUTABLE_DIR ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'daten') : path.join(app.getPath('userData'), 'daten');
let win, store, profiles;
autoUpdater.autoDownload=true; autoUpdater.autoInstallOnAppQuit=true; autoUpdater.allowPrerelease=false;
let updaterBusy=false,updaterBusySince=0,updaterPhase='';
function updaterStatus(state,extra={}){if(win&&!win.isDestroyed())win.webContents.send('update-status',{state,...extra});}
autoUpdater.on('checking-for-update',()=>updaterStatus('checking'));
autoUpdater.on('update-available',i=>{updaterPhase='download';updaterStatus('available',{version:i.version});});
autoUpdater.on('update-not-available',i=>{updaterBusy=false;updaterStatus('current',{version:i.version||app.getVersion()});});
autoUpdater.on('download-progress',p=>updaterStatus('downloading',{percent:Math.round(p.percent||0)}));
autoUpdater.on('update-downloaded',async i=>{updaterBusy=false;updaterStatus('downloaded',{version:i.version});const r=await dialog.showMessageBox(win,{type:'info',title:'Update bereit',message:'WA-Ci Buchhaltung '+i.version+' wurde geladen.',detail:'Die Installation startet nach deiner Bestätigung. Deine Tresordaten bleiben erhalten.',buttons:['Jetzt neu starten und installieren','Später'],defaultId:0,cancelId:1});if(r.response===0)autoUpdater.quitAndInstall(false,true);});
autoUpdater.on('error',e=>{updaterBusy=false;updaterStatus('error',{message:e.message||String(e)});});

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// macOS braucht ein Anwendungsmenü, sonst funktionieren Cmd+C/V/X/A/Z und Cmd+Q nicht
function setMenu() {
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
}

function createWindow() {
  win = new BrowserWindow({ width: 1280, height: 860, minWidth: 900, minHeight: 600, backgroundColor: '#f6f5f1', title: 'WA-Ci Buchhaltung',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

const handle = (name, fn) => ipcMain.handle(name, async (_e, arg) => { try { return { ok: true, data: await fn(arg || {}) }; } catch (e) { return { ok: false, error: e.message || String(e) }; } });
const buf = d => Buffer.from(d.buffer ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : d);
handle('checkForUpdates',async()=>{if(!app.isPackaged)return {state:'development'};if(process.platform==='darwin')return {state:'mac-signing-required'};if(process.platform==='win32'&&process.env.PORTABLE_EXECUTABLE_DIR)return {state:'portable'};if(updaterBusy&&!(updaterPhase==='check'&&Date.now()-updaterBusySince>90000))return {state:'checking'};updaterBusy=true;updaterPhase='check';updaterBusySince=Date.now();try{await require('./src/update-feed')(autoUpdater,require('electron').net);const r=await autoUpdater.checkForUpdates();if(r&&r.updateInfo&&r.isUpdateAvailable===false){updaterBusy=false;updaterStatus('current',{version:r.updateInfo.version});}return {state:'checking'};}catch(e){updaterBusy=false;throw e;}});
handle('getAppVersion',()=>app.getVersion());

handle('receiptText',a=>{
  store.need();const bytes=buf(a);if(!bytes.length||bytes.length>24e6)throw Error('Ungültige Bildgröße.');
  const dir=app.isPackaged?path.join(process.resourcesPath,'sftp'):path.join(__dirname,'native',process.platform+'-'+process.arch);
  return require('./src/receipt-text')(bytes,dir);
});
handle('profiles',()=>profiles.list());
handle('switchProfile',a=>{if(syncing)throw Error('Abgleich läuft.');store=profiles.select(a.id,a.name);return true});
handle('factoryReset',async a=>{
  if(syncing||store.key||a.confirm!=='ZURÜCKSETZEN')throw Error('Zurücksetzen nicht bestätigt oder Tresor noch geöffnet.');
  fs.rmSync(dataDir,{recursive:true,force:true});profiles=await Store.profiles(dataDir);store=profiles.current;return true;
});
handle('state', () => store.state());
handle('create', a => { store.create(a.user, a.pass); return store.state(); });
handle('join', async a => {
  const r = await dialog.showOpenDialog(win, { title: 'Einladungsdatei wählen', filters: [{ name: 'Einladung', extensions: ['wainvite'] }], properties: ['openFile'] });
  if (r.canceled) return { canceled: true };
  store.join(fs.readFileSync(r.filePaths[0]), a.invitePass, a.user, a.pass); return store.state();
});
handle('unlock', a => { store.unlock(a.pass); return store.state(); });
handle('lock', () => { store.lock(); return store.state(); });
handle('excelOpen', async () => {
  store.need();
  const r = await dialog.showOpenDialog(win, {title:'Excel-Tabelle importieren', filters:[{name:'Excel',extensions:['xlsx']}], properties:['openFile']});
  return r.canceled ? null : require('./src/excel').readWorkbook(r.filePaths[0]);
});
handle('excelImport', rows => store.importRows(rows));
handle('officeList',()=>store.officeList());
handle('business',a=>store.business(a));
handle('officeSave',a=>store.officeSave(a));
handle('officePrint',async a=>{
  store.need();
  const choice=await dialog.showSaveDialog(win,{defaultPath:a.name+'.pdf',filters:[{name:'PDF',extensions:['pdf']}]});
  if(choice.canceled)return false;
  const preview=new BrowserWindow({show:false,webPreferences:{sandbox:true,javascript:false,nodeIntegration:false}});
  try{
    const printData = prepareInvoicePrintHtml(a.html);
    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(printData.html));
    const pdf=await preview.webContents.printToPDF({pageSize:'A4',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:printData.headerTemplate,footerTemplate:printData.footerTemplate,margins:{top:0,bottom:1.7,left:0,right:0}});
    fs.writeFileSync(choice.filePath,pdf);return true;
  }finally{preview.destroy();}
});
handle('list', () => store.list());
handle('save', a => store.save(a));
handle('del', a => store.del(a.id));
handle('addFile', a => store.addFile(a.buchungId, a.name, a.mime, buf(a.data)));
handle('delFile', a => store.delFile(a.id));
handle('cfgGet', () => store.cfgGet());
handle('cfgSet', a => store.cfgSet(a));
handle('exportFile', async a => {
  const f = store.getFile(a.id);
  const r = await dialog.showSaveDialog(win, { title: 'Anhang speichern', defaultPath: f.name });
  if (r.canceled) return false; fs.writeFileSync(r.filePath, f.data); return true;
});
handle('saveAs', async a => {
  const r = await dialog.showSaveDialog(win, { title: 'Speichern unter', defaultPath: a.name });
  if (r.canceled) return false; fs.writeFileSync(r.filePath, buf(a.data)); return true;
});
handle('chooseSyncDir', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Gemeinsamen Sync-Ordner wählen (z. B. USB-Stick, Netzlaufwerk oder Cloud-Ordner)', message: 'Gemeinsamen Sync-Ordner wählen (z. B. USB-Stick, Netzlaufwerk oder Cloud-Ordner)', properties: ['openDirectory', 'createDirectory'] });
  if (!r.canceled) store.setSyncDir(r.filePaths[0]); return store.state();
});
const sftp = require('./src/sftp');
let syncing = false;
handle('forgetSftpPassword', () => {
  if (syncing) throw new Error('Bitte den laufenden Abgleich abwarten.');
  store.forgetSftpPassword(); return store.state();
});
handle('setSftp', a => { if (syncing) throw new Error('Bitte den laufenden Abgleich abwarten.'); store.setSftp(a.enabled ? sftp.settings(a) : null); return store.state(); });
handle('sync', async a => {
  if (syncing) throw new Error('Abgleich läuft bereits.');
  syncing = true;
  try {
    store.need();
    const config=store.local.sftp;
    if (!config) return store.sync();
    const password=config.auth==='password' && a.password===undefined ? store.savedSftpPassword() : a.password;
    const result=await sftp.syncSftp(store,config,undefined,password);
    if (config.auth==='password' && a.remember===true && typeof a.password==='string') store.rememberSftpPassword(password);
    return result;
  }
  finally { syncing = false; }
});
handle('invite', async a => {
  const data = store.invite(a.invitePass);
  const r = await dialog.showSaveDialog(win, { title: 'Einladung speichern', defaultPath: 'Einladung.wainvite', filters: [{ name: 'Einladung', extensions: ['wainvite'] }] });
  if (r.canceled) return false; fs.writeFileSync(r.filePath, data); return true;
});
handle('openDataDir', () => shell.openPath(store.dir));

app.whenReady().then(async () => {
  profiles=await Store.profiles(dataDir);store=profiles.current;
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  setMenu();
  createWindow();
}).catch(error => {
  dialog.showErrorBox("Start fehlgeschlagen", error.message);
  app.quit();
});
// Auch auf macOS beenden: Beim Schließen des Fensters wird der Tresor damit sicher gesperrt.
app.on('window-all-closed', () => app.quit());
