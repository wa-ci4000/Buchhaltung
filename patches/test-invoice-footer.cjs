'use strict';

// Electron/Chromium regression test for the invoice exporter's native PDF
// footerTemplate, using the exact embedded footer PNG from office.js.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareInvoicePrintHtml } = require('../desktop/invoice-print');

function testIndividualDiscountMarkup() {
  const officePath = path.join(__dirname, '..', 'desktop', 'renderer', 'office.js');
  const source = fs.readFileSync(officePath, 'utf8');
  const start = source.indexOf('  function lineNet(line){');
  const end = source.indexOf('  function amounts(', start);
  if (start < 0 || end < 0) throw new Error('Discount pricing helpers were not found in office.js.');
  const helpers = source.slice(start, end);
  const makeMarkup = new Function(
    'money',
    'afterDiscount',
    helpers + '\nreturn linePriceMarkup;'
  )(
    cents => (cents / 100).toFixed(2) + ' EUR',
    (cents, percent = 0) => Math.round(cents * (10000 - Math.round(percent * 100)) / 10000)
  );
  const discounted = makeMarkup({ qty: 1000, cents: 100000, discount: 10 });
  const expected = '<del>1000.00 EUR</del><span class="discountedAmount">900.00 EUR</span>';
  if (discounted !== expected) {
    throw new Error('10% position discount display is wrong: ' + discounted);
  }
  const regular = makeMarkup({ qty: 1000, cents: 100000, discount: 0 });
  if (regular !== '1000.00 EUR' || regular.includes('<del>')) {
    throw new Error('A position without discount must display its original price only.');
  }
}

testIndividualDiscountMarkup();

const marker = 'FOOTER_EVERY_PAGE_REGRESSION_MARKER';
const rows = Array.from({ length: 100 }, (_, i) =>
  '<section class="row">Position ' + (i + 1) + ' – Inhalt der mehrseitigen Testrechnung</section>'
).join('');


const officePath = path.join(__dirname, '..', 'desktop', 'renderer', 'office.js');
const officeSource = fs.readFileSync(officePath, 'utf8');
const footerImageMatch = /<div class="invFoot"><img src="data:image[^,]+;base64,([^"]+)"/.exec(officeSource);
if (!footerImageMatch) throw new Error('Could not extract the actual embedded invoice footer PNG from office.js.');
const footerMarkup = '<div class="invFoot"><img src="data:image/png;base64,' +
  footerImageMatch[1] + '" alt="invoice footer"><div class="invTax">' + marker + '</div></div>';

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 0 0 1.7in 0; }
html, body { margin: 0; padding: 0; }
.invoicePage { width: 210mm; font: 10pt Arial, sans-serif; }
.row { height: 12mm; box-sizing: border-box; border-bottom: .3mm solid #ddd; break-inside: avoid; }
</style></head><body>
<article class="invoicePage">${rows}
${footerMarkup}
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
      headerTemplate: printData.headerTemplate,
      footerTemplate: printData.footerTemplate,
      margins: { top: 0, bottom: 1.7, left: 0, right: 0 }
    });
    const output = path.join(process.cwd(), 'invoice-footer-probe.pdf');
    fs.writeFileSync(output, pdf);

    const python = [
      'import sys',
      'from pypdf import PdfReader',
      'import pymupdf as fitz',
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
      'doc = fitz.open(sys.argv[1])',
      'for number, page in enumerate(doc, 1):',
      '    image_info = page.get_image_info(xrefs=True)',
      '    boxes = [info["bbox"] for info in image_info]',
      '    edge_images = [box for box in boxes if box[0] <= 0.01 and box[2] >= page.rect.width - 0.01 and box[3] >= page.rect.height - 0.01]',
      '    assert edge_images, f"Actual footer PNG does not geometrically reach all three page edges on page {number}; image boxes={boxes}, page={page.rect}"',
      '    edge_bleed_images = [box for box in edge_images if box[2] >= page.rect.width + 0.2 and box[3] >= page.rect.height + 0.75]',
      '    assert edge_bleed_images, f"Footer bleed is too small to cover sub-pixel rounding on page {number}; image boxes={boxes}, page={page.rect}"',
      '    pix = page.get_pixmap(matrix=fitz.Matrix(1, 1), alpha=False)',
      '    row = pix.height - 1',
      '    def is_footer_pixel(x, y):',
      '        offset = y * pix.stride + x * pix.n',
      '        r, g, b = pix.samples[offset:offset+3]',
      '        return not (r >= 245 and g >= 245 and b >= 245)',
      '    missing_bottom = [x for x in range(pix.width) if not is_footer_pixel(x, row)]',
      '    assert not missing_bottom, f"Footer does not touch the entire bottom edge on PDF page {number}; first missing x pixels: {missing_bottom[:12]}"',
      '    right_top = max(0, pix.height - 20)',
      '    missing_right = [y for y in range(right_top, pix.height) if not is_footer_pixel(pix.width - 1, y)]',
      '    assert not missing_right, f"Footer does not touch the right page edge on PDF page {number}; first missing y pixels: {missing_right[:12]}"',
      'print(f"PASS: {len(reader.pages)} PDF pages; the real embedded footer PNG reaches the left, right and bottom page edges; no white edge gaps; y={ys} pt from bottom")'
    ].join('\n');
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
