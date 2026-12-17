'use strict';
// Regressionstest: Die Fußzeile der Angebots-/Rechnungsvorschau muss rechts und unten exakt mit dem Rahmen abschließen
// (kein Rest-Streifen durch gebrochene Skalierung), für alle Zoomstufen und mehrere Fensterbreiten.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const R = path.join(__dirname, '..', 'renderer');
const src = fs.readFileSync(path.join(R, 'office.js'), 'utf8').replace('return {load:r=>{records=r},render,', 'return {view,load:r=>{records=r},render,');
const dialog = /<dialog id="docPreview"[\s\S]*?<\/dialog>/.exec(fs.readFileSync(path.join(R, 'index.html'), 'utf8'))[0];
const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="file://${R}/style.css"></head><body>${dialog}</body></html>`;
const tmp = path.join(os.tmpdir(), 'preview-edges.html'); fs.writeFileSync(tmp, html);
const lines = n => Array.from({ length: n }, (_, i) => ({ label: 'Leistung ' + (i + 1), description: 'Beschreibung', qty: 1000, cents: 10000, tax: 19, discount: 0 }));
const mk = kind => ({ kind, number: 'X-1', date: '2026-12-16', due: '2027-01-15', customer: 'Max Mustermann\nMusterstr. 1\n12345 Stadt', seller: 'WA-Ci GbR\nWeg 2\n12345 Stadt', service: 'Dez 2026', taxId: '12/345', lines: lines(kind === 'quote' ? 3 : 25), discount: 0, notes: '', smallBusiness: false });
app.on('window-all-closed', () => {});
(async () => {
  await app.whenReady();
  const failures = []; let checks = 0;
  for (const width of [980, 1111, 1280, 1437]) for (const kind of ['quote', 'invoice']) {
    const w = new BrowserWindow({ show: true, width, height: 900, useContentSize: true });
    await w.loadFile(tmp);
    const rows = await w.webContents.executeJavaScript(`(async () => {
      const dummy = new Proxy(function(){}, { get:(t,k)=>k===Symbol.toPrimitive?()=>'':dummy, set:()=>true, apply:()=>dummy });
      const real = document.getElementById.bind(document); document.getElementById = id => real(id) || dummy; window.wa = dummy;
      const office = new Function(${JSON.stringify(src)} + '\\nreturn office;')();
      real('docPreview').showModal(); office.view(${JSON.stringify(mk(kind))});
      const out = [], z = real('paperZoom');
      for (const v of ['fit', '.5', '.75', '1', '1.5', '2']) {
        z.value = v; z.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 120));
        const p = document.querySelector('.invoicePage'), f = document.querySelector('.invFoot img'), fr = real('paper');
        const a = p.getBoundingClientRect(), b = f.getBoundingClientRect(), c = fr.getBoundingClientRect();
        out.push({ v, pageR: a.right, pageB: a.bottom, footR: b.right, footB: b.bottom, frameR: c.right, frameB: c.bottom, frameL: c.left, pageL: a.left, pageT: a.top, frameT: c.top });
      }
      return out; })()`);
    for (const r of rows) {
      checks++;
      const e = 0.02, tag = `${kind} Breite ${width} Zoom ${r.v}`;
      if (r.footR < r.frameR - e) failures.push(`${tag}: Fußzeile endet ${(r.frameR - r.footR).toFixed(2)} px vor dem rechten Rahmenrand`);
      if (r.footB < r.frameB - e) failures.push(`${tag}: Fußzeile endet ${(r.frameB - r.footB).toFixed(2)} px vor dem unteren Rahmenrand`);
      if (Math.abs(r.footR - r.pageR) > e || Math.abs(r.footB - r.pageB) > e) failures.push(`${tag}: Fußzeile weicht von der Seitenkante ab`);
      if (Math.abs(r.frameL - r.pageL) > e || Math.abs(r.frameT - r.pageT) > e) failures.push(`${tag}: Rahmen links/oben verschoben`);
      if (r.pageR - r.frameR > 1.01 || r.pageB - r.frameB > 1.01) failures.push(`${tag}: Rahmen schneidet mehr als 1 px der Seite ab`);
    }
    w.destroy();
  }
  if (failures.length) { console.error('FEHLER (' + failures.length + ' von ' + checks + ' Prüfungen):\n' + failures.slice(0, 12).join('\n')); app.exit(1); return; }
  console.log('PASS: ' + checks + ' Prüfungen – Fußzeile schließt in der Vorschau rechts und unten exakt mit dem Rahmen ab (Zoom fit/50/75/100/150/200 %).');
  app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
