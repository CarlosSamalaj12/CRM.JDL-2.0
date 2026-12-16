import { exportSheetsToExcel } from '../../../utils/excelUtils';
import { isUsdCurrency } from './searchUtils';

export async function exportSearchExcel({ dateFrom, dateTo, query, salonFilter, sortedEvents, statusFilter, userFilter, users, yearFilter }) {
    const now = new Date();
    const nowStr = now.toISOString().slice(0, 10);
    const fechaGen = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    try {
      const ExcelJSModule = await import('exceljs/dist/exceljs.min.js');
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'CRM Jardines del Lago';
      workbook.created = now;

      const worksheet = workbook.addWorksheet('Eventos DataGrid', {
        views: [{ showGridLines: true }]
      });

      // ── 1. Banner Superior Institucional ──
      worksheet.mergeCells('A1:K1');
      const titleCell = worksheet.getCell('A1');
      titleCell.value = 'JARDINES DEL LAGO — EXPLORADOR DE EVENTOS';
      titleCell.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1D4ED8' } // Azul corporativo DataGrid
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(1).height = 34;

      // ── 2. Metadatos del Reporte ──
      worksheet.mergeCells('A2:K2');
      const subCell = worksheet.getCell('A2');

      const filterSegments = [];
      if (query) filterSegments.push(`Keywords: "${query}"`);
      if (yearFilter !== 'all') filterSegments.push(`Año: ${yearFilter}`);
      if (statusFilter.size > 0) filterSegments.push(`Estados: ${[...statusFilter].join(', ')}`);
      if (salonFilter !== 'all') filterSegments.push(`Salón: ${salonFilter}`);
      if (userFilter !== 'all') {
        const uObj = users?.find(u => String(u.id) === String(userFilter));
        filterSegments.push(`Vendedor: ${uObj?.fullName || uObj?.name || userFilter}`);
      }
      if (dateFrom || dateTo) filterSegments.push(`Fechas: ${dateFrom || 'Inicio'} a ${dateTo || 'Fin'}`);

      const filtrosStr = filterSegments.length > 0 ? filterSegments.join('  |  ') : 'Todos los registros (sin filtros)';
      subCell.value = `Generado el: ${fechaGen}   •   Total de registros: ${sortedEvents.length}   •   ${filtrosStr}`;
      subCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF475569' } };
      subCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' }
      };
      subCell.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(2).height = 20;

      // Fila 3 en blanco
      worksheet.getRow(3).height = 8;

      // ── 3. Encabezados de Columnas ──
      const columnsDef = [
        { header: 'No. Doc', width: 16, align: 'center' },
        { header: 'Nombre del Evento', width: 34, align: 'left' },
        { header: 'Cliente / Empresa', width: 28, align: 'left' },
        { header: 'Teléfono', width: 16, align: 'center' },
        { header: 'Vendedor Responsable', width: 24, align: 'left' },
        { header: 'Salón(es)', width: 22, align: 'left' },
        { header: 'Fecha Inicio', width: 14, align: 'center' },
        { header: 'Fecha Fin', width: 14, align: 'center' },
        { header: 'Horario', width: 16, align: 'center' },
        { header: 'Estado', width: 18, align: 'center' },
        { header: 'Total Cotización', width: 22, align: 'right' }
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
          fgColor: { argb: 'FF2563EB' }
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

      // ── 4. Filas de Datos ──
      const thinCellBorder = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };

      sortedEvents.forEach((ev, rowIdx) => {
        const assignedUser = users?.find(u => String(u.id) === String(ev.userId));
        const docCode = ev.quote?.code || ev.id || '-';
        const totalNum = typeof ev.quote?.total === 'number'
          ? ev.quote.total
          : Number(String(ev.quote?.total || '0').replace(/[^0-9.-]+/g, '')) || 0;
        const isUsd = isUsdCurrency(ev.quote?.currency);

        const row = worksheet.addRow([
          docCode,
          ev.name || '',
          ev.clientName || '',
          ev.clientPhone || '',
          assignedUser?.fullName || assignedUser?.name || 'Sin asignar',
          ev._salonList?.join(', ') || ev.salon || 'Según Disponibilidad',
          ev._dateStart || '',
          ev._dateEnd || '',
          `${ev.startTime || ''} - ${ev.endTime || ''}`,
          ev.status || '',
          totalNum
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

          if (colNumber === 1) {
            cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: 'FF2563EB' } };
          } else if (colNumber === 11) {
            cell.numFmt = isUsd ? '"$"#,##0.00' : '"Q"#,##0.00';
            cell.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: isUsd ? 'FF0369A1' : 'FF059669' } };
          }
        });
      });

      // ── 5. Total General ──
      const totalRowIndex = 4 + sortedEvents.length + 1;
      const totalRow = worksheet.getRow(totalRowIndex);
      totalRow.height = 26;

      worksheet.mergeCells(`A${totalRowIndex}:J${totalRowIndex}`);
      const totalLabelCell = worksheet.getCell(`A${totalRowIndex}`);
      totalLabelCell.value = 'TOTAL GENERAL:';
      totalLabelCell.font = { name: 'Segoe UI', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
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

      const totalValCell = worksheet.getCell(`K${totalRowIndex}`);
      totalValCell.value = { formula: `SUM(K5:K${totalRowIndex - 1})` };
      totalValCell.numFmt = '"Q"#,##0.00';
      totalValCell.font = { name: 'Segoe UI', size: 10.5, bold: true, color: { argb: 'FF1D4ED8' } };
      totalValCell.alignment = { vertical: 'middle', horizontal: 'right' };
      totalValCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEFF6FF' }
      };
      totalValCell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'double', color: { argb: 'FF1D4ED8' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };

      // ── 6. Autofiltros ──
      worksheet.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4, column: 11 }
      };

      // ── 7. Descarga segura ──
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = downloadUrl;
      downloadAnchor.download = `Eventos_DataGrid_JDL_${nowStr}.xlsx`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      document.body.removeChild(downloadAnchor);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.warn('Error al exportar con formato completo, ejecutando respaldo simplificado ExcelJS:', err);
      const data = sortedEvents.map(ev => {
        const assignedUser = users?.find(u => String(u.id) === String(ev.userId));
        const docCode = ev.quote?.code || ev.id || '-';
        return {
          'No. Doc': docCode,
          'Nombre del Evento': ev.name || '',
          'Cliente': ev.clientName || '',
          'Teléfono': ev.clientPhone || '',
          'Vendedor / Responsable': assignedUser?.fullName || assignedUser?.name || 'Sin asignar',
          'Salón(es)': ev._salonList?.join(', ') || ev.salon || 'Según Disponibilidad',
          'Fecha Inicio': ev._dateStart || '',
          'Fecha Fin': ev._dateEnd || '',
          'Horario': `${ev.startTime || ''} - ${ev.endTime || ''}`,
          'Estado': ev.status || '',
          'Moneda': isUsdCurrency(ev.quote?.currency) ? 'USD' : 'GTQ',
          'Total Cotización': ev.quote?.total || ''
        };
      });

      await exportSheetsToExcel(
        [{ name: 'Eventos', rows: data }],
        `Eventos_DataGrid_JDL_${nowStr}.xlsx`
      );
    }
  }
