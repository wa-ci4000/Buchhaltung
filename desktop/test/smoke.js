// Rauchtest: startet die echte App (main.js) und steuert die Oberfläche per Skript
const os = require('os'), fs = require('fs'), path = require('path');
process.env.PORTABLE_EXECUTABLE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-smoke-'));
const { app, BrowserWindow } = require('electron');
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  let w; for (let i = 0; i < 50 && !w; i++) { await sleep(200); w = BrowserWindow.getAllWindows()[0]; }
  const errs = []; w.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 2) errs.push(msg); });
  const ev = c => w.webContents.executeJavaScript(c);
  await sleep(1500);
  try {
    console.log('Start sichtbar:', await ev(`document.querySelector('#lock h2')?.textContent`));
    await ev(`document.querySelector('#s_u').value='Anna';document.querySelector('#k1').value='passphrase-anna-123';document.querySelector('#k2').value='passphrase-anna-123';document.querySelector('#kb').click()`);
    await sleep(3000);
    console.log('App sichtbar:', await ev(`!document.querySelector('#app').hidden`), '| Kopf:', await ev(`document.querySelector('#lU').textContent+' '+document.querySelector('#hU').textContent`));
    // Buchung per UI anlegen
    await ev(`document.querySelector('#neu').click()`); await sleep(300);
    await ev(`d_betrag.value='1234.5';d_posten.value='Testumsatz';d_datum.dispatchEvent(new Event('input'));d_betrag.dispatchEvent(new Event('input'));d_s.click()`);
    await sleep(1500);
    console.log('Hinweis:', await ev(`d_hint.textContent`));
    console.log('Fehler im Dialog:', JSON.stringify(await ev(`d_err.textContent`)));
    console.log('Kopfzeile nach Buchung:', await ev(`hU.textContent+' | '+hA.textContent+' | '+hG.textContent`));
    console.log('Zeilen in Liste:', await ev(`document.querySelectorAll('#tb tr').length`), '| Posten:', await ev(`document.querySelector('#tb td:nth-child(2)')?.textContent`));
    console.log('Anhang per IPC:', await ev(`(async()=>{const b=(await wa.list())[0];const f=await wa.addFile({buchungId:b.id,name:'r.pdf',mime:'application/pdf',data:new Uint8Array([1,2,3])});return f.name+' '+f.size})()`));
    console.log('Sperren/Entsperren:', await ev(`(async()=>{await lockNow();const t=document.querySelector('#lock h2').textContent;document.querySelector('#k1').value='passphrase-anna-123';document.querySelector('#kb').click();await new Promise(r=>setTimeout(r,2500));return t+' -> '+(!document.querySelector('#app').hidden)+', Buchungen: '+S.b.length})()`));
  } catch (e) { console.log('FEHLER', e.message); }
  console.log('Konsolenfehler:', JSON.stringify(errs));
  app.exit(0);
});
