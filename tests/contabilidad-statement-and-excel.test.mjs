import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  aggregateAccountCategoryTotals,
  computeEventCategoryBreakdown,
} from '../src/modules/reports/contabilidad/contabilidadCategoryTotals.js';

const ROOT_DIR = process.cwd();

test('computeEventCategoryBreakdown calcula totales exactos por categoría por línea de evento (con USD y descuento prorrateado)', () => {
  // Evento ejemplo: 15,000 Alimentos & Bebidas + 10,000 Misceláneos + 5,000 Hospedaje JDL + 2,000 Terceros
  const quote = {
    currency: 'GTQ',
    subtotal: 32000,
    total: 32000,
    items: [
      { name: 'Almuerzos Servidos', category: 'Alimentos & Bebidas', qty: 150, price: 100 }, // 15,000
      { name: 'Montaje Audio y Luces', category: 'Misceláneos', qty: 1, price: 10000 }, // 10,000
      { name: 'Habitación Doble JDL', category: 'Habitaciones', qty: 5, price: 1000 }, // 5,000
      { name: 'Hotel Externo Aliado', category: 'Hospedaje de Terceros', qty: 2, price: 1000 }, // 2,000
    ],
  };

  const bd = computeEventCategoryBreakdown(quote, { fallbackTotalGtq: 32000, eventDate: '2026-11-15' });
  assert.equal(bd.totals.alimentosBebidas, 15000);
  assert.equal(bd.totals.miscelaneos, 10000);
  assert.equal(bd.totals.hospedajeJdl, 5000);
  assert.equal(bd.totals.hospedajeTerceros, 2000);
  assert.equal(bd.totalGtq, 32000);

  // Con 10% de descuento global (32,000 -> 28,800): cada categoría se prorratea y cuadra al centavo
  const discountedQuote = { ...quote, discountAmount: 3200, total: 28800 };
  const bdDisc = computeEventCategoryBreakdown(discountedQuote, { fallbackTotalGtq: 28800 });
  assert.equal(bdDisc.totals.alimentosBebidas, 13500);
  assert.equal(bdDisc.totals.miscelaneos, 9000);
  assert.equal(bdDisc.totals.hospedajeJdl, 4500);
  assert.equal(bdDisc.totals.hospedajeTerceros, 1800);
  const sumDisc =
    bdDisc.totals.alimentosBebidas +
    bdDisc.totals.miscelaneos +
    bdDisc.totals.hospedajeJdl +
    bdDisc.totals.hospedajeTerceros;
  assert.equal(sumDisc, 28800);

  // En USD (TC 7.80): $1,000 Alimentos + $500 Habitaciones JDL = Q 7,800 + Q 3,900
  const usdQuote = {
    currency: 'USD',
    exchangeRate: 7.8,
    subtotal: 1500,
    total: 1500,
    items: [
      { name: 'Cena de Gala', category: 'Alimentos & Bebidas', qty: 10, price: 100 },
      { name: 'Bungalow JDL', category: 'Hospedaje JDL', qty: 2, price: 250 },
    ],
  };
  const bdUsd = computeEventCategoryBreakdown(usdQuote, { fallbackExchangeRate: 7.8 });
  assert.equal(bdUsd.totals.alimentosBebidas, 7800);
  assert.equal(bdUsd.totals.hospedajeJdl, 3900);
  assert.equal(bdUsd.totalGtq, 11700);

  // Agregación por empresa (Cartera por Empresa)
  const companyTotals = aggregateAccountCategoryTotals([
    { quote, total: 32000, exchangeRate: 1 },
    { quote: usdQuote, total: 11700, exchangeRate: 7.8 },
  ]);
  assert.equal(companyTotals.alimentosBebidas, 22800);
  assert.equal(companyTotals.hospedajeJdl, 8900);
  assert.equal(companyTotals.hospedajeTerceros, 2000);
  assert.equal(companyTotals.miscelaneos, 10000);
});

