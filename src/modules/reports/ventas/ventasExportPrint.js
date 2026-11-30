import { STATUS_COLORS, escapeHtml, formatDateShort, formatMoney, getAvatarColor, getInitials } from './ventasUtils';

export async function exportVentasExcel({ dateFrom, dateTo, reportData, salonFilter, search, statusFilter, userFilter, users }) {
    const now = new Date();
    const nowStr = now.toISOString().slice(0, 10);
    const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    try {
      const ExcelJSModule = await import('exceljs/dist/exceljs.min.js');
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'CRM Jardines del Lago';
      workbook.created = now;

      const worksheet = workbook.addWorksheet('Reporte de Ventas', {
        views: [{ showGridLines: true }]
      });

      // ── 1. Banner Superior Institucional ──
      worksheet.mergeCells('A1:L1');
      const titleCell = worksheet.getCell('A1');
      titleCell.value = 'JARDINES DEL LAGO — REPORTE DE VENTAS Y COTIZACIONES';
      titleCell.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E293B' } // Slate 800
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(1).height = 32;

      // ── 2. Metadatos del Reporte ──
      worksheet.mergeCells('A2:L2');
      const subCell = worksheet.getCell('A2');

      const filterSegments = [];
      if (search) filterSegments.push(`Búsqueda: "${search}"`);
      if (dateFrom || dateTo) filterSegments.push(`Fechas: ${dateFrom || 'Inicio'} a ${dateTo || 'Fin'}`);
      if (userFilter.size > 0) {
        const uNames = users?.filter(u => userFilter.has(String(u.id))).map(u => u.fullName || u.name).filter(Boolean);
        if (uNames?.length) filterSegments.push(`Vendedores: ${uNames.join(', ')}`);
      }
      if (statusFilter.size > 0) filterSegments.push(`Estados: ${[...statusFilter].join(', ')}`);
      if (salonFilter.size > 0) filterSegments.push(`Salones: ${[...salonFilter].join(', ')}`);

      const filtrosStr = filterSegments.length > 0 ? filterSegments.join('  |  ') : 'Todos los registros (sin filtros)';

      subCell.value = `Generado el: ${fechaGen}   •   Total de registros: ${reportData.length}   •   ${filtrosStr}`;
      subCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
      subCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' } // Slate 100
      };
      subCell.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(2).height = 20;

      // Fila 3 en blanco
      worksheet.getRow(3).height = 8;

      // ── 3. Encabezados de Columnas ──
      const columnsDef = [
        { header: '#', width: 6, align: 'center' },
        { header: 'Estado', width: 20, align: 'center' },
        { header: 'Cotización', width: 16, align: 'center' },
        { header: 'No. Folio / NOG', width: 18, align: 'center' },
        { header: 'Institución / Cliente', width: 38, align: 'left' },
        { header: 'Vendedor Asignado', width: 24, align: 'left' },
        { header: 'Fecha Inicio', width: 14, align: 'center' },
        { header: 'Fecha Fin', width: 14, align: 'center' },
        { header: 'Evento', width: 28, align: 'left' },
        { header: 'Salón Principal', width: 22, align: 'left' },
        { header: 'PAX', width: 10, align: 'center' },
        { header: 'Monto Total (GTQ)', width: 22, align: 'right' }
      ];

      const headerRow = worksheet.getRow(4);
      headerRow.height = 28;

      columnsDef.forEach((col, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.value = col.header;
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF2563EB' } // Azul corporativo JDL
        };
        cell.alignment = { vertical: 'middle', horizontal: col.align };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF1D4ED8' } },
          bottom: { style: 'medium', color: { argb: 'FF1D4ED8' } },
          left: { style: 'thin', color: { argb: 'FF93C5FD' } },
          right: { style: 'thin', color: { argb: 'FF93C5FD' } }
        };
        worksheet.getColumn(idx + 1).width = col.width;
      });

      // ── 4. Filas de Datos con Bordes y Colores ──
      const thinCellBorder = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };

      const hexToArgb = (hex) => {
        if (!hex) return 'FFFFFFFF';
        return 'FF' + hex.replace('#', '').toUpperCase();
      };

      reportData.forEach((r, rowIdx) => {
        const row = worksheet.addRow([
          rowIdx + 1,
          r.status || '',
          r.refId || '',
          r.folio || '0',
          r.institucion || r.name || '',
          r.userName || 'Sin asignar',
          formatDateShort(r.eventDate),
          formatDateShort(r.endDate || r.eventDate),
          r.eventType || r.name || '',
          r.salon || '',
          Number(r.pax || 0),
          Number(r.total || 0)
        ]);

        row.height = 22;
        const isEven = rowIdx % 2 === 0;
        const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.border = thinCellBorder;
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: bgArgb }
          };
          cell.font = { name: 'Segoe UI', size: 9.5, color: { argb: 'FF0F172A' } };

          const colDef = columnsDef[colNumber - 1];
          cell.alignment = { vertical: 'middle', horizontal: colDef?.align || 'left' };

          if (colNumber === 1) { // #
            cell.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: 'FF64748B' } };
          } else if (colNumber === 2) { // Estado con color temático
            const stMeta = STATUS_COLORS[r.status];
            if (stMeta) {
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: hexToArgb(stMeta.bg) }
              };
              cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: hexToArgb(stMeta.color) } };
              cell.border = {
                top: { style: 'thin', color: { argb: hexToArgb(stMeta.border || '#cbd5e1') } },
                bottom: { style: 'thin', color: { argb: hexToArgb(stMeta.border || '#cbd5e1') } },
                left: { style: 'thin', color: { argb: hexToArgb(stMeta.border || '#cbd5e1') } },
                right: { style: 'thin', color: { argb: hexToArgb(stMeta.border || '#cbd5e1') } }
              };
            } else {
              cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FF334155' } };
            }
          } else if (colNumber === 3) { // Cotización
            cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FF2563EB' } };
          } else if (colNumber === 4) { // Folio
            cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FF475569' } };
          } else if (colNumber === 11) { // PAX
            cell.numFmt = '#,##0';
            cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
          } else if (colNumber === 12) { // Monto Total
            cell.numFmt = '"Q"#,##0.00';
            cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FF059669' } };
          }
        });
      });

      // ── 5. Fila de Total General ──
      const totalRowIndex = 4 + reportData.length + 1;
      const totalRow = worksheet.getRow(totalRowIndex);
      totalRow.height = 26;

      worksheet.mergeCells(`A${totalRowIndex}:J${totalRowIndex}`);
      const totalLabelCell = worksheet.getCell(`A${totalRowIndex}`);
      totalLabelCell.value = 'TOTAL GENERAL:';
      totalLabelCell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      totalLabelCell.alignment = { vertical: 'middle', horizontal: 'right' };
      totalLabelCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' }
      };

      for (let c = 1; c <= 10; c++) {
        worksheet.getCell(totalRowIndex, c).border = {
          top: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'double', color: { argb: 'FF0F172A' } }
        };
      }

      // Total PAX
      const totalPaxCell = worksheet.getCell(`K${totalRowIndex}`);
      totalPaxCell.value = reportData.length > 0 ? { formula: `SUM(K5:K${totalRowIndex - 1})` } : 0;
      totalPaxCell.numFmt = '#,##0';
      totalPaxCell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      totalPaxCell.alignment = { vertical: 'middle', horizontal: 'center' };
      totalPaxCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEFF6FF' }
      };
      totalPaxCell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'double', color: { argb: 'FF1D4ED8' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };

      // Total Monto
      const totalValCell = worksheet.getCell(`L${totalRowIndex}`);
      totalValCell.value = reportData.length > 0 ? { formula: `SUM(L5:L${totalRowIndex - 1})` } : 0;
      totalValCell.numFmt = '"Q"#,##0.00';
      totalValCell.font = { name: 'Segoe UI', size: 10.5, bold: true, color: { argb: 'FF059669' } };
      totalValCell.alignment = { vertical: 'middle', horizontal: 'right' };
      totalValCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEFF6FF' }
      };
      totalValCell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'double', color: { argb: 'FF059669' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };

      // ── 6. Autofiltros en Encabezados ──
      worksheet.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4, column: 12 }
      };

      // ── 7. Descarga en navegador ──
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = downloadUrl;
      downloadAnchor.download = `Reporte_Ventas_${nowStr}.xlsx`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      document.body.removeChild(downloadAnchor);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.warn('Error al exportar con formato completo, usando respaldo simplificado ExcelJS:', err);
      try {
        const { exportSheetsToExcel } = await import('../../../utils/excelUtils');
        const wsData = reportData.map((r, i) => ({
          '#': i + 1,
          'Estado': r.status,
          'Cotización': r.refId,
          'No. Folio / NOG': r.folio || '0',
          'Institución / Cliente': r.institucion || r.name,
          'Vendedor Asignado': r.userName,
          'Fecha Inicio': formatDateShort(r.eventDate),
          'Fecha Fin': formatDateShort(r.endDate || r.eventDate),
          'Evento': r.eventType || r.name,
          'Salón Principal': r.salon,
          'PAX': r.pax,
          'Monto Total (GTQ)': r.total,
        }));
        await exportSheetsToExcel(
          [{ name: 'Reporte de Ventas', rows: wsData }],
          `Reporte_Ventas_${nowStr}.xlsx`
        );
      } catch (fallbackErr) {
        console.error('Error generando archivo Excel fallback:', fallbackErr);
        alert('Error generando el archivo Excel.');
      }
    }
  }

