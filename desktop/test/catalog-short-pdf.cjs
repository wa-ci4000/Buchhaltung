'use strict';
// Behaviour regression test for the short catalog PDF: sort order and visible prices (price column on the right, like the detailed catalog).
// The test renders a real PDF through the same Electron print pipeline as the application.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { app, BrowserWindow } = require('electron');
const { prepareInvoicePrintHtml } = require('../invoice-print');

const renderer = path.join(__dirname, '..', 'renderer');
const source = fs.readFileSync(path.join(renderer, 'office.js'), 'utf8')
  .replace('return {load:r=>{records=r},render,', 'return {catalogHtml,catalogItems,load:r=>{records=r},render,');
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-catalog-short-'));
app.on('window-all-closed', () => {});

const ref = {
  id: 'quote-test', kind: 'quote', revision: 1,
  seller: 'WA-Ci GbR\\nAlte Kellerbergstraße 5\\n73547 Lorch',
  taxId: '83083/78746', smallBusiness: true, title: 'Test', lines: []
};
const item = (id, cents, sortOrder) => ({
  id, kind: 'catalogItem', revision: 1, title: 'Leistung ' + id, sortOrder,
  line: {
    label: 'Leistung ' + id, description: 'DETAILTEXT-DARF-IN-KURZ-NICHT-ERSCHEINEN',
    annotation: '', qty: 1000, cents, tax: 0, discount: 0, period: 'once'
  }
});

let watchdog;
(async () => {
  await app.whenReady();
  let host, pdfWindow;
  try {
    host = new BrowserWindow({ show: false });
    await host.loadURL('data:text/html,<body></body>');
    const records = [ref, item('01', 10123, 2), item('02', 6789, 0), item('03', 25000, 1)];
    records[1].priceMode='from';
    Object.assign(records[3],{priceMode:'range',maxCents:100000});
    const built = await host.webContents.executeJavaScript(`(() => {
      const dummy = new Proxy(function(){}, {
        get: (t,k) => k === Symbol.toPrimitive ? () => '' : dummy,
        set: () => true, apply: () => dummy
      });
      document.getElementById = () => dummy;
      window.wa = dummy;
      window.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
      const office = new Function(${JSON.stringify(source)} + '\\nreturn office;')();
      office.load(${JSON.stringify(records)});
      const items = office.catalogItems();
      return {
        ordered: items.map(x => x.title),
        shortHtml: office.catalogHtml(items, 'short'),
        fullHtml: office.catalogHtml(items, 'full')
      };
    })()`);

    assert.deepEqual(built.ordered, ['Leistung 02', 'Leistung 03', 'Leistung 01'],
      'manually saved catalog order must be respected');
    assert.match(built.shortHtml, /class="invItem catShort"[\s\S]*?class="invAmount"/,
      'short PDF must render each item as a compact row with the price column');
    for (const price of ['101,23', '67,89', '250,00']) {
      assert.ok(built.shortHtml.includes(price), 'short PDF HTML is missing price ' + price);
    }
    assert.ok(!built.shortHtml.includes('DETAILTEXT-DARF-IN-KURZ-NICHT-ERSCHEINEN'),
      'short PDF must omit long descriptions');
    assert.ok(built.fullHtml.includes('DETAILTEXT-DARF-IN-KURZ-NICHT-ERSCHEINEN'),
      'detailed PDF must retain long descriptions');

    for(const html of [built.shortHtml,built.fullHtml]){
      assert.match(html,/ab 101,23/);
      assert.match(html,/von 250,00.*<br>bis 1.000,00/);
    }
    const prepared = prepareInvoicePrintHtml(built.shortHtml);
    pdfWindow = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true, javascript: false, nodeIntegration: false }
    });
    await pdfWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(prepared.html));
    const pdf = await pdfWindow.webContents.printToPDF({
      pageSize: 'A4', printBackground: true, preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: prepared.headerTemplate,
      footerTemplate: prepared.footerTemplate,
      margins: { top: 0, bottom: 1.7, left: 0, right: 0 }
    });
    const pdfPath = path.join(outDir, 'katalog-kurz.pdf');
    fs.writeFileSync(pdfPath, pdf);

    const check = `
import sys, json, pymupdf
doc = pymupdf.open(sys.argv[1])
text = ''.join(page.get_text() for page in doc)
required = ['Leistung 01', 'Leistung 02', 'Leistung 03', '101,23', '67,89', '250,00', '1.000,00', 'netto je Einheit']
missing = [value for value in required if value not in text]
print(json.dumps({'pages': len(doc), 'missing': missing}))
`;
    const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3',
      ['-c', check, pdfPath], { encoding: 'utf8' });
    assert.equal(py.status, 0, 'PyMuPDF PDF-text check failed: ' + (py.stderr || py.stdout));
    const result = JSON.parse(py.stdout.trim().split('\\n').pop());
    assert.equal(result.pages, 1, 'short catalog PDF should fit on one page');
    assert.deepEqual(result.missing, [],
      'rendered PDF is missing text: ' + result.missing.join(', '));

    console.log('PASS: Kurz-PDF enthält alle drei Preise im echten PDF; Sortierung stimmt; Langtexte bleiben der ausführlichen Variante vorbehalten.');
    app.exit(0);
  } catch (error) {
    console.error(error && error.stack || error);
    app.exit(1);
  } finally {
    if (watchdog) clearTimeout(watchdog);
    if (pdfWindow && !pdfWindow.isDestroyed()) pdfWindow.destroy();
    if (host && !host.isDestroyed()) host.destroy();
  }
})();

watchdog = setTimeout(() => {
  console.error('TIMEOUT: Katalog-Verhaltenstest nach 120 Sekunden abgebrochen.');
  app.exit(1);
}, 120000);