test('Estado de Cuenta es pantalla completa (no modal flotante) y Excel incluye columnas por categoría + TOTALES', () => {
  const modalJsx = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/contabilidad/ContabilidadEventStatementModal.jsx'),
    'utf8'
  );
  const contabJsx = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/ReportsContabilidad.jsx'),
    'utf8'
  );
  const exportJs = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/contabilidad/contabilidadExportPrint.js'),
    'utf8'
  );
  const cssFile = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/styles/contabilidad-event-statement.css'),
    'utf8'
  );
  const barrelCss = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/reports.css'),
    'utf8'
  );

  // Pantalla completa sin createPortal flotante ni emojis OS
  assert.ok(!modalJsx.includes('createPortal'), 'ContabilidadEventStatementModal ya no debe renderizarse como modal flotante con createPortal');
  assert.ok(modalJsx.includes('className="ces-page"'), 'Debe usar el contenedor pantalla completa .ces-page');
  assert.ok(modalJsx.includes('Volver a Cartera'), 'Debe incluir botón Volver a Cartera');
  assert.ok(modalJsx.includes('exportEventStatementExcel'), 'Debe incluir botón Exportar Excel individual');
  assert.ok(modalJsx.includes('Resumen por Categoría'), 'Debe mostrar el Resumen por Categoría en el panel lateral');
  assert.ok(!/[⚠️⭐✏️💳⚡📌]/.test(modalJsx), 'No debe usar emojis del SO en el Estado de Cuenta');
  assert.ok(!/[📌]/.test(exportJs), 'No debe usar emojis del SO en impresión/exportación');

  // Renderizado condicional a pantalla completa en ReportsContabilidad
  assert.ok(contabJsx.includes('{!activeEventStatementRow ? ('), 'ReportsContabilidad debe renderizar el Estado de Cuenta a pantalla completa');

  // Excel consolidado con 4 columnas de categoría + fila de totales + Blob URL en print
  assert.ok(exportJs.includes('Alimentos & Bebidas (GTQ)'), 'Excel debe incluir columna Alimentos & Bebidas (GTQ)');
  assert.ok(exportJs.includes('Hospedaje JDL (GTQ)'), 'Excel debe incluir columna Hospedaje JDL (GTQ)');
  assert.ok(exportJs.includes('Hospedaje Terceros (GTQ)'), 'Excel debe incluir columna Hospedaje Terceros (GTQ)');
  assert.ok(exportJs.includes('Misceláneos (GTQ)'), 'Excel debe incluir columna Misceláneos (GTQ)');
  assert.ok(exportJs.includes('TOTALES GENERALES'), 'Excel debe incluir fila TOTALES GENERALES');
  assert.ok(exportJs.includes('export async function exportEventStatementExcel'), 'Debe exportar Excel individual del evento');
  assert.ok(exportJs.includes('URL.createObjectURL(blob)'), 'Impresión debe usar Blob URL seguro contra CSP');

  // CSS modular
  assert.ok(barrelCss.includes("@import './styles/contabilidad-event-statement.css';"), 'reports.css debe importar contabilidad-event-statement.css');
  assert.ok(cssFile.includes('@layer modules'), 'contabilidad-event-statement.css debe estar dentro de @layer modules');
  assert.ok(cssFile.includes('.ces-mobile-list'), 'Debe incluir tarjetas Bento en móvil (<= 768px)');
});

test('Filtros de Estado de Cuenta Contable alineados a 40px sin desborde en Vendedor', () => {
  const desktopJsx = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/contabilidad/ContabilidadDesktopView.jsx'),
    'utf8'
  );
  const filtersCss = fs.readFileSync(
    path.join(ROOT_DIR, 'src/modules/reports/styles/contabilidad-estados/part-01.css'),
    'utf8'
  );

  let depth = 0;
  for (const ch of filtersCss) {
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    assert.ok(depth >= 0, 'part-01.css: llave de cierre inesperada');
  }
  assert.equal(depth, 0, 'part-01.css: llaves desbalanceadas');

  assert.ok(
    !desktopJsx.includes("style={{ minWidth: '200px' }}"),
    'Vendedor no debe forzar minWidth inline que desborde su columna del grid'
  );
  assert.ok(
    filtersCss.includes('height: 40px !important;'),
    'Inputs y selects de filtros deben igualar los 40px de altura de BentoSelect'
  );
  assert.ok(
    filtersCss.includes('min-width: 0;'),
    '.acct-filter-group debe usar min-width: 0 para evitar solapamiento horizontal'
  );
  assert.ok(
    filtersCss.includes('align-items: end;'),
    '.acct-secondary-filters-grid debe alinear todos los campos por su base'
  );
});