export function printVentasReport({ avgTicket, confirmedPipelineCount, conversionPct, dateFrom, dateTo, pipelineCount, reportData, salonFilter, search, statusFilter, summary, topSellerData, userFilter, users }) {
    const now = new Date();
    const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';

    // Filtros activos formateados
    const filterSegments = [];
    if (search) filterSegments.push(`<strong>Búsqueda:</strong> "${escapeHtml(search)}"`);
    if (dateFrom || dateTo) filterSegments.push(`<strong>Fechas:</strong> ${dateFrom || 'Inicio'} a ${dateTo || 'Fin'}`);
    if (userFilter.size > 0) {
      const uNames = users?.filter(u => userFilter.has(String(u.id))).map(u => u.fullName || u.name).filter(Boolean);
      if (uNames?.length) filterSegments.push(`<strong>Vendedores:</strong> ${escapeHtml(uNames.join(', '))}`);
    }
    if (statusFilter.size > 0) filterSegments.push(`<strong>Estados:</strong> ${escapeHtml([...statusFilter].join(', '))}`);
    if (salonFilter.size > 0) filterSegments.push(`<strong>Salones:</strong> ${escapeHtml([...salonFilter].join(', '))}`);

    const filtrosHtml = filterSegments.length > 0 
      ? filterSegments.map(f => `<span class="filter-chip">${f}</span>`).join(' ')
      : '<span class="filter-chip">Todos los registros (sin filtros)</span>';

    // Generar filas de tabla con las 12 columnas exactas del reporte de Excel
    const rowsHtml = reportData.map((r, idx) => {
      const statusColor = STATUS_COLORS[r.status] || { color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' };
      const fechaI = formatDateShort(r.eventDate) || '—';
      const fechaF = formatDateShort(r.endDate || r.eventDate) || '—';
      const paxVal = Number(r.pax || 0);
      const totalVal = Number(r.total || 0);
      const folioStr = r.folio ? (String(r.folio).startsWith('NOG') ? r.folio : `NOG: ${r.folio}`) : '0';
      const clienteStr = r.institucion || r.clientName || r.name || 'Sin cliente';
      const eventoStr = r.eventType || r.name || 'Servicio de Banquetes y Eventos';
      const salonStr = r.salon || '(sin salón)';

      return `
        <tr>
          <td class="text-center text-muted font-mono">${idx + 1}</td>
          <td class="text-center">
            <span class="status-badge" style="color:${statusColor.color}; background:${statusColor.bg}; border: 1px solid ${statusColor.border};">
              ● ${escapeHtml(r.status || 'Confirmado')}
            </span>
          </td>
          <td class="text-center font-mono font-bold" style="color:#2563eb;">${escapeHtml(r.refId || '—')}</td>
          <td class="text-center font-mono font-bold" style="color:#334155;">${escapeHtml(folioStr)}</td>
          <td>
            <div class="client-name">${escapeHtml(clienteStr)}</div>
          </td>
          <td>
            <div class="seller-cell">
              <span class="seller-avatar" style="background:${getAvatarColor(r.userName)};">${getInitials(r.userName)}</span>
              <span>${escapeHtml(r.userName || 'Sin asignar')}</span>
            </div>
          </td>
          <td class="text-center text-nowrap font-mono">${escapeHtml(fechaI)}</td>
          <td class="text-center text-nowrap font-mono">${escapeHtml(fechaF)}</td>
          <td>
            <div class="event-desc" style="font-weight:600;color:#334155;">${escapeHtml(eventoStr)}</div>
          </td>
          <td>${escapeHtml(salonStr)}</td>
          <td class="text-center font-mono font-bold">${paxVal.toLocaleString('es-GT')}</td>
          <td class="text-right font-mono font-bold" style="color:#0f172a;">${formatMoney(totalVal)}</td>
        </tr>
      `;
    }).join('');

    const totalGeneralPAX = reportData.reduce((acc, r) => acc + (Number(r.pax) || 0), 0);
    const totalGeneralMonto = reportData.reduce((acc, r) => acc + (Number(r.total) || 0), 0);

    const printHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Reporte de Ventas - Jardines del Lago</title>
  <style>
    @page {
      size: landscape;
      margin: 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 12px;
      font-size: 11px;
      line-height: 1.35;
    }
    .report-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0d7a64;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .brand-section {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-logo {
      height: 48px;
      max-width: 140px;
      object-fit: contain;
    }
    .brand-title {
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
      margin: 0;
      line-height: 1.2;
    }
    .brand-badge {
      display: inline-block;
      background: #eff6ff;
      color: #2563eb;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid #bfdbfe;
      margin-left: 6px;
      vertical-align: middle;
    }
    .brand-subtitle {
      font-size: 10.5px;
      color: #64748b;
      margin-top: 3px;
    }
    .meta-section {
      text-align: right;
      font-size: 10.5px;
      color: #475569;
    }
    .meta-item {
      margin-bottom: 2px;
    }
    .meta-item strong {
      color: #0f172a;
    }

    .filters-bar {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 6px 10px;
      margin-bottom: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 10px;
    }
    .filters-title {
      font-weight: 800;
      color: #475569;
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.04em;
      margin-right: 4px;
    }
    .filter-chip {
      display: inline-flex;
      align-items: center;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      padding: 2px 7px;
      border-radius: 6px;
      color: #334155;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }
    .kpi-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 10px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.02);
    }
    .kpi-title {
      font-size: 9px;
      font-weight: 800;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 3px;
    }
    .kpi-val {
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      line-height: 1.2;
    }
    .kpi-sub {
      font-size: 9px;
      color: #94a3b8;
      margin-top: 2px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 10px;
    }
    thead {
      display: table-header-group;
    }
    tr {
      page-break-inside: avoid;
    }
    th {
      background: #1e293b;
      color: #ffffff;
      padding: 7px 8px;
      text-align: left;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      border-top: 1px solid #0f172a;
      border-bottom: 1px solid #0f172a;
      border-right: 1px solid #334155;
    }
    th:last-child {
      border-right: none;
    }
    td {
      padding: 5px 8px;
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #f1f5f9;
      vertical-align: middle;
    }
    td:last-child {
      border-right: none;
    }
    tbody tr:nth-child(even) {
      background-color: #f8fafc;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-muted { color: #64748b; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .font-bold { font-weight: 700; }
    .text-nowrap { white-space: nowrap; }

    .status-badge {
      display: inline-block;
      padding: 1.5px 6px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
      white-space: nowrap;
    }
    .client-name {
      font-weight: 700;
      color: #0f172a;
    }
    .client-sub {
      font-size: 8.5px;
      color: #64748b;
    }
    .seller-cell {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .seller-avatar {
      width: 17px;
      height: 17px;
      border-radius: 50%;
      color: #ffffff;
      font-size: 8px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .total-row td {
      background: #f1f5f9;
      font-weight: 800;
      border-top: 2px solid #0f172a;
      border-bottom: 2px double #0f172a;
      padding: 8px 8px;
      font-size: 11px;
    }

    .report-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #cbd5e1;
      padding-top: 8px;
      font-size: 9px;
      color: #64748b;
    }
    .preview-bar {
      background: #f8fafc;
      border-bottom: 1px solid #cbd5e1;
      padding: 8px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: -12px -12px 14px -12px;
    }
    @media print {
      .no-print {
        display: none !important;
      }
      body {
        padding: 0;
      }
    }
  </style>
</head>
<body>
  <div class="no-print preview-bar">
    <span style="font-weight:700;color:#0f172a;font-size:12px;">Vista previa de impresión · Reporte de Ventas JDL</span>
    <div style="display:flex;gap:8px;">
      <button onclick="window.print()" style="padding:6px 16px;background:#dc2626;color:#ffffff;border:none;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">🖨️ Imprimir / Guardar como PDF</button>
      <button onclick="window.close()" style="padding:6px 14px;background:#e2e8f0;color:#334155;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;">✕ Cerrar</button>
    </div>
  </div>

  <div class="report-header">
    <div class="brand-section">
      <img class="brand-logo" src="${baseUrl}/Oficial_JDL_acua.png" alt="Jardines del Lago" onerror="this.style.display='none'">
      <div>
        <h1 class="brand-title">
          JARDINES DEL LAGO
          <span class="brand-badge">Reporte de Ventas</span>
        </h1>
        <div class="brand-subtitle">
          Pipeline Comercial Unificado, Cotizaciones y Control de Facturación Proyectada
        </div>
      </div>
    </div>
    <div class="meta-section">
      <div class="meta-item"><strong>Emisión:</strong> ${fechaGen}</div>
      <div class="meta-item"><strong>Registros:</strong> ${reportData.length} cotizaciones activas</div>
      <div class="meta-item"><strong>Sistema:</strong> EMS Reservas · CRM Corporativo</div>
    </div>
  </div>

  <div class="filters-bar">
    <span class="filters-title">Filtros Activos:</span>
    ${filtrosHtml}
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-title">Eventos Cartera</div>
      <div class="kpi-val">${summary.totalEvents}</div>
      <div class="kpi-sub">Total en selección</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Total Ventas (GTQ)</div>
      <div class="kpi-val" style="color:#059669;">${formatMoney(summary.totalVentas)}</div>
      <div class="kpi-sub">Valor cotizado</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">PAX Totales</div>
      <div class="kpi-val" style="color:#2563eb;">${summary.totalPax.toLocaleString('es-GT')}</div>
      <div class="kpi-sub">Aforo acumulado</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Ticket Prom. PAX</div>
      <div class="kpi-val">${formatMoney(avgTicket)}</div>
      <div class="kpi-sub">Gasto promedio / pers.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Conversión</div>
      <div class="kpi-val" style="color:#7c3aed;">${conversionPct}%</div>
      <div class="kpi-sub">${confirmedPipelineCount} conf. de ${pipelineCount}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-title">Vendedor Top</div>
      <div class="kpi-val" style="font-size:12px;font-family:inherit;">${escapeHtml(topSellerData.name)}</div>
      <div class="kpi-sub" style="color:#059669;font-weight:700;">${formatMoney(topSellerData.amount)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="text-center" style="width:25px;">#</th>
        <th class="text-center" style="width:95px;">ESTADO</th>
        <th class="text-center" style="width:80px;">COTIZACIÓN</th>
        <th class="text-center" style="width:80px;">NO. FOLIO / NOG</th>
        <th style="min-width:150px;">INSTITUCIÓN / CLIENTE</th>
        <th style="min-width:120px;">VENDEDOR ASIGNADO</th>
        <th class="text-center" style="width:75px;">FECHA INICIO</th>
        <th class="text-center" style="width:75px;">FECHA FIN</th>
        <th style="min-width:130px;">EVENTO</th>
        <th style="min-width:100px;">SALÓN PRINCIPAL</th>
        <th class="text-center" style="width:45px;">PAX</th>
        <th class="text-right" style="width:105px;">MONTO TOTAL (GTQ)</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="12" class="text-center text-muted" style="padding:20px;">No se encontraron registros con los filtros seleccionados</td></tr>'}
    </tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="10" class="text-center font-bold">TOTAL GENERAL (${reportData.length} EVENTOS / COTIZACIONES EN SELECCIÓN)</td>
        <td class="text-center font-mono font-bold">${totalGeneralPAX.toLocaleString('es-GT')}</td>
        <td class="text-right font-mono font-bold" style="color:#059669;">${formatMoney(totalGeneralMonto)}</td>
      </tr>
    </tfoot>
  </table>

  <div class="report-footer">
    <div>Jardines del Lago — Panajachel, Sololá · PBX: (502) 7762-6171 · info@jardinesdellago.com</div>
    <div>Documento confidencial emitido por EMS Reservas CRM JDL</div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 300);
    };
  <\/script>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=1150,height=800');
    if (printWindow) {
      printWindow.document.open();
      printWindow.document.write(printHtml);
      printWindow.document.close();
    } else {
      const printFrame = document.createElement('iframe');
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = '0';
      document.body.appendChild(printFrame);
      printFrame.contentDocument.open();
      printFrame.contentDocument.write(printHtml);
      printFrame.contentDocument.close();
      setTimeout(() => {
        try {
          printFrame.contentWindow.focus();
          printFrame.contentWindow.print();
        } catch (e) {
          console.error('Error al imprimir por iframe:', e);
        }
        setTimeout(() => {
          if (document.body.contains(printFrame)) {
            document.body.removeChild(printFrame);
          }
        }, 3000);
      }, 400);
    }
  }
