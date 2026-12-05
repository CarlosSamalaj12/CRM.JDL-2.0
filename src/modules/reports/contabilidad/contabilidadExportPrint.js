import { getQuoteFinancialAmounts } from '../components/eventSeriesUtils';
import toast from 'react-hot-toast';
import {
  aggregateAccountCategoryTotals,
  computeEventCategoryBreakdown,
} from './contabilidadCategoryTotals';
import { round2 } from '../ingresosCategorias/ingresosCategoriasUtils';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openBlobPrintHtml(html) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
  if (!win) {
    URL.revokeObjectURL(blobUrl);
    toast.error('Permite las ventanas emergentes para imprimir el documento.');
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  return true;
}

function downloadWorkbookBuffer(buffer, fileName) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function exportContabilidadExcel({ accounts = [] }) {
  try {
    const now = new Date();
    const nowStr = now.toISOString().slice(0, 10);
    const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const ExcelJSModule = await import('exceljs/dist/exceljs.min.js');
    const ExcelJS = ExcelJSModule.default || ExcelJSModule;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CRM Jardines del Lago';
    workbook.created = now;

    // ── HOJA 1: CARTERA POR EMPRESA (+ 4 COLUMNAS DE CATEGORÍA AL FINAL + TOTALES) ──
    const wsCompany = workbook.addWorksheet('Cartera por Empresa', {
      views: [{ showGridLines: true }],
    });

    wsCompany.mergeCells('A1:P1');
    const cTitle = wsCompany.getCell('A1');
    cTitle.value = 'JARDINES DEL LAGO — ESTADO DE CUENTA CONTABLE (CARTERA POR EMPRESA)';
    cTitle.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    cTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cTitle.alignment = { vertical: 'middle', horizontal: 'center' };
    wsCompany.getRow(1).height = 30;

    wsCompany.mergeCells('A2:P2');
    const cMeta = wsCompany.getCell('A2');
    cMeta.value = `Generado el: ${fechaGen}  •  Empresas en cartera: ${accounts.length}  •  Totales netos en Quetzales (GTQ) con desglose por categoría`;
    cMeta.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
    cMeta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cMeta.alignment = { vertical: 'middle', horizontal: 'center' };
    wsCompany.getRow(2).height = 20;
    wsCompany.getRow(3).height = 8;

    const companyCols = [
      { header: '#', width: 5, align: 'center' },
      { header: 'Estado Cartera', width: 18, align: 'center' },
      { header: 'Institución / Empresa', width: 34, align: 'left' },
      { header: 'Ejecutivo Asignado', width: 22, align: 'left' },
      { header: 'Teléfono', width: 14, align: 'center' },
      { header: 'No. Eventos', width: 12, align: 'center' },
      { header: 'Venta Neta (GTQ)', width: 18, align: 'right', currency: true },
      { header: 'Cobrado (GTQ)', width: 18, align: 'right', currency: true },
      { header: 'Saldo Pendiente (GTQ)', width: 19, align: 'right', currency: true },
      { header: 'Saldo a Favor (GTQ)', width: 18, align: 'right', currency: true },
      { header: 'Propuesta de Cobro', width: 18, align: 'center' },
      { header: 'Acción Recomendada', width: 26, align: 'left' },
      { header: 'Alimentos & Bebidas (GTQ)', width: 22, align: 'right', currency: true, catColor: 'FF2563EB' },
      { header: 'Hospedaje JDL (GTQ)', width: 20, align: 'right', currency: true, catColor: 'FF7C3AED' },
      { header: 'Hospedaje Terceros (GTQ)', width: 22, align: 'right', currency: true, catColor: 'FFD97706' },
      { header: 'Misceláneos (GTQ)', width: 20, align: 'right', currency: true, catColor: 'FF059669' },
    ];

    const cHead = wsCompany.getRow(4);
    cHead.height = 28;
    companyCols.forEach((col, i) => {
      const cell = cHead.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col.catColor || 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align, wrapText: true };
      wsCompany.getColumn(i + 1).width = col.width;
    });

    const companySums = {
      eventsCount: 0,
      netAmount: 0,
      collectedAmount: 0,
      pendingAmount: 0,
      creditAmount: 0,
      alimentosBebidas: 0,
      hospedajeJdl: 0,
      hospedajeTerceros: 0,
      miscelaneos: 0,
    };

    accounts.forEach((a, idx) => {
      const catTotals = aggregateAccountCategoryTotals(a.rows || []);
      const r = wsCompany.getRow(5 + idx);
      r.height = 22;

      const vals = [
        idx + 1,
        a.collectionBadgeText || '',
        a.companyName || '',
        a.primarySeller || '',
        a.contactPhone || 'S/N',
        Number(a.eventsCount || 0),
        round2(a.netAmount),
        round2(a.collectedAmount),
        round2(a.pendingAmount),
        round2(a.creditAmount),
        a.collectionDueLabel || '',
        a.collectionEta || '',
        catTotals.alimentosBebidas,
        catTotals.hospedajeJdl,
        catTotals.hospedajeTerceros,
        catTotals.miscelaneos,
      ];

      companySums.eventsCount += Number(a.eventsCount || 0);
      companySums.netAmount = round2(companySums.netAmount + round2(a.netAmount));
      companySums.collectedAmount = round2(companySums.collectedAmount + round2(a.collectedAmount));
      companySums.pendingAmount = round2(companySums.pendingAmount + round2(a.pendingAmount));
      companySums.creditAmount = round2(companySums.creditAmount + round2(a.creditAmount));
      companySums.alimentosBebidas = round2(companySums.alimentosBebidas + catTotals.alimentosBebidas);
      companySums.hospedajeJdl = round2(companySums.hospedajeJdl + catTotals.hospedajeJdl);
      companySums.hospedajeTerceros = round2(companySums.hospedajeTerceros + catTotals.hospedajeTerceros);
      companySums.miscelaneos = round2(companySums.miscelaneos + catTotals.miscelaneos);

      vals.forEach((v, colIdx) => {
        const cell = r.getCell(colIdx + 1);
        cell.value = v;
        cell.alignment = { vertical: 'middle', horizontal: companyCols[colIdx].align };
        if (companyCols[colIdx].currency) cell.numFmt = '"Q"#,##0.00';
        if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
      });
    });

    const cTotRow = wsCompany.getRow(5 + accounts.length);
    cTotRow.height = 25;
    cTotRow.getCell(3).value = 'TOTALES GENERALES';
    cTotRow.getCell(6).value = companySums.eventsCount;
    cTotRow.getCell(7).value = companySums.netAmount;
    cTotRow.getCell(8).value = companySums.collectedAmount;
    cTotRow.getCell(9).value = companySums.pendingAmount;
    cTotRow.getCell(10).value = companySums.creditAmount;
    cTotRow.getCell(13).value = companySums.alimentosBebidas;
    cTotRow.getCell(14).value = companySums.hospedajeJdl;
    cTotRow.getCell(15).value = companySums.hospedajeTerceros;
    cTotRow.getCell(16).value = companySums.miscelaneos;
    for (let c = 1; c <= 16; c++) {
      const cell = cTotRow.getCell(c);
      cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.alignment = { vertical: 'middle', horizontal: companyCols[c - 1].align };
      if (companyCols[c - 1].currency) cell.numFmt = '"Q"#,##0.00';
    }

    // ── HOJA 2: DETALLE DE EVENTOS (+ 4 COLUMNAS DE CATEGORÍA AL FINAL DE CADA LÍNEA DE EVENTO) ──
    const wsEvents = workbook.addWorksheet('Detalle de Eventos', {
      views: [{ showGridLines: true }],
    });

    const eventRows = [];
    accounts.forEach((a) => {
      (a.rows || []).forEach((r) => {
        const bd = computeEventCategoryBreakdown(r.quote, {
          fallbackTotalGtq: r.total,
          fallbackExchangeRate: r.exchangeRate,
          eventDate: r.eventDate,
        });
        eventRows.push({
          companyName: a.companyName || '',
          folio: r.folio || r.refId || '',
          name: r.name || '',
          eventDate: r.eventDate || '',
          salon: r.salonesLabel || r.salon || '',
          userName: r.userName || '',
          pax: Number(r.pax || 0),
          total: round2(r.total),
          advancesTotal: round2(r.advancesTotal),
          balancePending: round2(r.balancePending),
          currency: r.isUsd ? 'USD' : 'GTQ',
          exchangeRate: r.isUsd ? Number(r.exchangeRate || 7.75) : 1,
          alimentosBebidas: bd.totals.alimentosBebidas,
          hospedajeJdl: bd.totals.hospedajeJdl,
          hospedajeTerceros: bd.totals.hospedajeTerceros,
          miscelaneos: bd.totals.miscelaneos,
        });
      });
    });

    wsEvents.mergeCells('A1:P1');
    const eTitle = wsEvents.getCell('A1');
    eTitle.value = 'JARDINES DEL LAGO — DETALLE DE EVENTOS Y TOTALES POR CATEGORÍA (GTQ)';
    eTitle.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    eTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    eTitle.alignment = { vertical: 'middle', horizontal: 'center' };
    wsEvents.getRow(1).height = 30;

    wsEvents.mergeCells('A2:P2');
    const eMeta = wsEvents.getCell('A2');
    eMeta.value = `Generado el: ${fechaGen}  •  Eventos listados: ${eventRows.length}  •  Cada fila incluye su desglose neto por categoría al final`;
    eMeta.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
    eMeta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    eMeta.alignment = { vertical: 'middle', horizontal: 'center' };
    wsEvents.getRow(2).height = 20;
    wsEvents.getRow(3).height = 8;

    const eventCols = [
      { header: 'Empresa', width: 30, align: 'left' },
      { header: 'Cotización / Folio', width: 16, align: 'center' },
      { header: 'Nombre del Evento', width: 30, align: 'left' },
      { header: 'Fecha Evento', width: 14, align: 'center' },
      { header: 'Salón', width: 18, align: 'left' },
      { header: 'Vendedor', width: 20, align: 'left' },
      { header: 'PAX', width: 9, align: 'center' },
      { header: 'Total Contratado (GTQ)', width: 20, align: 'right', currency: true },
      { header: 'Total Cobrado (GTQ)', width: 19, align: 'right', currency: true },
      { header: 'Saldo Pendiente (GTQ)', width: 20, align: 'right', currency: true },
      { header: 'Moneda', width: 10, align: 'center' },
      { header: 'T. Cambio', width: 11, align: 'right' },
      { header: 'Alimentos & Bebidas (GTQ)', width: 22, align: 'right', currency: true, catColor: 'FF2563EB' },
      { header: 'Hospedaje JDL (GTQ)', width: 20, align: 'right', currency: true, catColor: 'FF7C3AED' },
      { header: 'Hospedaje Terceros (GTQ)', width: 22, align: 'right', currency: true, catColor: 'FFD97706' },
      { header: 'Misceláneos (GTQ)', width: 20, align: 'right', currency: true, catColor: 'FF059669' },
    ];

    const eHead = wsEvents.getRow(4);
    eHead.height = 28;
    eventCols.forEach((col, i) => {
      const cell = eHead.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col.catColor || 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align, wrapText: true };
      wsEvents.getColumn(i + 1).width = col.width;
    });

    const eventSums = {
      pax: 0,
      total: 0,
      advancesTotal: 0,
      balancePending: 0,
      alimentosBebidas: 0,
      hospedajeJdl: 0,
      hospedajeTerceros: 0,
      miscelaneos: 0,
    };

    eventRows.forEach((ev, idx) => {
      const row = wsEvents.getRow(5 + idx);
      row.height = 21;
      const vals = [
        ev.companyName,
        ev.folio,
        ev.name,
        ev.eventDate,
        ev.salon,
        ev.userName,
        ev.pax,
        ev.total,
        ev.advancesTotal,
        ev.balancePending,
        ev.currency,
        ev.exchangeRate,
        ev.alimentosBebidas,
        ev.hospedajeJdl,
        ev.hospedajeTerceros,
        ev.miscelaneos,
      ];

      eventSums.pax += ev.pax;
      eventSums.total = round2(eventSums.total + ev.total);
      eventSums.advancesTotal = round2(eventSums.advancesTotal + ev.advancesTotal);
      eventSums.balancePending = round2(eventSums.balancePending + ev.balancePending);
      eventSums.alimentosBebidas = round2(eventSums.alimentosBebidas + ev.alimentosBebidas);
      eventSums.hospedajeJdl = round2(eventSums.hospedajeJdl + ev.hospedajeJdl);
      eventSums.hospedajeTerceros = round2(eventSums.hospedajeTerceros + ev.hospedajeTerceros);
      eventSums.miscelaneos = round2(eventSums.miscelaneos + ev.miscelaneos);

      vals.forEach((v, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        cell.value = v;
        cell.alignment = { vertical: 'middle', horizontal: eventCols[colIdx].align };
        if (eventCols[colIdx].currency) cell.numFmt = '"Q"#,##0.00';
        if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
      });
    });

    const eTotRow = wsEvents.getRow(5 + eventRows.length);
    eTotRow.height = 25;
    eTotRow.getCell(3).value = 'TOTALES GENERALES';
    eTotRow.getCell(7).value = eventSums.pax;
    eTotRow.getCell(8).value = eventSums.total;
    eTotRow.getCell(9).value = eventSums.advancesTotal;
    eTotRow.getCell(10).value = eventSums.balancePending;
    eTotRow.getCell(13).value = eventSums.alimentosBebidas;
    eTotRow.getCell(14).value = eventSums.hospedajeJdl;
    eTotRow.getCell(15).value = eventSums.hospedajeTerceros;
    eTotRow.getCell(16).value = eventSums.miscelaneos;
    for (let c = 1; c <= 16; c++) {
      const cell = eTotRow.getCell(c);
      cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.alignment = { vertical: 'middle', horizontal: eventCols[c - 1].align };
      if (eventCols[c - 1].currency) cell.numFmt = '"Q"#,##0.00';
    }

    const buffer = await workbook.xlsx.writeBuffer();
    downloadWorkbookBuffer(buffer, `Estado_de_Cuenta_Contable_${nowStr}.xlsx`);
    toast.success('Reporte Excel con totales por categoría generado');
  } catch (err) {
    console.error('Error al exportar Excel contable:', err);
    toast.error('Error al generar el archivo Excel.');
  }
}

