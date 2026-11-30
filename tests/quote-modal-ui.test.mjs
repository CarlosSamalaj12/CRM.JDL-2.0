import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const quoteModalPath = new URL('../src/modules/calendar/components/QuoteModal.jsx', import.meta.url);
const quoteDesktopViewPath = new URL('../src/modules/calendar/components/quoteModal/QuoteDesktopView.jsx', import.meta.url);
const quoteCatalogGridPath = new URL('../src/modules/calendar/components/quoteModal/QuoteCatalogAndCartGrid.jsx', import.meta.url);
const quoteDocPanelPath = new URL('../src/modules/calendar/components/quoteModal/QuoteDocSettingsPanel.jsx', import.meta.url);
const quotePrintModalsPath = new URL('../src/modules/calendar/components/quoteModal/quotePrintModals.js', import.meta.url);
const quoteModalCssPath = new URL('../src/modules/calendar/components/QuoteModal.css', import.meta.url);
const searchModulePath = new URL('../src/modules/search/components/searchExport.js', import.meta.url);

async function readCssWithImports(entryUrl) {
  const code = await readFile(entryUrl, 'utf8');
  const imports = [...code.matchAll(/@import\s+['"]\.\/([^'"]+)['"]\s*;/g)];
  if (!imports.length) return code;
  const parts = await Promise.all(imports.map((m) => readCssWithImports(new URL(`./${m[1]}`, entryUrl))));
  return `${code}\n${parts.join('\n')}`;
}

async function readQuoteModalSources() {
  const [main, desktop, grid, docPanel, modals] = await Promise.all([
    readFile(quoteModalPath, 'utf8'),
    readFile(quoteDesktopViewPath, 'utf8'),
    readFile(quoteCatalogGridPath, 'utf8'),
    readFile(quoteDocPanelPath, 'utf8'),
    readFile(quotePrintModalsPath, 'utf8'),
  ]);
  return `${main}\n${desktop}\n${grid}\n${docPanel}\n${modals}`;
}

test('la exportación usa un único import de ExcelJS compatible con navegador', async () => {
  const source = await readFile(searchModulePath, 'utf8');

  assert.match(source, /await import\('exceljs\/dist\/exceljs\.min\.js'\)/);
  assert.doesNotMatch(source, /await import\('exceljs'\)/);
});

