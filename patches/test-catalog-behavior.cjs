'use strict';
// Verhaltenstest (echte App, echter Speicher, echte Klicks): freie Reihenfolge der Bausteine und die beiden PDF-Varianten
const os = require('os'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
process.env.PORTABLE_EXECUTABLE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-catbeh-'));
const { app, BrowserWindow, ipcMain } = require('electron');
require('../main.js');
const { prepareInvoicePrintHtml } = require('../invoice-print');
const captured = []; ipcMain.removeHandler('officePrint'); ipcMain.handle('officePrint', (_e, a) => { captured.push(a); return { ok: true, data: true }; });
const OUT = process.env.OUTDIR || fs.mkdtempSync(path.join(os.tmpdir(), 'wa-catpdf-')); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHECK = `
import sys, json, pymupdf
d = pymupdf.open(sys.argv[1]); out = {'pages': len(d), 'errors': [], 'text': ''.join(p.get_text() for p in d)}
for i, p in enumerate(d, 1):
    W, H = p.rect.width, p.rect.height; imgs = p.get_image_info()
    heads = [im for im in imgs if im['bbox'][1] < 5]; foots = [im for im in imgs if im['bbox'][1] > H * 0.75]
    if len(heads) != 1: out['errors'].append('Seite %d: %d Kopfbilder' % (i, len(heads)))
    if not foots or foots[0]['bbox'][3] < H - 0.3 or foots[0]['bbox'][2] < W - 0.3: out['errors'].append('Seite %d: Fußzeile nicht bündig' % i)
print(json.dumps(out))`;
const fails = [];
(async () => {
  await app.whenReady(); let w; for (let i = 0; i < 60 && !w; i++) { await sleep(200); w = BrowserWindow.getAllWindows()[0]; }
  await sleep(2000);
  const ev = c => w.webContents.executeJavaScript(c), must = (c, m) => { if (!c) fails.push(m); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  await ev(`window.__a=[];window.alert=m=>window.__a.push(String(m));window.confirm=()=>true;wa.create({user:'Test',pass:'passphrase-test-123'})`);
  const line = (l, c, extra = '', disc = 0, per = 'once') => `{label:${JSON.stringify(l)},description:${JSON.stringify(extra)},qty:1000,cents:${c},tax:0,discount:${disc},period:'${per}'}`;
  const save = (t, c, extra = '', order, disc = 0, per = 'once') => ev(`wa.officeSave({kind:'catalogItem',title:${JSON.stringify(t)},line:${line(t, c, extra, disc, per)}${order === undefined ? '' : ',sortOrder:' + order}})`);
  const titles = () => ev(`[...document.querySelectorAll('#catalogList [data-catalog-row] strong')].map(x=>x.textContent)`);
  const stored = () => ev(`wa.officeList().then(l=>l.filter(r=>r.kind==='catalogItem').sort((a,b)=>(a.sortOrder??1e9)-(b.sortOrder??1e9)||a.title.localeCompare(b.title)).map(r=>r.title+':'+r.sortOrder))`);
  const reload = async () => { await ev(`wa.officeList().then(l=>{office.load(l);office.render()})`); await sleep(250); };
  for (const [t, c] of [['Charlie', 3000], ['Alpha', 1000], ['Bravo', 2000]]) await save(t, c);
  await reload(); let t = await titles();
  must(same(t, ['Alpha', 'Bravo', 'Charlie']), 'Bestehende Bausteine ohne Reihenfolge müssen alphabetisch bleiben: ' + t);
  const disabled = await ev(`[...document.querySelectorAll('#catalogList [data-catalog-row]')].map(r=>[r.querySelector('[data-catalog-move=up]').disabled,r.querySelector('[data-catalog-move=down]').disabled])`);
  must(same(disabled, [[true, false], [false, false], [false, true]]), 'Pfeile am Anfang/Ende müssen gesperrt sein: ' + JSON.stringify(disabled));
  await ev(`document.querySelector('#catalogList [data-catalog-row] [data-catalog-move=down]').click()`); await sleep(900);
  t = await titles(); must(same(t, ['Bravo', 'Alpha', 'Charlie']), '↓ beim ersten: ' + t);
  must(same(await stored(), ['Bravo:0', 'Alpha:1', 'Charlie:2']), '↓ nicht gespeichert: ' + await stored());
  await ev(`(()=>{const rows=[...document.querySelectorAll('#catalogList [data-catalog-row]')];const dt=new DataTransfer();const f=(type,el)=>el.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt}));
    f('dragstart',rows[2]);f('dragover',rows[0]);f('drop',rows[0]);f('dragend',rows[2]);})()`); await sleep(1200);
  t = await titles(); must(same(t, ['Charlie', 'Bravo', 'Alpha']), 'Ziehen/Ablegen (Charlie vor Bravo): ' + t);
  must(same(await stored(), ['Charlie:0', 'Bravo:1', 'Alpha:2']), 'Ziehen/Ablegen nicht gespeichert: ' + await stored());
  // Neuer Baustein über das echte Formular
  await ev(`document.getElementById('catalogNew').click()`); await sleep(300);
  await ev(`(()=>{const row=document.getElementById('catalogPosition').firstElementChild;const [label,qty,price]=row.querySelectorAll('input');label.value='Delta';qty.value='1';price.value='40.00';(f=>f.requestSubmit(f.querySelector('button:not([data-close]):not([type=button])')))(document.querySelector('#catalogEditor form'))})()`); await sleep(900);
  t = await titles(); must(same(t, ['Charlie', 'Bravo', 'Alpha', 'Delta']), 'Neuer Baustein muss ans Ende: ' + t);
  // Bearbeiten über das Formular behält den Platz
  await ev(`[...document.querySelectorAll('#catalogList [data-catalog-row]')][1].querySelector('[data-office=editCatalog]').click()`); await sleep(300);
  await ev(`(()=>{const row=document.getElementById('catalogPosition').firstElementChild;const [label,qty,price]=row.querySelectorAll('input');label.value='Bravo neu';price.value='25.00';(f=>f.requestSubmit(f.querySelector('button:not([data-close]):not([type=button])')))(document.querySelector('#catalogEditor form'))})()`); await sleep(900);
  t = await titles(); must(same(t, ['Charlie', 'Bravo neu', 'Alpha', 'Delta']), 'Bearbeiten darf den Platz nicht ändern: ' + t);
  // Löschen
  await ev(`[...document.querySelectorAll('#catalogList [data-catalog-row]')][2].querySelector('[data-office=deletePreset]').click()`); await sleep(900);
  t = await titles(); must(same(t, ['Charlie', 'Bravo neu', 'Delta']), 'Nach Löschen: ' + t);
  // Sperren/Entsperren: Reihenfolge bleibt
  await ev(`wa.lock().then(()=>wa.unlock({pass:'passphrase-test-123'}))`); await reload();
  must(same(await titles(), ['Charlie', 'Bravo neu', 'Delta']), 'Reihenfolge nach Neustart des Speichers: ' + await titles());
  // PDFs: viele Bausteine in umgekehrter alphabetischer Reihenfolge, Beschreibung lang
  await ev(`wa.officeList().then(l=>Promise.all(l.filter(x=>x.kind==='catalogItem').map(x=>wa.officeSave({...x,action:'delete'}))))`);
  for (let i = 1; i <= 40; i++) await save('Leistung ' + String(i).padStart(2, '0'), 5000 + i * 100, 'Ausführliche Beschreibung Nummer ' + i + ' mit längerem Text, der über mehrere Zeilen laufen kann, damit die Position hoch wird.', 40 - i, i === 4 ? 10 : 0, i === 3 ? 'month' : 'once');
  await reload();
  must(same((await titles()).slice(0, 2), ['Leistung 40', 'Leistung 39']), 'Eigene Reihenfolge (40 zuerst) wird nicht angezeigt: ' + (await titles()).slice(0, 2));
  await ev(`document.getElementById('catalogPdfShort').click()`); await sleep(900);
  await ev(`document.getElementById('catalogPdfDetailed').click()`); await sleep(900);
  must(captured.length === 2, 'Erwartet 2 Exporte, erhalten ' + captured.length);
  if (captured.length === 2) {
    must(/kurz/.test(captured[0].name) && /ausfuehrlich/.test(captured[1].name), 'Dateinamen: ' + captured.map(c => c.name));
    const res = {};
    for (const [mode, a] of [['kurz', captured[0]], ['ausfuehrlich', captured[1]]]) {
      const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, nodeIntegration: false } });
      const pd = prepareInvoicePrintHtml(a.html); await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(pd.html));
      const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: pd.headerTemplate, footerTemplate: pd.footerTemplate, margins: { top: 0, bottom: 1.7, left: 0, right: 0 } });
      win.destroy(); const file = path.join(OUT, 'katalog-' + mode + '.pdf'); fs.writeFileSync(file, pdf);
      const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', CHECK, file], { encoding: 'utf8' });
      if (py.status !== 0) { fails.push(mode + ': PyMuPDF nicht verfügbar: ' + (py.stderr || '').slice(-200)); continue; }
      const r = JSON.parse(py.stdout.trim().split('\n').pop()); res[mode] = r; const tx = r.text.replace(/\u00a0/g, ' ');
      r.errors.forEach(e => fails.push(mode + ': ' + e));
      must(tx.includes('Leistungskatalog'), mode + ': Titel fehlt');
      must(tx.indexOf('Leistung 40') >= 0 && tx.indexOf('Leistung 40') < tx.indexOf('Leistung 01'), mode + ': PDF folgt nicht der eigenen Reihenfolge');
      if (mode === 'kurz') {
        must(!tx.includes('Ausführliche Beschreibung'), 'kurz: enthält Beschreibungen');
        must(/Kurzfassung/.test(tx), 'kurz: Hinweis „Kurzfassung“ fehlt');
        must(/€/.test(tx), 'kurz: Preise fehlen');
        must(tx.includes('54,00 €') && tx.includes('48,60 €'), 'kurz: Rabatt (durchgestrichener und reduzierter Preis) fehlt bei Leistung 04');
        must(/netto je Monat/.test(tx), 'kurz: Intervall „netto je Monat“ fehlt bei Leistung 03');
        must(/PREIS/.test(tx), 'kurz: Spaltenkopf PREIS fehlt');
        // Reihenfolge: Bezeichnung vor Preis je Zeile (Leistung 40 mit 90,00 € steht vor Leistung 39)
        must(/Leistung 40[\s\S]{0,60}90,00 €/.test(tx), 'kurz: Preis steht nicht bei Leistung 40');
        must(r.pages <= 3, 'kurz: 40 Leistungen mit Preisen sollten höchstens 3 Seiten brauchen, es sind ' + r.pages);
        must((tx.match(/netto je Einheit/g) || []).length <= 2, 'kurz: „netto je Einheit“ wird bei jeder Zeile wiederholt');
        console.log('kurz: Seiten', r.pages);
      }
      else { must(tx.includes('Ausführliche Beschreibung Nummer 40'), 'ausführlich: Beschreibung fehlt'); must(/€/.test(tx), 'ausführlich: Preise fehlen'); console.log('ausführlich: Seiten', r.pages); }
    }
    if (res.kurz && res.ausfuehrlich) must(res.kurz.pages < res.ausfuehrlich.pages, 'Kurzfassung nicht kürzer als ausführliche Fassung');
  }
  const al = await ev(`window.__a`); must(al.length === 0, 'Unerwartete Meldungen: ' + JSON.stringify(al));
  if (fails.length) { console.error('FEHLER:\n' + fails.join('\n')); app.exit(1); return; }
  console.log('PASS: Katalog – freie Reihenfolge (↑↓, Ziehen, neu/bearbeiten/löschen, Neustart) und beide PDF-Varianten (' + OUT + ')'); app.exit(0);
})().catch(e => { console.error('Abbruch:', e && e.message || e, '\nBisher festgestellt:\n' + fails.join('\n')); app.exit(1); });