export async function exportEventStatementExcel(row) {
  if (!row) return;
  try {
    const now = new Date();
    const nowStr = now.toISOString().slice(0, 10);
    const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const ExcelJSModule = await import('exceljs/dist/exceljs.min.js');
    const ExcelJS = ExcelJSModule.default || ExcelJSModule;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CRM Jardines del Lago';
    workbook.created = now;

    const fin = getQuoteFinancialAmounts(row.quote, row.exchangeRate);
    const effectiveTotal = round2(Number(row.total) > 0 ? Number(row.total) : fin.totalGtq);
    const effectiveAdvTotal = round2(Number(row.advancesTotal) || 0);
    const effectivePending = round2(Math.max(0, effectiveTotal - effectiveAdvTotal));
    const effectiveCredit = round2(Math.max(0, effectiveAdvTotal - effectiveTotal));
    const breakdown = computeEventCategoryBreakdown(row.quote, {
      fallbackTotalGtq: effectiveTotal,
      fallbackExchangeRate: row.exchangeRate,
      eventDate: row.eventDate,
    });

    // ── HOJA 1: ESTADO DE CUENTA DEL EVENTO ──
    const ws = workbook.addWorksheet('Estado de Cuenta', {
      views: [{ showGridLines: true }],
    });

    ws.mergeCells('A1:F1');
    const title = ws.getCell('A1');
    title.value = `JARDINES DEL LAGO — ESTADO DE CUENTA DEL EVENTO (${row.folio || row.refId || ''})`;
    title.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    title.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(1).height = 30;

    ws.mergeCells('A2:F2');
    const meta = ws.getCell('A2');
    meta.value = `Cliente: ${row.companyName || row.clientName || 'Particular'}  •  Evento: ${row.name || ''}  •  Fecha: ${row.eventDate || '-'}  •  Generado: ${fechaGen}`;
    meta.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
    meta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    meta.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(2).height = 20;

    // Resumen Financiero + Totales por Categoría
    ws.getRow(4).values = ['RESUMEN FINANCIERO', 'MONTO (GTQ)', '', 'RESUMEN POR CATEGORÍA', 'PARTICIPACIÓN', 'TOTAL NETO (GTQ)'];
    ws.getRow(4).height = 24;
    for (let c = 1; c <= 6; c++) {
      if (c === 3) continue;
      const cell = ws.getRow(4).getCell(c);
      cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c <= 2 ? 'FF1E293B' : 'FF2563EB' } };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 || c === 4 ? 'left' : 'right' };
    }

    const finPairs = [
      ['Total Contratado (Neto)', effectiveTotal],
      ['Total Abonado', effectiveAdvTotal],
      ['Saldo Pendiente', effectivePending],
      ['Saldo a Favor', effectiveCredit],
    ];
    breakdown.sections.forEach((sec, idx) => {
      const r = ws.getRow(5 + idx);
      r.height = 21;
      r.getCell(1).value = finPairs[idx]?.[0] || '';
      r.getCell(2).value = finPairs[idx]?.[1] ?? 0;
      r.getCell(2).numFmt = '"Q"#,##0.00';
      r.getCell(2).font = { name: 'Segoe UI', size: 10, bold: true };
      r.getCell(4).value = sec.title;
      r.getCell(5).value = (sec.pct || 0) / 100;
      r.getCell(5).numFmt = '0.0%';
      r.getCell(6).value = sec.subtotalGtq;
      r.getCell(6).numFmt = '"Q"#,##0.00';
      r.getCell(6).font = { name: 'Segoe UI', size: 10, bold: true };
    });

    // Desglose detallado de servicios
    const startItemsRow = 11;
    ws.mergeCells(`A${startItemsRow}:F${startItemsRow}`);
    const secTitle = ws.getCell(`A${startItemsRow}`);
    secTitle.value = 'DESGLOSE DE SERVICIOS CONTRATADOS POR CATEGORÍA';
    secTitle.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    secTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    ws.getRow(startItemsRow).height = 24;

    const colDefs = [
      { header: 'Categoría', width: 24, align: 'left' },
      { header: 'Descripción del Servicio', width: 38, align: 'left' },
      { header: 'Fecha', width: 13, align: 'center' },
      { header: 'Cant.', width: 10, align: 'center' },
      { header: 'Precio Unit. (GTQ)', width: 18, align: 'right' },
      { header: 'Monto Neto (GTQ)', width: 20, align: 'right' },
    ];
    const hRow = ws.getRow(startItemsRow + 1);
    hRow.height = 24;
    colDefs.forEach((col, i) => {
      const cell = hRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align };
      ws.getColumn(i + 1).width = col.width;
    });

    let cursor = startItemsRow + 2;
    for (const sec of breakdown.sections) {
      for (const it of sec.items) {
        const r = ws.getRow(cursor++);
        r.height = 20;
        r.getCell(1).value = sec.title;
        r.getCell(2).value = it.name || 'Servicio';
        r.getCell(3).value = it.serviceDate || row.eventDate || '';
        r.getCell(4).value = it.qty;
        r.getCell(5).value = it.unitPriceGtq;
        r.getCell(6).value = it.netGtq;
        r.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
        r.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };
        r.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };
        r.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
        r.getCell(5).numFmt = '"Q"#,##0.00';
        r.getCell(6).numFmt = '"Q"#,##0.00';
      }
    }

    const totalRow = ws.getRow(cursor);
    totalRow.height = 24;
    totalRow.getCell(1).value = 'TOTAL CONTRATADO';
    totalRow.getCell(6).value = effectiveTotal;
    totalRow.getCell(6).numFmt = '"Q"#,##0.00';
    totalRow.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
    for (let c = 1; c <= 6; c++) {
      const cell = totalRow.getCell(c);
      cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    }

    // ── HOJA 2: HISTORIAL DE ABONOS ──
    const wsAdv = workbook.addWorksheet('Historial de Abonos', {
      views: [{ showGridLines: true }],
    });
    wsAdv.mergeCells('A1:G1');
    const aTitle = wsAdv.getCell('A1');
    aTitle.value = `HISTORIAL DE ABONOS / ANTICIPOS — ${row.name || ''} (${row.folio || row.refId || ''})`;
    aTitle.font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    aTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    aTitle.alignment = { vertical: 'middle', horizontal: 'center' };
    wsAdv.getRow(1).height = 28;

    const advCols = [
      { header: '#', width: 6, align: 'center' },
      { header: 'Fecha', width: 14, align: 'center' },
      { header: 'Forma de Pago', width: 18, align: 'left' },
      { header: 'No. Boleta / Ref.', width: 20, align: 'left' },
      { header: 'Concepto', width: 34, align: 'left' },
      { header: 'Aplicado Por', width: 22, align: 'left' },
      { header: 'Monto Abonado (GTQ)', width: 20, align: 'right' },
    ];
    const aHead = wsAdv.getRow(3);
    aHead.height = 24;
    advCols.forEach((col, i) => {
      const cell = aHead.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align };
      wsAdv.getColumn(i + 1).width = col.width;
    });

    const advances = Array.isArray(row.advances) ? row.advances : [];
    advances.forEach((adv, idx) => {
      const r = wsAdv.getRow(4 + idx);
      r.height = 20;
      r.getCell(1).value = idx + 1;
      r.getCell(2).value = adv.date || '-';
      r.getCell(3).value = adv.paymentType || '-';
      r.getCell(4).value = adv.voucherNumber || 'S/N';
      r.getCell(5).value = adv.description || '-';
      r.getCell(6).value = adv.createdByName || adv.userName || row.userName || 'Sistema';
      r.getCell(7).value = round2(adv.amount);
      r.getCell(7).numFmt = '"Q"#,##0.00';
      r.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
    });

    const aTot = wsAdv.getRow(4 + advances.length);
    aTot.height = 24;
    aTot.getCell(5).value = 'TOTAL ABONADO';
    aTot.getCell(7).value = effectiveAdvTotal;
    aTot.getCell(7).numFmt = '"Q"#,##0.00';
    aTot.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
    for (let c = 1; c <= 7; c++) {
      const cell = aTot.getCell(c);
      cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    }

    const safeFolio = String(row.folio || row.refId || 'Evento').replace(/[^a-zA-Z0-9_-]/g, '_');
    const buffer = await workbook.xlsx.writeBuffer();
    downloadWorkbookBuffer(buffer, `Estado_Cuenta_${safeFolio}_${nowStr}.xlsx`);
    toast.success('Excel del Estado de Cuenta descargado');
  } catch (err) {
    console.error('Error al exportar Excel del evento:', err);
    toast.error('No se pudo generar el Excel del evento.');
  }
}

