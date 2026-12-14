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
@page { size: A4; margin: 0 0 42mm 0; }
html, body { margin: 0; padding: 0; }
.invoicePage { width: 210mm; font: 10pt Arial, sans-serif; }
.row { height: 12mm; box-sizing: border-box; border-bottom: .3mm solid #ddd; break-inside: avoid; }
body > .invFoot {
  box-sizing: border-box; position: fixed; left: 0; bottom: -42mm;
  width: 210mm; height: 22mm; padding: 0 0 4mm 20mm;
  display: flex; align-items: flex-end; font: 9pt Arial, sans-serif;
}
</style></head><body>
<article class="invoicePage">${rows}<div class="invFoot"><div class="invTax">${marker}</div></div></article>
</body></html>`;

async function run() {
  await app.whenReady();
  const window = new BrowserWindow({ show: false });
  try {
    const printHtml = prepareInvoicePrintHtml(html);
    const footerIndex = printHtml.indexOf('<div class="invFoot"');
    const articleEnd = printHtml.indexOf('</article>');
    if (footerIndex < 0 || articleEnd < 0 || footerIndex < articleEnd) {
      throw new Error('Footer was not moved outside the multi-page invoice container.');
    }
    await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(printHtml));
    const pdf = await window.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true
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
      '        if text: chunks.append((text, float(tm[5])))',
      '    page.extract_text(visitor_text=visit)',
      '    page_text = page.extract_text() or ""',
      '    assert marker in page_text, f"Missing footer on PDF page {number}; extracted text: {page_text[-240:]!r}"',
      '    compact = "".join(ch for chunk, y in chunks for ch in chunk if not ch.isspace())',
      '    index = compact.find(marker)',
      '    if index >= 0:',
      '        compact_offset = 0',
      '        y = None',
      '        for chunk, chunk_y in chunks:',
      '            for ch in chunk:',
      '                if not ch.isspace():',
      '                    if compact_offset == index: y = chunk_y; break',
      '                    compact_offset += 1',
      '            if y is not None: break',
      '    else:',
      '        y = min((chunk_y for chunk, chunk_y in chunks if chunk.strip()), default=None)',
      '    assert y is not None, f"Could not locate footer text coordinates on page {number}"',
      '    assert 0 <= y <= 45, f"Footer on page {number} is not at the physical bottom (y={y:.1f} pt)"',
      '    ys.append(round(y, 1))',
      'print(f"PASS: {len(reader.pages)} PDF pages; footer found at bottom on every page (y={ys} pt)")'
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
