/**
 * Carga la versión navegador de ExcelJS evitando polyfills de Node en Vite.
 */
export async function loadExcelJS() {
  const mod = await import('exceljs/dist/exceljs.min.js');
  return mod.default || mod;
}

/**
 * Descarga un Workbook de ExcelJS como archivo .xlsx en el navegador.
 */
export async function downloadExcelWorkbook(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const downloadUrl = window.URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.href = downloadUrl;
  downloadAnchor.download = filename;
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  document.body.removeChild(downloadAnchor);
  window.URL.revokeObjectURL(downloadUrl);
}

/**
 * Exporta una o más hojas (desde objetos JSON o arreglos AOA) a .xlsx usando ExcelJS.
 */
export async function exportSheetsToExcel(sheets, filename) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();

  for (const sheetDef of sheets) {
    const ws = workbook.addWorksheet(sheetDef.name || 'Hoja1');
    let colCount = 0;

    if (Array.isArray(sheetDef.aoa)) {
      for (const rowVals of sheetDef.aoa) {
        const arr = Array.isArray(rowVals) ? rowVals : [rowVals];
        colCount = Math.max(colCount, arr.length);
        ws.addRow(arr);
      }
    } else if (Array.isArray(sheetDef.rows) && sheetDef.rows.length > 0) {
      const headers = Object.keys(sheetDef.rows[0]);
      colCount = headers.length;
      const headerRow = ws.addRow(headers);
      headerRow.font = { bold: true };
      for (const item of sheetDef.rows) {
        ws.addRow(headers.map((k) => (item[k] !== undefined ? item[k] : '')));
      }
    }

    if (Array.isArray(sheetDef.colWidths)) {
      sheetDef.colWidths.forEach((w, idx) => {
        if (w) ws.getColumn(idx + 1).width = w;
      });
    } else if (colCount > 0) {
      for (let c = 1; c <= colCount; c += 1) {
        let maxLen = 12;
        ws.getColumn(c).eachCell({ includeEmpty: false }, (cell) => {
          const text = String(cell.value ?? '');
          if (text.length + 2 > maxLen) maxLen = Math.min(text.length + 2, 42);
        });
        ws.getColumn(c).width = maxLen;
      }
    }
  }

  await downloadExcelWorkbook(workbook, filename);
}

/**
 * Extrae el valor textual normalizado de una celda ExcelJS (fechas UTC, fórmulas, richText, hipervínculos).
 */
export function extractExcelCellText(value) {
  if (value === null || value === undefined) return '';

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    if (y === 1899 && value.getUTCMonth() === 11 && value.getUTCDate() <= 31) {
      const hh = String(value.getUTCHours()).padStart(2, '0');
      const mm = String(value.getUTCMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    }
    return `${y}-${m}-${d}`;
  }

  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => String(part?.text ?? '')).join('');
    }
    if ('result' in value) {
      return extractExcelCellText(value.result);
    }
    if ('text' in value) {
      return String(value.text ?? '');
    }
    if ('error' in value) {
      return '';
    }
  }

  return String(value);
}

/**
 * Lee un ArrayBuffer .xlsx con ExcelJS devolviendo matrices 2D por hoja.
 */
export async function readExcelSheetsAsMatrices(arrayBuffer) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  return workbook.worksheets.map((ws) => {
    const matrix = [];
    const maxCols = ws.columnCount || 0;
    ws.eachRow({ includeEmpty: false }, (row) => {
      const colLimit = Math.max(maxCols, row.cellCount || 0);
      const rowArr = [];
      for (let c = 1; c <= colLimit; c += 1) {
        rowArr.push(extractExcelCellText(row.getCell(c).value));
      }
      matrix.push(rowArr);
    });
    return { name: ws.name, rows: matrix };
  });
}
