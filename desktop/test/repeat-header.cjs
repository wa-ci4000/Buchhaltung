'use strict';
// Test: Kopfbild (Logo) auf JEDER Seite von Angebot, Rechnung und Leistungskatalog; ab Seite 2 Abstand zwischen Kopf und erster Leistung;
// Fußzeile bleibt bündig. Echte Druckpipeline (office.js + prepareInvoicePrintHtml + printToPDF wie im Programm).
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareInvoicePrintHtml } = require('../invoice-print');
const R = path.join(__dirname, '..', 'renderer');
const src = fs.readFileSync(path.join(R, 'office.js'), 'utf8').replace('return {load:r=>{records=r},render,', 'return {invoiceStyle,paper,catalogHtml,catalogItems,load:r=>{records=r},render,');
const OUT = process.env.OUTDIR || fs.mkdtempSync(path.join(os.tmpdir(), 'wa-hdr-')); fs.mkdirSync(OUT, { recursive: true });
const lines = n => Array.from({ length: n }, (_, i) => ({ label: 'Leistung ' + (i + 1), description: 'Beschreibung der Leistung ' + (i + 1) + ', die über zwei Zeilen laufen kann, damit die Position hoch genug wird.', qty: 1000, cents: 10000 + i * 100, tax: 19, discount: i % 4 === 0 ? 10 : 0 }));
const base = { number: 'X-2026-001', date: '2026-12-16', due: '2027-01-15', customer: 'Max Mustermann\nMusterstr. 1\n12345 Stadt', seller: 'WA-Ci GbR\nAlte Kellerbergstraße 5\n73547 Lorch', service: 'Dezember 2026', taxId: '83083/78746', discount: 0, notes: '', smallBusiness: false };
const cat = i => ({ id: 'c' + i, kind: 'catalogItem', revision: 1, title: 'Leistung ' + String(i).padStart(2, '0'), line: { label: 'Leistung ' + String(i).padStart(2, '0'), description: 'Beschreibung der Leistung ' + i + ' mit etwas längerem Text, der über mehrere Zeilen laufen kann.', annotation: '', qty: 1000, cents: 5000 + i * 100, tax: 0, discount: 0, period: 'once' } });
const CHECK = `
import sys, json, pymupdf
d = pymupdf.open(sys.argv[1]); out = {'pages': len(d), 'errors': [], 'gaps': []}
for i, p in enumerate(d, 1):
    W, H = p.rect.width, p.rect.height
    imgs = p.get_image_info()
    heads = [im for im in imgs if im['bbox'][1] < 5]
    foots = [im for im in imgs if im['bbox'][1] > H * 0.75]
    if len(heads) != 1: out['errors'].append('Seite %d: %d Kopfbilder (erwartet 1)' % (i, len(heads))); continue
    b = heads[0]['bbox']
    if b[0] > 0.3 or b[2] < W - 0.3 or b[1] > 0.8: out['errors'].append('Seite %d: Kopfbild nicht bündig oben/links/rechts %s' % (i, [round(x, 2) for x in b]))
    if not (112 < b[3] < 122): out['errors'].append('Seite %d: Kopfbild hat unerwartete Höhe %.1f' % (i, b[3]))
    if not foots or foots[0]['bbox'][3] < H - 0.3 or foots[0]['bbox'][2] < W - 0.3: out['errors'].append('Seite %d: Fußzeile nicht bündig' % i)
    # oberster Text im Inhalt unterhalb des Kopfes
    ys = [bl[1] for bl in p.get_text('blocks') if bl[4].strip() and bl[1] > 2 and bl[3] < H * 0.85]
    if ys:
        gap = min(ys) - b[3]; out['gaps'].append(round(gap, 1))
        if gap < -0.5: out['errors'].append('Seite %d: Text ragt in den Kopf (%.1f pt)' % (i, gap))
        if i >= 2 and gap < 10: out['errors'].append('Seite %d: erste Leistung klebt am Kopf (nur %.1f pt Abstand)' % (i, gap))
        if i >= 2 and gap > 45: out['errors'].append('Seite %d: Abstand unter dem Kopf zu groß (%.1f pt)' % (i, gap))
print(json.dumps(out))`;
app.on('window-all-closed', () => {});
(async () => {
  await app.whenReady();
  const host = new BrowserWindow({ show: false }); await host.loadURL('data:text/html,<body></body>');
  const make = (expr, recs) => host.webContents.executeJavaScript(`(() => { try {
    const dummy = new Proxy(function(){}, { get:(t,k)=>k===Symbol.toPrimitive?()=>'':dummy, set:()=>true, apply:()=>dummy });
    document.getElementById = () => dummy; window.wa = dummy; window.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
    const office = new Function(${JSON.stringify(src)} + '\\nreturn office;')();
    office.load(${JSON.stringify(recs)}); return ${expr};
  } catch (e) { return 'ERR ' + e.stack; } })()`);
  const wrap = (css, body) => body.startsWith('<!doctype') ? body : '<!doctype html><html lang="de"><head><meta charset="utf-8"><style>' + css + '</style></head><body>' + body + '</body></html>';
  const ref = { id: 'q0', kind: 'quote', revision: 9, seller: base.seller, taxId: base.taxId, smallBusiness: true, title: 'x', lines: [] };
  const cases = [
    ['angebot', `(()=>{return '<!doctype html><html lang="de"><head><meta charset="utf-8"><style>'+office.invoiceStyle+'</style></head><body>'+office.paper(${JSON.stringify({ ...base, kind: 'quote', lines: lines(30) })})+'</body></html>'})()`, [], null],
    ['rechnung', `(()=>{return '<!doctype html><html lang="de"><head><meta charset="utf-8"><style>'+office.invoiceStyle+'</style></head><body>'+office.paper(${JSON.stringify({ ...base, kind: 'invoice', lines: lines(30) })})+'</body></html>'})()`, [], null],
    ['katalog', 'office.catalogHtml(office.catalogItems())', [ref, ...Array.from({ length: 40 }, (_, i) => cat(i + 1))], null],
  ];
  const fails = [];
  for (const [name, expr, recs] of cases) {
    let html = await make(expr.includes('invoiceStyle') ? expr : expr, recs);
    if (html.startsWith('ERR ')) { fails.push(name + ': ' + html.slice(0, 300)); continue; }
    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, nodeIntegration: false } });
    const pd = prepareInvoicePrintHtml(html);
    if (pd.html.includes('class="invHead"')) fails.push(name + ': Kopfbild wurde nicht aus dem Seiteninhalt herausgelöst');
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(pd.html));
    const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: pd.headerTemplate, footerTemplate: pd.footerTemplate, margins: { top: 0, bottom: 1.7, left: 0, right: 0 } });
    win.destroy();
    const file = path.join(OUT, name + '.pdf'); fs.writeFileSync(file, pdf);
    const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', CHECK, file], { encoding: 'utf8' });
    if (py.status !== 0) { fails.push(name + ': Python/PyMuPDF-Prüfung nicht möglich: ' + (py.stderr || '').slice(-300)); continue; }
    const r = JSON.parse(py.stdout.trim().split('\n').pop());
    if (r.pages < 3) r.errors.push('erwartet mindestens 3 Seiten, erhalten ' + r.pages);
    console.log(`${name}: ${r.pages} Seiten, Abstand Kopf→Text je Seite (pt): ${r.gaps.join(', ')} -> ${r.errors.length ? r.errors.join('; ') : 'ok'}`);
    fails.push(...r.errors.map(e => name + ': ' + e));
  }
  if (fails.length) { console.error('FEHLER:\n' + fails.join('\n')); app.exit(1); return; }
  console.log('PASS: Kopfbild auf jeder Seite, Abstand ab Seite 2, Fußzeile bündig – Angebot, Rechnung, Leistungskatalog (' + OUT + ')'); app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
