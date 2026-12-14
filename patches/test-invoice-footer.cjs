'use strict';

// Electron/Chromium regression test for the exact paged-media strategy used by
// the invoice exporter: one continuous content container plus a BODY-level
// fixed footer in the reserved @page bottom margin.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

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
<article class="invoicePage">${rows}</article>
<footer class="invFoot">${marker}</footer>
</body></html>`;

async function run() {
  await app.whenReady();
  const window = new BrowserWindow({ show: false });
  try {
    await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const pdf = await window.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true
    });
    const output = path.join(process.cwd(), 'invoice-footer-probe.pdf');
    fs.writeFileSync(output, pdf);

    const verification = spawnSync('python', ['-c', [
      'import sys',
      'from pypdf import PdfReader',
      'reader = PdfReader(sys.argv[1])',
      'marker = sys.argv[2]',
      'assert len(reader.pages) >= 4, f"Expected >=4 pages, got {len(reader.pages)}"',
      'ys = []',
      'for number, page in enumerate(reader.pages, 1):',
      '    positions = []',
      '    def visit(text, cm, tm, font, size):',
      '        if marker in text: positions.append(float(tm[5]))',
      '    page.extract_text(visitor_text=visit)',
      '    assert positions, f"Missing footer on PDF page {number}"',
      '    y = min(positions)',
      '    assert 0 <= y <= 45, f"Footer on page {number} is not at the physical bottom (y={y:.1f} pt)"',
      '    ys.append(round(y, 1))',
      'print(f"PASS: {len(reader.pages)} PDF pages; footer found at bottom on every page (y={ys} pt)")'
    ].join('; '), output, marker], { encoding: 'utf8' });

    if (verification.status !== 0) {
      throw new Error(verification.stderr || verification.stdout || 'PDF footer assertion failed.');
    }
    process.stdout.write(verification.stdout);
  } finally {
    window.destroy();
    app.quit();
  }
}

run().catch(error => {
  console.error(error);
  app.exit(1);
});
