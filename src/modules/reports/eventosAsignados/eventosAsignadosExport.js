import { DAYS_MS, ESTADO_BY_KEY, bucketOf, formatDuration, getAssignmentDate, getResponseMs, parseDateSafe } from './eventosAsignadosUtils';

export async function exportEventosAsignadosPdf({ estadoSel, filtered, formatDate, fromDate, hexToRgb, kpis, setPdfLoading, staleDays, tableFiltered, toDate, vendorSel }) {
    setPdfLoading(true);
    try {
      const { default: jsPDF } = await import('jspdf');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 14;
      const usableW = pageW - margin * 2;

      // Paleta
      const NAVY = [15, 23, 42];
      const TEAL = [13, 148, 136];
      const GRAY = [100, 116, 139];
      const BORDER = [226, 232, 240];
      const ROW_ALT = [248, 250, 252];

      // Helper: dibuja el footer de página (la cantidad de páginas se actualiza al final)
      const drawFooter = (pageNum) => {
        pdf.setDrawColor(...BORDER);
        pdf.setLineWidth(0.2);
        pdf.line(margin, pageH - 12, pageW - margin, pageH - 12);
        pdf.setTextColor(...GRAY);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.text('EMS Reservas · Jardines del Lago', margin, pageH - 7);
        pdf.text(
          `Generado: ${new Date().toLocaleString('es-GT')}  ·  Página ${pageNum}`,
          pageW - margin,
          pageH - 7,
          { align: 'right' }
        );
      };

      let pageNum = 1;
      let y = margin;

      // ── Header band (color teal) ───────────────────────────────────
      pdf.setFillColor(...TEAL);
      pdf.rect(0, 0, pageW, 28, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.text('JARDINES DEL LAGO', margin, 12);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text('EMS Reservas  ·  Reporte de Eventos Asignados', margin, 18);
      // Sello de fecha a la derecha
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.text('FECHA DE GENERACIÓN', pageW - margin, 10, { align: 'right' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(new Date().toLocaleString('es-GT'), pageW - margin, 16, { align: 'right' });
      pdf.setFontSize(7.5);
      pdf.setTextColor(220, 252, 231);
      pdf.text('Documento generado automáticamente', pageW - margin, 21, { align: 'right' });

      y = 38;

      // ── Title ──────────────────────────────────────────────────────
      pdf.setTextColor(...NAVY);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(20);
      pdf.text('Eventos Asignados', margin, y);
      y += 6;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...GRAY);
      pdf.text('Fechas de asignación · Tiempo de respuesta · Distribución por vendedor y estado', margin, y);
      y += 8;

      // ── Metadata block (grid 3×2 limpio) ──────────────────────────
      const metaY = y;
      const metaH = 28;
      const cellW = usableW / 3;
      // Fondo y borde
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, metaY, usableW, metaH, 'F');
      pdf.setDrawColor(...BORDER);
      pdf.setLineWidth(0.2);
      pdf.rect(margin, metaY, usableW, metaH);
      // Divisorias verticales entre las 3 celdas
      pdf.setDrawColor(...BORDER);
      pdf.setLineWidth(0.15);
      pdf.line(margin + cellW,     metaY, margin + cellW,     metaY + metaH);
      pdf.line(margin + cellW * 2, metaY, margin + cellW * 2, metaY + metaH);
      // Divisorias horizontales (entre fila 1 y fila 2)
      pdf.line(margin, metaY + metaH / 2, margin + usableW, metaY + metaH / 2);

      // Helper: escribe una celda (label arriba, valor abajo)
      const writeCell = (col, row, label, value) => {
        const cx = margin + col * cellW;
        const cy = metaY + row * (metaH / 2);
        // Label
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7);
        pdf.setTextColor(...GRAY);
        pdf.text(label, cx + 3, cy + 5);
        // Value
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(11);
        pdf.setTextColor(...NAVY);
        // Truncar el value si es muy largo (cabe ~cellW-6 mm)
        let v = String(value);
        const maxW = cellW - 6;
        while (pdf.getTextWidth(v) > maxW && v.length > 1) v = v.slice(0, -1);
        if (v !== String(value) && v.length > 1) v = v.slice(0, -1) + '…';
        pdf.text(v, cx + 3, cy + 13);
      };

      const periodTxt = `${fromDate}  al  ${toDate}`;
      const vendorsTxt = vendorSel.size === 0
        ? 'Todos los vendedores'
        : `${vendorSel.size} seleccionado${vendorSel.size > 1 ? 's' : ''}`;
      const estadosTxt = estadoSel.size === 0
        ? 'Todos los estados'
        : `${estadoSel.size} seleccionado${estadoSel.size > 1 ? 's' : ''}`;
      const totalTxt = String(kpis.total);
      const staleTxt = `${kpis.staleCount}  (>= ${staleDays}d)`;
      const cierreTxt = kpis.cerrados ? `${Math.round(kpis.tasaCierre * 100)}%` : '-';

      writeCell(0, 0, 'PERÍODO',       periodTxt);
      writeCell(1, 0, 'VENDEDORES',     vendorsTxt);
      writeCell(2, 0, 'ESTADOS',        estadosTxt);
      writeCell(0, 1, 'TOTAL PROSPECTOS',    totalTxt);
      writeCell(1, 1, 'SIN SEGUIMIENTO',     staleTxt);
      writeCell(2, 1, 'TASA DE CIERRE',      cierreTxt);

      y = metaY + metaH + 8;

      // ── KPIs grid ─────────────────────────────────────────────────
      pdf.setTextColor(...NAVY);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text('Indicadores clave', margin, y);
      y += 5;

      const kpiItems = [
        { label: 'Total asignados',    value: String(kpis.total),                                                       color: [13, 148, 136] },
        { label: 'Tasa de cierre',     value: kpis.cerrados ? `${Math.round(kpis.tasaCierre * 100)}%` : '—',            color: [16, 185, 129] },
        { label: 'Respuesta prom.',    value: kpis.promedioRespuestaMs !== null ? formatDuration(kpis.promedioRespuestaMs) : '—', color: [59, 130, 246] },
        { label: '90% respondido en',  value: kpis.p90RespuestaMs !== null ? formatDuration(kpis.p90RespuestaMs) : '—',     color: [245, 158, 11] },
        { label: 'PAX',                value: kpis.paxTotal.toLocaleString('en-US'),                                    color: [139, 92, 246] },
        { label: 'Días hasta evento',  value: kpis.diasHastaEvento !== null ? `${Math.round(kpis.diasHastaEvento)} d` : '—', color: [14, 165, 233] },
        { label: 'Vel. de cierre',     value: kpis.velocidadCierreMs !== null ? `${(kpis.velocidadCierreMs / DAYS_MS).toFixed(1)} d` : '—', color: [236, 72, 153] },
        { label: 'Posibles ventas\nsin seguimiento', value: String(kpis.staleCount),                              color: [249, 115, 22] },
        { label: 'Huérfanos',          value: `${Math.round(kpis.pctHuérfanos * 100)}%`,                               color: [239, 68, 68] },
        { label: 'Recurrentes',        value: String(kpis.recurrentes),                                                 color: [20, 184, 166] },
      ];

      const kpiCols = 5;
      const kpiGap = 3;
      const kpiW = (usableW - (kpiCols - 1) * kpiGap) / kpiCols;
      const kpiH = 19;
      kpiItems.forEach((k, i) => {
        const col = i % kpiCols;
        const row = Math.floor(i / kpiCols);
        const kx = margin + col * (kpiW + kpiGap);
        const ky = y + row * (kpiH + kpiGap);
        // Background teñido
        const [r, g, b] = k.color;
        pdf.setFillColor(r, g, b);
        // Tinte claro via opacidad (jsPDF soporta setGState)
        if (pdf.setGState) {
          const gs = new pdf.GState({ opacity: 0.07 });
          pdf.setGState(gs);
          pdf.rect(kx, ky, kpiW, kpiH, 'F');
          pdf.setGState(new pdf.GState({ opacity: 1 }));
        } else {
          pdf.rect(kx, ky, kpiW, kpiH, 'F');
        }
        // Borde
        pdf.setDrawColor(r, g, b);
        pdf.setLineWidth(0.4);
        pdf.rect(kx, ky, kpiW, kpiH);
        // Banda superior con el color sólido
        pdf.setFillColor(r, g, b);
        pdf.rect(kx, ky, kpiW, 1.2, 'F');
        // Label
        pdf.setTextColor(r, g, b);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7);
        // Soporta label multi-línea con \n
        const labelLines = k.label.toUpperCase().split('\n');
        if (labelLines.length === 1) {
          pdf.text(labelLines[0], kx + 2, ky + 6);
        } else {
          pdf.text(labelLines[0], kx + 2, ky + 4.5);
          pdf.text(labelLines[1], kx + 2, ky + 8);
        }
        // Value (más abajo si el label tiene 2 líneas)
        const valueY = labelLines.length > 1 ? ky + 14 : ky + 13;
        pdf.setTextColor(...NAVY);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(13);
        pdf.text(String(k.value), kx + 2, valueY);
      });

      y += (kpiH + kpiGap) * 2 + 8;

      // ── Detalle: tabla paginada ───────────────────────────────────
      const rows = tableFiltered.length ? tableFiltered : filtered;
      // Calcular anchos de columna (proporcionales, suman = usableW)
      const colDefs = [
        { label: 'Fecha',          p: 0.14 },
        { label: 'Cliente',        p: 0.19 },
        { label: 'Vendedor',       p: 0.17 },
        { label: 'Estado',         p: 0.12 },
        { label: 'Tiempo 1ra\nrespuesta', p: 0.12 },
        { label: 'PAX',            p: 0.06 },
        { label: 'Días al\nevento', p: 0.20 },
      ];
      const sumP = colDefs.reduce((a, c) => a + c.p, 0);
      const colWidths = colDefs.map(c => (c.p / sumP) * usableW);

      // Helper: dibuja el header de la tabla en Y actual
      const drawTableHeader = (yPos) => {
        pdf.setFillColor(...NAVY);
        pdf.rect(margin, yPos, usableW, 8, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        let cx = margin;
        colDefs.forEach((c, i) => {
          const lines = c.label.toUpperCase().split('\n');
          // Línea 1 arriba, línea 2 (si hay) más abajo; centradas verticalmente en 8mm
          if (lines.length === 1) {
            pdf.text(lines[0], cx + 2, yPos + 5.5);
          } else {
            pdf.text(lines[0], cx + 2, yPos + 4);
            pdf.text(lines[1], cx + 2, yPos + 7.2);
          }
          cx += colWidths[i];
        });
      };

      // Título de la sección
      pdf.setTextColor(...NAVY);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text(`Detalle (${rows.length} ${rows.length === 1 ? 'posible venta' : 'posibles ventas'})`, margin, y);
      y += 4;

      // Si no hay filas, mensaje y nada más
      if (rows.length === 0) {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(9.5);
        pdf.setTextColor(...GRAY);
        pdf.text('No hay posibles ventas en el rango seleccionado con los filtros aplicados.', margin, y + 8);
        y += 14;
      } else {
        drawTableHeader(y);
        y += 8;

        const rowH = 6;
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);

        rows.forEach((l, idx) => {
          // Salto de página si no entra la fila + footer + header repetido
          if (y + rowH + 14 > pageH - 12) {
            drawFooter(pageNum);
            pageNum += 1;
            pdf.addPage();
            y = margin;
            // Redibujar título + header de la tabla
            pdf.setTextColor(...NAVY);
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(11);
            pdf.text('Eventos Asignados (continuación)', margin, y);
            y += 6;
            drawTableHeader(y);
            y += 8;
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(8);
          }

          // Zebra bg
          if (idx % 2 === 1) {
            pdf.setFillColor(...ROW_ALT);
            pdf.rect(margin, y, usableW, rowH, 'F');
          }
          // Línea inferior
          pdf.setDrawColor(...BORDER);
          pdf.setLineWidth(0.1);
          pdf.line(margin, y + rowH, margin + usableW, y + rowH);

          // Celdas
          const { date: asignado } = getAssignmentDate(l);
          const resp = getResponseMs(l);
          const bucket = bucketOf(resp);
          const ev = parseDateSafe(l.fechaEvento);
          const diasEv = (ev && asignado) ? Math.round((ev.getTime() - asignado.getTime()) / DAYS_MS) : null;

          const cells = [
            asignado ? formatDate(asignado) : '-',
            l.nombreCliente || '-',
            l.tomadoPorOtro && l.atendidoPorNombre ? `${l.vendedorNombre || 'Sin asignar'} (Atendido: ${l.atendidoPorNombre})` : (l.vendedorNombre || 'Sin asignar'),
            (l.estado || '-').replace('_', ' '),
            bucket.label,
            l.pax ? String(l.pax) : '-',
            diasEv !== null ? `${diasEv} d` : '-',
          ];

          // Color de la celda de estado (basado en color del estado)
          let cx = margin;
          cells.forEach((txt, i) => {
            // Truncar si se pasa del ancho
            let display = String(txt);
            const maxW = colWidths[i] - 3;
            while (pdf.getTextWidth(display) > maxW && display.length > 1) {
              display = display.slice(0, -1);
            }
            if (display !== String(txt) && display.length > 0) {
              display = display.slice(0, -1) + '…';
            }
            // Color por columna especial
            if (i === 3 && ESTADO_BY_KEY[l.estado]) {
              const ec = hexToRgb(ESTADO_BY_KEY[l.estado].color);
              pdf.setTextColor(ec[0], ec[1], ec[2]);
              pdf.setFont('helvetica', 'bold');
            } else if (i === 4) {
              const bc = hexToRgb(bucket.color);
              pdf.setTextColor(bc[0], bc[1], bc[2]);
              pdf.setFont('helvetica', 'bold');
            } else if (i === 6 && diasEv !== null && diasEv < 7) {
              pdf.setTextColor(220, 38, 38); // rojo si <7 días
              pdf.setFont('helvetica', 'bold');
            } else {
              pdf.setTextColor(...NAVY);
              pdf.setFont('helvetica', 'normal');
            }
            pdf.text(display, cx + 2, y + 4);
            cx += colWidths[i];
          });

          y += rowH;
        });
      }

      // ── Pie: firma de cierre ─────────────────────────────────────
      y += 8;
      if (y > pageH - 40) {
        drawFooter(pageNum);
        pageNum += 1;
        pdf.addPage();
        y = margin;
      }
      pdf.setDrawColor(...BORDER);
      pdf.setLineWidth(0.3);
      pdf.line(margin, y, pageW - margin, y);
      y += 6;
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8);
      pdf.setTextColor(...GRAY);
      pdf.text(
        'Este reporte se generó automáticamente a partir de la tabla posibles_ventas. ' +
        'Para dudas o inconsistencias contactar al equipo de TI.',
        margin, y
      );

      // Footer final
      drawFooter(pageNum);
      pdf.save(`eventos-asignados_${fromDate}_a_${toDate}.pdf`);
    } catch (err) {
      console.error('Error al exportar PDF:', err);
      window.alert('No se pudo exportar el PDF. Revisa la consola del navegador.');
    } finally {
      setPdfLoading(false);
    }
  }
