import { formatMoney } from '../../../utils/numberToWords';
import { formatDisplayDate } from './ingresosCategoriasUtils';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function exportIngresosCategoriasExcel({
  fromDate,
  toDate,
  categoryLabel,
  sellerLabel,
  statusLabel,
  categoryData,
  monthlyData,
  filteredItems,
  filteredTotalGtq,
  grandTotal,
}) {
  const now = new Date();
  const nowStr = now.toISOString().slice(0, 10);
  const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const ExcelJSModule = await import('exceljs/dist/exceljs.min.js');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CRM Jardines del Lago';
  workbook.created = now;

  // ── HOJA 1: RESUMEN POR CATEGORÍA ──
  const wsSummary = workbook.addWorksheet('Resumen por Categoría', {
    views: [{ showGridLines: true }],
  });

  wsSummary.mergeCells('A1:F1');
  const title1 = wsSummary.getCell('A1');
  title1.value = 'JARDINES DEL LAGO — INGRESOS POR CATEGORÍA DE SERVICIO';
  title1.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  title1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  title1.alignment = { vertical: 'middle', horizontal: 'center' };
  wsSummary.getRow(1).height = 30;

  wsSummary.mergeCells('A2:F2');
  const meta1 = wsSummary.getCell('A2');
  meta1.value = `Generado: ${fechaGen}  •  Período: ${formatDisplayDate(fromDate)} al ${formatDisplayDate(toDate)}  •  Estado: ${statusLabel}  •  Vendedor: ${sellerLabel}`;
  meta1.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
  meta1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  meta1.alignment = { vertical: 'middle', horizontal: 'center' };
  wsSummary.getRow(2).height = 20;
  wsSummary.getRow(3).height = 8;

  const summaryCols = [
    { header: 'Categoría de Servicio', width: 28, align: 'left' },
    { header: 'Eventos', width: 12, align: 'center' },
    { header: 'Servicios', width: 12, align: 'center' },
    { header: 'Participación %', width: 16, align: 'right' },
    { header: 'Monto Neto (GTQ)', width: 22, align: 'right' },
    { header: 'Promedio / Evento (GTQ)', width: 24, align: 'right' },
  ];

  const sumHead = wsSummary.getRow(4);
  sumHead.height = 26;
  summaryCols.forEach((col, i) => {
    const cell = sumHead.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    cell.alignment = { vertical: 'middle', horizontal: col.align };
    wsSummary.getColumn(i + 1).width = col.width;
  });

  (categoryData || []).forEach((cat, idx) => {
    const r = wsSummary.getRow(5 + idx);
    r.height = 22;
    const avg = cat.eventCount > 0 ? cat.totalAmount / cat.eventCount : 0;
    r.getCell(1).value = cat.label;
    r.getCell(2).value = cat.eventCount;
    r.getCell(3).value = cat.itemCount;
    r.getCell(4).value = (cat.pct || 0) / 100;
    r.getCell(5).value = cat.totalAmount;
    r.getCell(6).value = avg;

    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
    r.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };

    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '"Q"#,##0.00';
    r.getCell(6).numFmt = '"Q"#,##0.00';

    if (idx % 2 === 1) {
      for (let c = 1; c <= 6; c++) {
        r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    }
  });

  const totalRowIdx = 5 + (categoryData || []).length;
  const totalRow = wsSummary.getRow(totalRowIdx);
  totalRow.height = 24;
  totalRow.getCell(1).value = 'TOTAL GENERAL';
  totalRow.getCell(4).value = 1;
  totalRow.getCell(5).value = grandTotal;
  totalRow.getCell(4).numFmt = '0.0%';
  totalRow.getCell(5).numFmt = '"Q"#,##0.00';
  for (let c = 1; c <= 6; c++) {
    const cell = totalRow.getCell(c);
    cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  }

  // Matriz mensual debajo si hay > 0 meses
  if (Array.isArray(monthlyData) && monthlyData.length > 0) {
    const mStart = totalRowIdx + 2;
    wsSummary.mergeCells(`A${mStart}:F${mStart}`);
    const mTitle = wsSummary.getCell(`A${mStart}`);
    mTitle.value = 'DESGLOSE MENSUAL × CATEGORÍA (GTQ)';
    mTitle.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    mTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    wsSummary.getRow(mStart).height = 24;

    const mHead = wsSummary.getRow(mStart + 1);
    mHead.height = 24;
    const mHeaders = ['Mes', 'Total (GTQ)', 'Alimentos & Bebidas', 'Hospedaje JDL', 'Hospedaje Terceros', 'Misceláneos'];
    mHeaders.forEach((h, i) => {
      const cell = mHead.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
      cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'right' };
    });

    monthlyData.forEach((m, idx) => {
      const row = wsSummary.getRow(mStart + 2 + idx);
      row.height = 20;
      row.getCell(1).value = `${m.monthName} ${m.year}`;
      row.getCell(2).value = m.total;
      const byKey = new Map(m.categories.map((c) => [c.key, c.amount]));
      row.getCell(3).value = byKey.get('alimentosBebidas') || 0;
      row.getCell(4).value = byKey.get('hospedajeJdl') || 0;
      row.getCell(5).value = byKey.get('hospedajeTerceros') || 0;
      row.getCell(6).value = byKey.get('miscelaneos') || 0;
      for (let c = 2; c <= 6; c++) {
        row.getCell(c).numFmt = '"Q"#,##0.00';
        row.getCell(c).alignment = { vertical: 'middle', horizontal: 'right' };
      }
    });
  }

  // ── HOJA 2: DETALLE DE SERVICIOS FILTRADOS ──
  const wsDetail = workbook.addWorksheet('Detalle de Servicios', {
    views: [{ showGridLines: true }],
  });

  wsDetail.mergeCells('A1:J1');
  const title2 = wsDetail.getCell('A1');
  title2.value = `JARDINES DEL LAGO — DETALLE DE SERVICIOS (${String(categoryLabel || 'TODAS').toUpperCase()})`;
  title2.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  title2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  title2.alignment = { vertical: 'middle', horizontal: 'center' };
  wsDetail.getRow(1).height = 30;

  wsDetail.mergeCells('A2:J2');
  const meta2 = wsDetail.getCell('A2');
  meta2.value = `Período: ${formatDisplayDate(fromDate)} al ${formatDisplayDate(toDate)}  •  Categoría: ${categoryLabel}  •  Servicios: ${filteredItems.length}  •  Total filtrado: ${formatMoney(filteredTotalGtq)}`;
  meta2.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
  meta2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  meta2.alignment = { vertical: 'middle', horizontal: 'center' };
  wsDetail.getRow(2).height = 20;
  wsDetail.getRow(3).height = 8;

  const detailCols = [
    { header: 'Fecha', width: 13, align: 'center' },
    { header: 'Evento', width: 30, align: 'left' },
    { header: 'Salón', width: 20, align: 'left' },
    { header: 'Categoría', width: 22, align: 'left' },
    { header: 'Servicio', width: 34, align: 'left' },
    { header: 'Cat. Catálogo', width: 22, align: 'left' },
    { header: 'Cant.', width: 9, align: 'center' },
    { header: 'Precio Unit. (GTQ)', width: 18, align: 'right' },
    { header: 'Monto Neto (GTQ)', width: 20, align: 'right' },
    { header: 'Vendedor', width: 22, align: 'left' },
  ];

  const detHead = wsDetail.getRow(4);
  detHead.height = 26;
  detailCols.forEach((col, i) => {
    const cell = detHead.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    cell.alignment = { vertical: 'middle', horizontal: col.align };
    wsDetail.getColumn(i + 1).width = col.width;
  });

  (filteredItems || []).forEach((it, idx) => {
    const row = wsDetail.getRow(5 + idx);
    row.height = 21;
    row.getCell(1).value = formatDisplayDate(it.serviceDate);
    row.getCell(2).value = it.eventName;
    row.getCell(3).value = it.salon;
    row.getCell(4).value = it.categoryLabel;
    row.getCell(5).value = it.serviceName;
    row.getCell(6).value = it.subcategory ? `${it.originalCategory} · ${it.subcategory}` : it.originalCategory;
    row.getCell(7).value = it.qty;
    row.getCell(8).value = it.unitPriceGtq;
    row.getCell(9).value = it.netGtq;
    row.getCell(10).value = it.sellerName;

    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(8).numFmt = '"Q"#,##0.00';
    row.getCell(9).numFmt = '"Q"#,##0.00';
    row.getCell(9).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };

    if (idx % 2 === 1) {
      for (let c = 1; c <= 10; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    }
  });

  const detTotalRow = wsDetail.getRow(5 + (filteredItems || []).length);
  detTotalRow.height = 24;
  detTotalRow.getCell(1).value = 'TOTAL FILTRADO';
  detTotalRow.getCell(9).value = filteredTotalGtq;
  detTotalRow.getCell(9).numFmt = '"Q"#,##0.00';
  detTotalRow.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' };
  for (let c = 1; c <= 10; c++) {
    const cell = detTotalRow.getCell(c);
    cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Ingresos_Por_Categoria_${nowStr}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function printIngresosCategoriasReport({
  fromDate,
  toDate,
  categoryLabel,
  sellerLabel,
  statusLabel,
  categoryData,
  filteredItems,
  filteredTotalGtq,
  grandTotal,
}) {
  const now = new Date();
  const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const summaryRowsHtml = (categoryData || [])
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.label)}</strong></td>
        <td style="text-align:center;">${c.eventCount}</td>
        <td style="text-align:center;">${c.itemCount}</td>
        <td style="text-align:right;">${c.pct.toFixed(1)}%</td>
        <td style="text-align:right;font-weight:700;">${escapeHtml(formatMoney(c.totalAmount))}</td>
      </tr>`
    )
    .join('');

  const detailRowsHtml = (filteredItems || [])
    .map(
      (it) => `
      <tr>
        <td style="white-space:nowrap;">${escapeHtml(formatDisplayDate(it.serviceDate))}</td>
        <td><strong>${escapeHtml(it.eventName)}</strong><div style="font-size:10px;color:#64748b;">${escapeHtml(it.salon)}</div></td>
        <td>${escapeHtml(it.serviceName)}<div style="font-size:10px;color:#64748b;">${escapeHtml(it.originalCategory)}</div></td>
        <td style="text-align:center;">${it.qty}</td>
        <td style="text-align:right;">${escapeHtml(formatMoney(it.unitPriceGtq))}</td>
        <td style="text-align:right;font-weight:700;">${escapeHtml(formatMoney(it.netGtq))}</td>
        <td>${escapeHtml(it.sellerName)}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Ingresos por Categoría — Jardines del Lago</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Inter, Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
    .eyebrow { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; font-weight: 700; }
    h1 { margin: 2px 0 0; font-size: 18px; font-weight: 800; }
    .meta { font-size: 10px; color: #475569; margin-bottom: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; margin: 16px 0 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th { background: #1e293b; color: #ffffff; text-align: left; padding: 6px 8px; font-size: 10px; }
    td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    tfoot td { background: #e2e8f0 !important; font-weight: 800; border-top: 2px solid #94a3b8; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="eyebrow">EMS Reservas · Hotel Jardines del Lago</div>
      <h1>Ingresos por Categoría de Servicio</h1>
    </div>
    <div style="text-align:right;font-size:10px;color:#475569;">
      <div>Generado: ${escapeHtml(fechaGen)}</div>
      <div><strong>Total período: ${escapeHtml(formatMoney(grandTotal))}</strong></div>
    </div>
  </div>
  <div class="meta">
    <strong>Período:</strong> ${escapeHtml(formatDisplayDate(fromDate))} al ${escapeHtml(formatDisplayDate(toDate))} &nbsp;|&nbsp;
    <strong>Categoría detalle:</strong> ${escapeHtml(categoryLabel)} &nbsp;|&nbsp;
    <strong>Estado:</strong> ${escapeHtml(statusLabel)} &nbsp;|&nbsp;
    <strong>Vendedor:</strong> ${escapeHtml(sellerLabel)}
  </div>
  <h2>Resumen por Categoría</h2>
  <table>
    <thead>
      <tr>
        <th>Categoría</th>
        <th style="text-align:center;">Eventos</th>
        <th style="text-align:center;">Servicios</th>
        <th style="text-align:right;">%</th>
        <th style="text-align:right;">Monto Neto (GTQ)</th>
      </tr>
    </thead>
    <tbody>${summaryRowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="4">TOTAL GENERAL DEL PERÍODO</td>
        <td style="text-align:right;">${escapeHtml(formatMoney(grandTotal))}</td>
      </tr>
    </tfoot>
  </table>
  <h2>Detalle de Servicios (${escapeHtml(categoryLabel)} · ${filteredItems.length} registros)</h2>
  <table>
    <thead>
      <tr>
        <th>Fecha</th>
        <th>Evento / Salón</th>
        <th>Servicio</th>
        <th style="text-align:center;">Cant.</th>
        <th style="text-align:right;">Precio Unit.</th>
        <th style="text-align:right;">Monto Neto GTQ</th>
        <th>Vendedor</th>
      </tr>
    </thead>
    <tbody>${detailRowsHtml || '<tr><td colspan="7" style="text-align:center;color:#64748b;">Sin servicios en este filtro</td></tr>'}</tbody>
    <tfoot>
      <tr>
        <td colspan="5">TOTAL FILTRADO</td>
        <td style="text-align:right;">${escapeHtml(formatMoney(filteredTotalGtq))}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
  if (!win) {
    URL.revokeObjectURL(blobUrl);
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  return true;
}