test('cada servicio ofrece solamente el icono rojo para eliminar', async () => {
  const source = await readQuoteModalSources();
  const cssSource = await readCssWithImports(quoteModalCssPath);
  const rowActionButtons = source.match(/className="qp-row-action-btn(?: btn-del)?"/g) ?? [];

  assert.equal(rowActionButtons.length, 1);
  assert.match(cssSource, /\.qp-row-action-btn \{[\s\S]{0,350}color: #ef4444;/);
  assert.match(source, /className="qp-row-action-btn btn-del"[\s\S]{0,500}aria-label=\{`Eliminar servicio[\s\S]{0,300}<Trash2 className="qp-delete-icon"/);
  assert.match(cssSource, /#qp-root \.qp-row-action-btn\.btn-del::after \{ display: none !important; \}/);
  assert.match(cssSource, /#qp-root \.qp-row-action-btn \.qp-delete-icon \{[\s\S]{0,400}stroke: #dc2626 !important;[\s\S]{0,150}visibility: visible !important;/);
  assert.doesNotMatch(source, /<span>Eliminar<\/span>/);
  assert.doesNotMatch(source, /onClick=\{\(\) => handleMoveSingle\(item\.rowId/);
  assert.doesNotMatch(source, /onClick=\{\(\) => handleDuplicateSingle\(item\.rowId\)\}/);
});

test('la fila seleccionada muestra una marca independiente dentro del cuadro', async () => {
  const source = await readQuoteModalSources();
  const cssSource = await readCssWithImports(quoteModalCssPath);

  assert.match(source, /aria-selected=\{selectedItemIds\.has\(item\.rowId\)\}/);
  assert.match(source, /aria-label=\{`Seleccionar servicio \$\{item\.name/);
  assert.match(cssSource, /tr\.sel td \{ background: #dbeafe !important;/);
  assert.match(cssSource, /tr\.sel td:first-child \{ box-shadow: inset 4px 0 #2563eb !important;/);
  assert.match(cssSource, /\.qp-checkbox-control\.is-checked \.qp-checkbox-indicator \{[\s\S]{0,150}background: #10b981;/);
  assert.match(source, /className=\{`qp-checkbox-control \$\{selectedItemIds\.has\(item\.rowId\) \? 'is-checked' : ''\}`\}/);
  assert.match(source, /selectedItemIds\.has\(item\.rowId\) && <Check className="qp-checkbox-check"/);
});

test('el encabezado no repite las acciones disponibles en la barra flotante', async () => {
  const [gridSource, desktopSource] = await Promise.all([
    readFile(quoteCatalogGridPath, 'utf8'),
    readFile(quoteDesktopViewPath, 'utf8'),
  ]);
  const headerStart = gridSource.indexOf('className="qp-cart-sticky-header"');
  const headerEnd = gridSource.indexOf('{menuMontajeSummary.count > 0', headerStart);
  const header = gridSource.slice(headerStart, headerEnd);

  assert.ok(headerStart >= 0 && headerEnd > headerStart);
  assert.doesNotMatch(header, /selectedItemIds|Duplicar|Subir|Bajar|Limpiar|Deseleccionar/);
  assert.match(desktopSource, /className="qp-floating-selection-bar"/);
});

test('modal de selección de formato de impresión erradica emojis y utiliza Bento cards con SVG minimalistas', async () => {
  const source = await readFile(quotePrintModalsPath, 'utf8');
  const cssPath = new URL('../src/modules/calendar/components/quoteMobile.css', import.meta.url);
  const cssSource = await readCssWithImports(cssPath);

  // Verifica que showPrintFormatModal no use emojis del sistema
  const fnStart = source.indexOf('export function showPrintFormatModal');
  const fnEnd = source.indexOf('export function showQuoteSavedModal', fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart);
  const modalCode = source.slice(fnStart, fnEnd);

  assert.doesNotMatch(modalCode, /📄|📋|🔒|→/);
  assert.match(modalCode, /icon:\s*null/);
  assert.match(modalCode, /popup:\s*['"]qformat-swal-popup['"]/);
  assert.match(modalCode, /qformat-card is-standard/);
  assert.match(modalCode, /qformat-card is-completa/);
  assert.match(modalCode, /qformat-card is-sin-precios/);
  assert.match(modalCode, /<svg width="22" height="22" viewBox="0 0 24 24"/);

  // Verifica clases ejecutivas en el CSS
  assert.match(cssSource, /\.qformat-swal-popup/);
  assert.match(cssSource, /\.qformat-card/);
  assert.match(cssSource, /\.qformat-pill/);
  assert.match(cssSource, /\.qformat-cancel-btn/);
  assert.match(cssSource, /\.qformat-card\.is-standard:hover/);
});

test('modal de cotización guardada erradica el check verde genérico de SweetAlert y emojis, usando animación SVG y Bento cards', async () => {
  const source = await readFile(quotePrintModalsPath, 'utf8');
  const cssPath = new URL('../src/modules/calendar/components/quoteMobile.css', import.meta.url);
  const cssSource = await readCssWithImports(cssPath);

  // Verifica que showQuoteSavedModal no use emojis del sistema ni icon: 'success'
  const fnStart = source.indexOf('export function showQuoteSavedModal');
  assert.ok(fnStart >= 0);
  const modalCode = source.slice(fnStart);

  assert.doesNotMatch(modalCode, /🖨️|💬|❌/);
  assert.match(modalCode, /icon:\s*null/);
  assert.match(modalCode, /popup:\s*['"]qsave-swal-popup['"]/);
  assert.match(modalCode, /qsave-badge-icon/);
  assert.match(modalCode, /qsave-check-svg/);
  assert.match(modalCode, /qsave-check-path/);
  assert.match(modalCode, /qsave-card is-print/);
  assert.match(modalCode, /qsave-card is-whatsapp/);

  // Verifica clases y animaciones ejecutivas en quoteMobile.css
  assert.match(cssSource, /\.qsave-swal-popup/);
  assert.match(cssSource, /\.qsave-badge-icon/);
  assert.match(cssSource, /@keyframes qsave-ring-pulse/);
  assert.match(cssSource, /@keyframes qsave-check-draw/);
  assert.match(cssSource, /\.qsave-card\.is-print:hover/);
  assert.match(cssSource, /\.qsave-card\.is-whatsapp:hover/);
  assert.match(cssSource, /\.qwa-swal-popup/);
});


