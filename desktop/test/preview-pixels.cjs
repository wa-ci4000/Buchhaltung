'use strict';
// Pixeltest der Vorschau bei Bildschirmskalierung (DPR): Rechts und unten darf neben der blauen Fußzeile kein heller Randpixel sichtbar sein.
// Aufruf: DPR=1.5 electron test/preview-pixels.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const DPR = Number(process.env.DPR || 1);
app.commandLine.appendSwitch('force-device-scale-factor', String(DPR));
const R = path.join(__dirname, '..', 'renderer');
const src = fs.readFileSync(path.join(R, 'office.js'), 'utf8').replace('return {load:r=>{records=r},render,', 'return {view,load:r=>{records=r},render,');
const dialog = /<dialog id="docPreview"[\s\S]*?<\/dialog>/.exec(fs.readFileSync(path.join(R, 'index.html'), 'utf8'))[0];
const tmp = path.join(os.tmpdir(), 'preview-pixels.html');
fs.writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="file://${R}/style.css"></head><body>${dialog}</body></html>`);
const lines = n => Array.from({ length: n }, (_, i) => ({ label: 'Leistung ' + (i + 1), description: 'Beschreibung', qty: 1000, cents: 10000, tax: 19, discount: 0 }));
const mk = kind => ({ kind, number: 'X-1', date: '2026-12-16', due: '2027-01-15', customer: 'Max Mustermann\nMusterstr. 1\n12345 Stadt', seller: 'WA-Ci GbR\nWeg 2\n12345 Stadt', service: 'Dez 2026', taxId: '12/345', lines: lines(kind === 'quote' ? 3 : 25), discount: 0, notes: '', smallBusiness: false });
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.on('window-all-closed', () => {});
(async () => {
  await app.whenReady();
  const fails = []; let checks = 0;
  for (const width of [1000, 1277]) for (const kind of ['quote', 'invoice']) {
    const w = new BrowserWindow({ show: true, width, height: 900, useContentSize: true });
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript(`(() => {
      const dummy = new Proxy(function(){}, { get:(t,k)=>k===Symbol.toPrimitive?()=>'':dummy, set:()=>true, apply:()=>dummy });
      const real = document.getElementById.bind(document); document.getElementById = id => real(id) || dummy; window.wa = dummy;
      window.office = new Function(${JSON.stringify(src)} + '\\nreturn office;')();
      real('docPreview').showModal(); office.view(${JSON.stringify(mk(kind))}); })()`);
    for (const z of ['fit', '.5', '.75', '1', '1.25', '1.5', '2']) {
      const g = await w.webContents.executeJavaScript(`(async () => {
        const zs = document.getElementById('paperZoom'); zs.value = ${JSON.stringify(z)}; zs.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 150));
        const vp = document.getElementById('paperViewport'); vp.scrollTo(vp.scrollWidth, vp.scrollHeight); await new Promise(r => setTimeout(r, 150));
        const rc = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const vr = vp.getBoundingClientRect();   // sichtbarer Inhaltsbereich ohne Bildlaufleisten
        return { frame: rc(document.getElementById('paper')), vp: rc(vp), foot: rc(document.querySelector('.invFoot img')), cr: vr.left + vp.clientLeft + vp.clientWidth, cb: vr.top + vp.clientTop + vp.clientHeight }; })()`);
      await sleep(250);
      const img = await w.webContents.capturePage(); const sz = img.getSize(DPR), bm = img.toBitmap({ scaleFactor: DPR });
      const W = sz.width, px = (x, y) => { const o = (y * W + x) * 4; return [bm[o + 2], bm[o + 1], bm[o]]; };
      const light = c => c[0] > 90 || (c[0] + c[1] + c[2]) > 330;                // Fußzeile ist dunkelblau (R < 30)
      const visR = Math.min(g.frame.r, g.vp.r), visB = Math.min(g.frame.b, g.vp.b);
      if (g.frame.r > g.vp.r + 0.5 || g.frame.b > g.vp.b + 0.5) continue;         // Ecke nicht sichtbar (gescrollt) – überspringen
      const skipR = g.frame.r > g.cr - 1, skipB = g.frame.b > g.cb - 1;           // Kante liegt am Rand des Scrollbereichs/der Bildlaufleiste: dort entscheidet der Scrollbereich, nicht die Seite
      const xr = Math.round(visR * DPR) - 1, yb = Math.round(visB * DPR) - 1;   // letzter Pixel, den Chromium dem Rahmen zuordnet (Kanten werden gerundet)
      const visL = Math.max(g.frame.l, g.vp.l), visT = Math.max(g.foot.t, g.vp.t);
      const fy0 = Math.round((visT + (visB - visT) * 0.55) * DPR), fx0 = Math.round((visL + 30) * DPR), fx1 = Math.round((visR - 30) * DPR);
      for (let d = 0; d < 3; d++) {
        const x = xr - d; let bad = 0; if (!skipR) for (let y = fy0; y < yb - 2; y += 2) if (light(px(x, y))) bad++;
        if (!skipR) checks++; if (bad) fails.push(`${kind} ${width}px DPR ${DPR} Zoom ${z}: rechts, Pixelspalte −${d} hat ${bad} helle Pixel (${px(x, fy0 + 10).join(',')})`);
        const y2 = yb - d; bad = 0; if (!skipB) for (let xx = fx0; xx < fx1; xx += 3) if (light(px(xx, y2))) bad++;
        if (!skipB) checks++; if (bad) fails.push(`${kind} ${width}px DPR ${DPR} Zoom ${z}: unten, Pixelzeile −${d} hat ${bad} helle Pixel (${px(fx0 + 40, y2).join(',')})`);
      }
    }
    w.destroy();
  }
  if (fails.length) { console.error(`FEHLER DPR ${DPR}: ${fails.length} von ${checks} Prüfungen\n` + fails.slice(0, 8).join('\n')); app.exit(1); return; }
  console.log(`PASS DPR ${DPR}: ${checks} Pixelprüfungen – kein heller Rand rechts/unten neben der Fußzeile`); app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