export function printEventStatementDoc(row) {
  if (!row) return;
  const baseUrl = window.location.origin;
  const now = new Date().toLocaleDateString('es-GT', { year: 'numeric', month: 'long', day: 'numeric' });
  const quote = row.quote || {};
  const advances = row.advances || [];

  const finAmounts = getQuoteFinancialAmounts(quote, row.exchangeRate);
  const effectiveTotal = Number(row.total) > 0 ? Number(row.total) : finAmounts.totalGtq;
  const effectiveAdvTotal = Number(row.advancesTotal) || 0;
  const effectiveDelta = effectiveTotal - effectiveAdvTotal;
  const effectivePending = Math.max(0, effectiveDelta);
  const effectiveCredit = Math.max(0, -effectiveDelta);
  const effectivePaidPct = effectiveTotal > 0 ? ((effectiveAdvTotal / effectiveTotal) * 100).toFixed(1) : (effectiveAdvTotal > 0 ? '100.0' : '0.0');
  const effectiveRawUsd = Number(row.rawTotal || finAmounts.rawTotal || 0);

  const breakdown = computeEventCategoryBreakdown(quote, {
    fallbackTotalGtq: effectiveTotal,
    fallbackExchangeRate: row.exchangeRate,
    eventDate: row.eventDate,
  });

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Estado de Cuenta - ${escapeHtml(row.folio || row.name || 'Evento')}</title>
<style>
  @page { margin: 14mm 12mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', -apple-system, Arial, sans-serif; color: #0f172a; padding: 24px; font-size: 11.5px; line-height: 1.45; background: #fff; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 14px; border-bottom: 2px solid #0f172a; margin-bottom: 16px; }
  .header .logo { height: 56px; }
  .header h1 { font-size: 18px; color: #0f172a; letter-spacing: 0.4px; margin-bottom: 2px; }
  .header .sub { font-size: 10px; color: #64748b; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; }
  .meta-col { display: flex; flex-direction: column; gap: 4px; }
  .meta-item { display: flex; justify-content: space-between; font-size: 11px; gap: 8px; }
  .meta-label { color: #64748b; font-weight: 600; }
  .meta-value { font-weight: 700; color: #0f172a; text-align: right; }
  .cat-summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .cat-chip { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 3px solid #2563eb; border-radius: 6px; padding: 8px 10px; }
  .cat-chip-label { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; }
  .cat-chip-val { font-size: 12.5px; font-weight: 800; color: #0f172a; margin-top: 2px; }
  .section-title { font-size: 11.5px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.05em; margin: 14px 0 6px; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; display: flex; justify-content: space-between; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th { background: #f1f5f9; padding: 6px 8px; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.4px; color: #475569; text-align: left; border-bottom: 1px solid #cbd5e1; }
  th.right, td.right { text-align: right; }
  th.center, td.center { text-align: center; }
  td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
  .kpi-summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
  .kpi-box { text-align: center; }
  .kpi-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.05em; }
  .kpi-val { font-size: 14px; font-weight: 800; margin-top: 2px; }
  .bank-box { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 10px 14px; margin-top: 16px; font-size: 10.5px; color: #0369a1; }
  .signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 60px; margin-top: 36px; padding-top: 10px; }
  .sig-col { text-align: center; border-top: 1px solid #0f172a; padding-top: 6px; font-size: 10.5px; font-weight: 700; }
  .footer { text-align: center; margin-top: 22px; font-size: 9px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  @media print { body { padding: 0; } }
</style></head><body>
  <div class="header">
    <div style="display:flex;align-items:center;gap:12px;">
      <img class="logo" src="${baseUrl}/Oficial_JDL_acua.png" alt="JDL" onerror="this.style.display='none'">
      <div>
        <h1>JARDINES DEL LAGO</h1>
        <div class="sub">Departamento de Contabilidad y Control de Cobranza</div>
        <div class="sub" style="font-weight:700;color:#0f172a;margin-top:2px;">ESTADO DE CUENTA DE EVENTO</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-weight:800;font-size:14px;color:#0284c7;">FOLIO: ${escapeHtml(row.folio || row.refId || '-')}</div>
      <div style="font-size:10px;color:#64748b;">Emisión: ${escapeHtml(now)}</div>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-col">
      <div class="meta-item"><span class="meta-label">Institución / Cliente:</span><span class="meta-value">${escapeHtml(row.companyName || row.clientName || 'Cliente Particular')}</span></div>
      <div class="meta-item"><span class="meta-label">Nombre del Evento:</span><span class="meta-value">${escapeHtml(row.name || 'Sin título')}</span></div>
      <div class="meta-item"><span class="meta-label">Salón Asignado:</span><span class="meta-value">${escapeHtml(row.salonesLabel || row.salon || 'Salón Principal')}</span></div>
      <div class="meta-item"><span class="meta-label">Asistentes (PAX):</span><span class="meta-value">${row.pax || 0} personas</span></div>
    </div>
    <div class="meta-col">
      <div class="meta-item"><span class="meta-label">Fecha del Evento:</span><span class="meta-value">${escapeHtml(row.eventDate || '-')}</span></div>
      <div class="meta-item"><span class="meta-label">Horario Programado:</span><span class="meta-value">${escapeHtml(row.startTime || '-')} a ${escapeHtml(row.endTime || '-')}</span></div>
      <div class="meta-item"><span class="meta-label">Ejecutivo Asignado:</span><span class="meta-value">${escapeHtml(row.userName || 'Sin asignar')}</span></div>
      <div class="meta-item"><span class="meta-label">Teléfono / Contacto:</span><span class="meta-value">${escapeHtml(row.managerPhone || '-')}</span></div>
    </div>
  </div>

  <div class="cat-summary-grid">
    ${breakdown.sections.map((sec) => `
      <div class="cat-chip" style="border-left-color:${sec.color};">
        <div class="cat-chip-label">${escapeHtml(sec.title)}</div>
        <div class="cat-chip-val">Q ${sec.subtotalGtq.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      </div>
    `).join('')}
  </div>

  ${breakdown.sections.map((sec) => {
    if (!sec.items.length) return '';
    return `
      <div class="section-title">
        <span>${escapeHtml(sec.title)}</span>
        <span>Subtotal Neto: Q ${sec.subtotalGtq.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      </div>
      <table>
        <thead><tr><th>Descripción del Servicio</th><th class="center" style="width:65px;">Cant.</th><th class="right" style="width:110px;">Precio Unit.</th><th class="right" style="width:120px;">Monto Neto GTQ</th></tr></thead>
        <tbody>
          ${sec.items.map((it) => `
            <tr>
              <td><strong>${escapeHtml(it.name || 'Servicio')}</strong>${it.notes ? `<br><small style="color:#64748b;">${escapeHtml(it.notes)}</small>` : ''}</td>
              <td class="center">${it.qty}</td>
              <td class="right">Q ${Number(it.unitPriceGtq || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="right" style="font-weight:700;">Q ${Number(it.netGtq || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }).join('')}

  <div class="kpi-summary-box">
    <div class="kpi-box">
      <div class="kpi-label">Total Contratado</div>
      <div class="kpi-val" style="color:#0f172a;">Q ${effectiveTotal.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      ${row.isUsd ? `<small style="font-size:9px;color:#64748b;">$${effectiveRawUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD (TC Q${Number(row.exchangeRate || 7.75).toFixed(2)})</small>` : ''}
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Total Abonado</div>
      <div class="kpi-val" style="color:#16a34a;">Q ${effectiveAdvTotal.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <small style="font-size:9px;color:#16a34a;">${effectivePaidPct}% pagado</small>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Saldo Pendiente</div>
      <div class="kpi-val" style="color:${effectivePending > 0 ? '#dc2626' : '#16a34a'};">Q ${effectivePending.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <small style="font-size:9px;color:${effectivePending > 0 ? '#dc2626' : '#16a34a'};">${effectivePending > 0 ? 'Por cancelar' : 'Al día'}</small>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Saldo a Favor</div>
      <div class="kpi-val" style="color:#7c3aed;">Q ${effectiveCredit.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <small style="font-size:9px;color:#7c3aed;">Disponible</small>
    </div>
  </div>

  <div class="section-title">
    <span>Historial Cronológico de Abonos / Anticipos</span>
    <span>${advances.length} abono(s) registrado(s)</span>
  </div>
  <table>
    <thead><tr><th style="width:30px;">#</th><th style="width:85px;">Fecha</th><th style="width:110px;">Forma Pago</th><th style="width:120px;">No. Boleta / Ref</th><th>Concepto</th><th style="width:130px;">Aplicado Por</th><th class="right" style="width:110px;">Monto Abonado</th></tr></thead>
    <tbody>
      ${advances.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:12px;">No se han registrado anticipos para este evento.</td></tr>' : advances.map((a, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(a.date || '-')}</td>
          <td><span style="font-weight:600;">${escapeHtml(a.paymentType || '-')}</span></td>
          <td><strong style="color:#0369a1;">${escapeHtml(a.voucherNumber || 'S/N')}</strong></td>
          <td>${escapeHtml(a.description || '-')}</td>
          <td><span style="font-weight:600;color:#334155;">${escapeHtml(a.createdByName || a.userName || row.userName || 'Sistema')}</span></td>
          <td class="right" style="font-weight:800;color:#16a34a;">Q ${Number(a.amount || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <div class="bank-box">
    <strong>Cuentas Bancarias Autorizadas para Pagos (Jardines del Lago):</strong><br>
    • <strong>Banco Industrial (Monetaria GTQ):</strong> No. <strong>004-002345-1</strong> a nombre de Jardines del Lago, S.A.<br>
    • <strong>BAC Credomatic (Monetaria GTQ):</strong> No. <strong>90-123456-7</strong> a nombre de Jardines del Lago, S.A.
  </div>

  <div class="signatures">
    <div class="sig-col">Administración y Cobros<br><strong>Jardines del Lago S.A.</strong></div>
    <div class="sig-col">Aceptación y Conformidad<br><strong>${escapeHtml(row.companyName || row.clientName || 'Cliente / Empresa')}</strong></div>
  </div>

  <div class="footer">Documento generado el ${escapeHtml(now)} · EMS Reservas Jardines del Lago</div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };<\/script>
</body></html>`;

  openBlobPrintHtml(html);
}

export function printCompanyStatementDoc(account, { companies = [] } = {}) {
  if (!account) return;
  const companyData = companies.find((c) => String(c.id) === String(account.companyId));
  const baseUrl = window.location.origin;
  const now = new Date().toLocaleDateString('es-GT', { year: 'numeric', month: 'long', day: 'numeric' });
  const catTotals = aggregateAccountCategoryTotals(account.rows || []);

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Estado de Cuenta - ${escapeHtml(account.companyName)}</title>
<style>
  @page { margin: 15mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 20px; font-size: 12px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
  .logo { height: 55px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; }
  th { background: #f1f5f9; padding: 8px 10px; text-align: left; font-size: 10px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; }
  td { padding: 7px 10px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
  .right { text-align: right; }
  .summary { display: flex; justify-content: flex-end; gap: 20px; margin-top: 16px; border-top: 2px solid #0f172a; padding-top: 12px; flex-wrap: wrap; }
  .sum-box { text-align: right; }
</style></head><body>
  <div class="header">
    <div>
      <img class="logo" src="${baseUrl}/Oficial_JDL_acua.png" alt="JDL" onerror="this.style.display='none'">
      <h2 style="font-size:16px;margin-top:4px;">JARDINES DEL LAGO</h2>
      <div style="font-size:11px;color:#64748b;">ESTADO DE CUENTA CORPORATIVO</div>
    </div>
    <div style="text-align:right;">
      <h3 style="font-size:14px;color:#0f172a;">${escapeHtml(account.companyName)}</h3>
      <div style="font-size:10px;color:#64748b;">${companyData?.nit ? `NIT: ${escapeHtml(companyData.nit)}` : ''}</div>
      <div style="font-size:10px;color:#64748b;">Emisión: ${escapeHtml(now)}</div>
    </div>
  </div>
  <table>
    <thead><tr><th>Fecha</th><th>Ref / Folio</th><th>Nombre Evento</th><th>Salón</th><th>Vendedor</th><th class="right">Total</th><th class="right">Cobrado</th><th class="right">Saldo</th></tr></thead>
    <tbody>
      ${(account.rows || []).map((r) => `
        <tr>
          <td>${escapeHtml(r.eventDate)}</td>
          <td><strong>${escapeHtml(r.folio || r.refId)}</strong></td>
          <td>${escapeHtml(r.name)}</td>
          <td>${escapeHtml(r.salon)}</td>
          <td>${escapeHtml(r.userName)}</td>
          <td class="right">Q ${Number(r.total).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</td>
          <td class="right" style="color:#16a34a">Q ${Number(r.advancesTotal).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</td>
          <td class="right" style="font-weight:800;color:${r.balancePending > 0 ? '#dc2626' : '#16a34a'}">Q ${Number(r.balancePending).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
  <div class="summary">
    <div class="sum-box"><div style="font-size:10px;color:#64748b;">ALIMENTOS & BEBIDAS</div><div style="font-size:12px;font-weight:800;color:#2563eb;">Q ${catTotals.alimentosBebidas.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#64748b;">HOSPEDAJE JDL</div><div style="font-size:12px;font-weight:800;color:#7c3aed;">Q ${catTotals.hospedajeJdl.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#64748b;">HOSP. TERCEROS</div><div style="font-size:12px;font-weight:800;color:#d97706;">Q ${catTotals.hospedajeTerceros.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#64748b;">MISCELÁNEOS</div><div style="font-size:12px;font-weight:800;color:#059669;">Q ${catTotals.miscelaneos.toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#64748b;">TOTAL CONTRATADO</div><div style="font-size:14px;font-weight:800;">Q ${Number(account.netAmount).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#16a34a;">TOTAL COBRADO</div><div style="font-size:14px;font-weight:800;color:#16a34a;">Q ${Number(account.collectedAmount).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
    <div class="sum-box"><div style="font-size:10px;color:#dc2626;">SALDO PENDIENTE</div><div style="font-size:14px;font-weight:800;color:#dc2626;">Q ${Number(account.pendingAmount).toLocaleString('es-GT', { minimumFractionDigits: 2 })}</div></div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };<\/script>
</body></html>`;

  openBlobPrintHtml(html);
}
