'use strict';

// Electron/Chromium regression test for the paged-media strategy used by the
// invoice exporter: one continuous content container and a BODY-level footer.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareInvoicePrintHtml } = require('../desktop/invoice-print');

const marker = 'FOOTER_EVERY_PAGE_REGRESSION_MARKER';
const rows = Array.from({ length: 100 }, (_, i) =>
  '<section class="row">Position ' + (i + 1) + ' – Inhalt der mehrseitigen Testrechnung</section>'
).join('');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 0 0 1.7in 0; }
html, body { margin: 0; padding: 0; }
.invoicePage { width: 210mm; font: 10pt Arial, sans-serif; }
.row { height: 12mm; box-sizing: border-box; border-bottom: .3mm solid #ddd; break-inside: avoid; }
</style></head><body>
<article class="invoicePage">${rows}
<div class="invFoot"><div style="width:210mm;height:38mm;background:#f4f9fd"></div><div class="invTax">${marker}</div></div>
</article>
</body></html>`;

async function run() {
  await app.whenReady();
  const window = new BrowserWindow({ show: false });
  try {
    const printData = prepareInvoicePrintHtml(html);
    if (!printData || typeof printData.html !== 'string' || typeof printData.footerTemplate !== 'string') {
      throw new Error('Invoice print preparation did not return HTML and a native footer template.');
    }
    if (printData.html.includes('class="invFoot"') || !printData.footerTemplate.includes(marker)) {
      throw new Error('Invoice footer was not separated into Chromium native footerTemplate.');
    }
    await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(printData.html));
    const pdf = await window.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      footerTemplate: printData.footerTemplate,
      margins: { top: 0, bottom: 1.7, left: 0, right: 0 }
    });
    const output = path.join(process.cwd(), 'invoice-footer-probe.pdf');
    fs.writeFileSync(output, pdf);

    const python = [
      'import sys',
      'from pypdf import PdfReader',
      'reader = PdfReader(sys.argv[1])',
      'marker = sys.argv[2]',
      'assert len(reader.pages) >= 4, f"Expected >=4 pages, got {len(reader.pages)}"',
      'ys = []',
      'for number, page in enumerate(reader.pages, 1):',
      '    chunks = []',
      '    def visit(text, cm, tm, font, size):',
      '        if text:',
      '            x = cm[0] * tm[4] + cm[2] * tm[5] + cm[4]',
      '            y = cm[1] * tm[4] + cm[3] * tm[5] + cm[5]',
      '            chunks.append((text, x, y))',
      '    page.extract_text(visitor_text=visit)',
      '    page_text = page.extract_text() or ""',
      '    assert marker in page_text, f"Missing footer on PDF page {number}; extracted text: {page_text[-240:]!r}"',
      '    marker_chunks = [(x, y) for text, x, y in chunks if marker in text]',
      '    assert marker_chunks, f"Could not locate footer text coordinates on page {number}"',
      '    y = marker_chunks[0][1]',
      '    assert 0 <= y <= 85, f"Footer on page {number} is not in the bottom 85 pt (y={y:.1f} pt)"',
      '    ys.append(round(y, 1))',
      'print(f"PASS: {len(reader.pages)} PDF pages; native footer on every page, y={ys} pt from bottom")'
    ].join('\\n');
    const verification = spawnSync('python', ['-c', python, output, marker], { encoding: 'utf8' });
    if (verification.stdout) process.stdout.write(verification.stdout);
    if (verification.stderr) process.stderr.write(verification.stderr);
    if (verification.status !== 0) {
      throw new Error(verification.stderr || verification.stdout || 'PDF footer assertion failed.');
    }
  } finally {
    window.destroy();
    app.quit();
  }
}

run().catch(error => {
  console.error(error);
  app.exit(1);
});
