'use strict';
// Test: Leistungskatalog-PDF mit der echten Druckpipeline (office.js + prepareInvoicePrintHtml + printToPDF wie im Programm)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareInvoicePrintHtml } = require('../invoice-print');
const R = path.join(__dirname, '..', 'renderer');
const src = fs.readFileSync(path.join(R, 'office.js'), 'utf8').replace('return {load:r=>{records=r},render,', 'return {catalogHtml,catalogItems,load:r=>{records=r},render,');
const OUT = process.env.OUTDIR || fs.mkdtempSync(path.join(os.tmpdir(), 'wa-catalog-'));
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const item = (i, extra = {}) => ({ id: 'c' + i, kind: 'catalogItem', revision: 1, title: 'Leistung ' + String(i).padStart(2, '0'),
  line: { label: 'Leistung ' + String(i).padStart(2, '0'), description: 'Beschreibung der Leistung ' + i + ' mit etwas längerem Text, der über mehrere Zeilen laufen kann, damit die Zeilenumbrüche geprüft werden.', annotation: i % 5 === 0 ? 'Option' : '', qty: 1000, cents: 5000 + i * 1234, tax: 0, discount: i % 4 === 0 ? 10 : 0, period: i % 3 === 0 ? 'month' : 'once', ...extra } });
const ref = { id: 'q1', kind: 'quote', revision: 5, seller: 'WA-Ci GbR\nAlte Kellerbergstraße 5\n73547 Lorch', taxId: '83083/78746', smallBusiness: true, title: 'x', lines: [] };
app.on('window-all-closed', () => {});
(async () => {
  await app.whenReady();
  const host = new BrowserWindow({ show: false });
  await host.loadURL('data:text/html,<body></body>');
  const make = async items => host.webContents.executeJavaScript(`(() => { try {
    const dummy = new Proxy(function(){}, { get:(t,k)=>k===Symbol.toPrimitive?()=>'':dummy, set:()=>true, apply:()=>dummy });
    document.getElementById = () => dummy; window.wa = dummy; window.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
    const office = new Function(${JSON.stringify(src)} + '\\nreturn office;')();
    office.load(${JSON.stringify([ref, ...items])});
    return office.catalogHtml(office.catalogItems());
  } catch (e) { return 'ERR ' + e.stack; } })()`);
  const fails = [];
  for (const [name, n] of [['klein', 3], ['lang', 40]]) {
    const html = await make(Array.from({ length: n }, (_, i) => item(i + 1)));
    if (html.startsWith('ERR ')) { fails.push(name + ': ' + html.slice(0, 400)); continue; }
    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, nodeIntegration: false } });
    const pd = prepareInvoicePrintHtml(html);
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(pd.html));
    const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: pd.headerTemplate, footerTemplate: pd.footerTemplate, margins: { top: 0, bottom: 1.7, left: 0, right: 0 } });
    win.destroy();
    const file = path.join(OUT, `katalog-${name}.pdf`); fs.writeFileSync(file, pdf);
    const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', `
import sys, json, pymupdf
d = pymupdf.open(sys.argv[1]); n = int(sys.argv[2]); out = {'pages': len(d), 'errors': []}
txt = ''.join(p.get_text() for p in d)
for need in ['Leistungskatalog', 'Leistung 01', 'Leistung %02d' % n, 'netto je Einheit', 'Steuernummer 83083/78746', '§ 19 UStG']:
    if need not in txt: out['errors'].append('Text fehlt: ' + need)
for i, p in enumerate(d, 1):
    foots = [im for im in p.get_image_info() if im['bbox'][1] > p.rect.height * 0.75]
    if not foots: out['errors'].append('Seite %d: Fußzeilenbild fehlt' % i); continue
    b = foots[0]['bbox']
    if b[3] < p.rect.height - 0.3 or b[2] < p.rect.width - 0.3 or b[0] > 0.3: out['errors'].append('Seite %d: Fußzeile nicht bündig (%s)' % (i, [round(x, 2) for x in b]))
print(json.dumps(out))`, file, String(n)], { encoding: 'utf8' });
    if (py.status !== 0) { fails.push(name + ': Python/PyMuPDF-Prüfung nicht möglich: ' + (py.stderr || '').slice(-300)); continue; }
    const r = JSON.parse(py.stdout.trim().split('\n').pop());
    if (name === 'klein' && r.pages !== 1) r.errors.push('erwartet 1 Seite, erhalten ' + r.pages);
    if (name === 'lang' && r.pages < 3) r.errors.push('erwartet mindestens 3 Seiten, erhalten ' + r.pages);
    console.log(`${name}: ${r.pages} Seite(n) -> ${r.errors.length ? r.errors.join('; ') : 'ok'}`);
    fails.push(...r.errors.map(e => name + ': ' + e));
  }
  if (fails.length) { console.error('FEHLER:\n' + fails.join('\n')); app.exit(1); return; }
  console.log('PASS: Leistungskatalog-PDF – Text, Seitenumbruch und bündige Fußzeile auf jeder Seite (' + OUT + ')'); app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
