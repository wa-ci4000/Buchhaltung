'use strict';
// Test: Knopf „Als PDF exportieren“ im Reiter Leistungskatalog – leerer Katalog und Aufruf des PDF-Exports in der echten App
const os = require('os'), fs = require('fs'), path = require('path');
process.env.PORTABLE_EXECUTABLE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-catbtn-'));
const { app, BrowserWindow } = require('electron');
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await app.whenReady(); let w; for (let i = 0; i < 60 && !w; i++) { await sleep(200); w = BrowserWindow.getAllWindows()[0]; }
  await sleep(2000);
  const ev = c => w.webContents.executeJavaScript(c); const fails = [];
  const b = await ev(`(() => { const x = document.getElementById('catalogPdf'); return x ? { text: x.textContent, next: x.nextElementSibling && x.nextElementSibling.id } : null; })()`);
  if (!b) fails.push('Knopf „Als PDF exportieren“ fehlt'); else if (b.next !== 'catalogNew') fails.push('Knopf steht nicht neben „Baustein anlegen“');
  await ev(`window.__a = []; window.alert = m => window.__a.push(String(m)); document.getElementById('catalogPdf').click()`); await sleep(400);
  let a = await ev(`window.__a`); if (!(a[0] || '').includes('leer')) fails.push('Leerer Katalog: Hinweis fehlt (' + JSON.stringify(a) + ')');
  await ev(`office.load([{ id: 'c1', kind: 'catalogItem', revision: 1, title: 'Webdesign', line: { label: 'Webdesign', description: 'Gestaltung', qty: 1000, cents: 12000, tax: 0, discount: 0, period: 'once' } }]); document.getElementById('catalogPdf').click()`); await sleep(1200);
  a = await ev(`window.__a`);
  if (a.length < 2 || !/Gesperrt/.test(a[1])) fails.push('Mit Baustein: PDF-Export wurde nicht ausgelöst bzw. HTML-Erzeugung schlug fehl (' + JSON.stringify(a.slice(1)) + ')');
  if (fails.length) { console.error('FEHLER:\n' + fails.join('\n')); app.exit(1); return; }
  console.log('PASS: Knopf vorhanden, leerer Katalog meldet Hinweis, Klick mit Baustein ruft den PDF-Export auf'); app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
