import { OPERATIVA_STATUS, RATING_LEVELS, getRatingColor, getRatingLabel } from './satisfaccionUtils';

export async function downloadEventDetailPdf(ev, isOperativa) {
  if (!ev) return;
  try {
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentW = pageW - margin * 2;
    let y = margin;

    // Header del hotel
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(37, 99, 235);
    doc.text('JARDINES DEL LAGO', margin, y);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('EMS Reservas · Auditoría & Calidad de Servicio', pageW - margin, y, { align: 'right' });
    y += 4;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageW - margin, y);
    y += 6;

    // Título
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text(isOperativa ? 'Auditoría de Check List Operativo' : 'Informe de Satisfacción del Cliente', margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    doc.text(ev.eventName || 'Evento', margin, y);
    y += 5;
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const meta = [];
    if (ev.date) meta.push(`Fecha: ${ev.date}`);
    if (ev.salon) meta.push(`Salón: ${ev.salon}`);
    if (ev.status) meta.push(`Estado: ${ev.status}`);
    doc.text(meta.join('  ·  '), margin, y);
    y += 7;

    // Resumen
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y, contentW, 22, 2, 2, 'FD');
    y += 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('RESUMEN DE AUDITORÍA', margin + 4, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const cols = contentW / 3;
    if (isOperativa) {
      doc.text(`Ítems Auditados: ${ev.total}`, margin + 4, y);
      doc.text(`Avance: ${(ev.completionPct || 0).toFixed(0)}%`, margin + 4 + cols, y);
      doc.text(`Cumplidos: ${ev.completed || 0}`, margin + 4 + cols * 2, y);
    } else {
      doc.text(`Calificación: ${(ev.avg || 0).toFixed(1)} / 10  (${getRatingLabel(ev.avg || 0)})`, margin + 4, y);
      doc.text(`Puntos Calificados: ${ev.total}`, margin + 4 + cols, y);
      const extra = `${ev.notApplicableCount || 0} N/A · ${ev.unratedCount || 0} sin calificar`;
      doc.text(extra, margin + 4 + cols * 2, y);
    }
    y += 6;
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Generado: ' + new Date().toLocaleString('es-GT'), margin + 4, y);
    y += 12;

    // Tabla de ítems
    const colWidths = [8, 38, 62, 28, contentW - 8 - 38 - 62 - 28];
    const headers = isOperativa
      ? ['#', 'Sección', 'Punto / Actividad', 'Estado', 'Comentario']
      : ['#', 'Sección', 'Punto Evaluado', 'Calificación', 'Comentario'];

    const drawHeader = () => {
      doc.setFillColor(37, 99, 235);
      doc.rect(margin, y, contentW, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      let x = margin + 2;
      headers.forEach((h, i) => {
        doc.text(h, x, y + 5);
        x += colWidths[i];
      });
      y += 7;
    };
    drawHeader();

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    let rowIdx = 0;
    const items = ev.items || [];
    for (const it of items) {
      const sectionText = (it.sectionName || '—').substring(0, 60);
      const mainText = (it.text || '(sin texto)').substring(0, 200);
      const commentText = (it.comment || '').substring(0, 300);
      const lineH = 4;
      const linesMain = doc.splitTextToSize(mainText, colWidths[2] - 4);
      const linesComment = doc.splitTextToSize(commentText || '—', colWidths[4] - 4);
      const linesSection = doc.splitTextToSize(sectionText, colWidths[1] - 4);
      const rowH = Math.max(
        lineH * linesMain.length + 4,
        lineH * Math.max(1, linesComment.length) + 4,
        lineH * linesSection.length + 4,
        10
      );

      if (y + rowH > pageH - margin) {
        doc.addPage();
        y = margin;
        drawHeader();
      }

      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, 'F');
      }

      doc.setTextColor(148, 163, 184);
      doc.text(String(rowIdx + 1), margin + 2, y + 4.5);

      doc.setTextColor(37, 99, 235);
      doc.setFont('helvetica', 'bold');
      let sy = y + 4.5;
      linesSection.forEach(ln => { doc.text(ln, margin + colWidths[0] + 2, sy); sy += lineH; });
      doc.setFont('helvetica', 'normal');

      doc.setTextColor(15, 23, 42);
      let ty = y + 4.5;
      linesMain.forEach(ln => { doc.text(ln, margin + colWidths[0] + colWidths[1] + 2, ty); ty += lineH; });

      const chipX = margin + colWidths[0] + colWidths[1] + colWidths[2] + 2;
      if (isOperativa) {
        const st = OPERATIVA_STATUS[it.status] || OPERATIVA_STATUS.pendiente;
        doc.setTextColor(st.color);
        doc.setFont('helvetica', 'bold');
        doc.text(st.label, chipX, y + 4.5);
        doc.setFont('helvetica', 'normal');
      } else {
        const rl = RATING_LEVELS.find(r => r.value === it.rating);
        doc.setTextColor(rl?.color || '#475569');
        doc.setFont('helvetica', 'bold');
        doc.text(`${rl?.label || it.rating} (${(it.score || 0).toFixed(1)})`, chipX, y + 4.5);
        doc.setFont('helvetica', 'normal');
      }

      doc.setTextColor(71, 85, 105);
      let cy = y + 4.5;
      linesComment.forEach(ln => { doc.text(ln, margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + 2, cy); cy += lineH; });

      doc.setDrawColor(241, 245, 249);
      doc.line(margin, y + rowH, margin + contentW, y + rowH);
      y += rowH;
      rowIdx++;
    }

    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 6, { align: 'right' });
      doc.text('EMS Reservas · Jardines del Lago · Reporte generado automáticamente', margin, pageH - 6);
    }

    const fileName = `${(ev.eventName || 'evento').replace(/[^\w\d-]+/g, '_')}_satisfaccion.pdf`;
    doc.save(fileName);
  } catch (err) {
    console.error('Error generando PDF:', err);
    alert('Error al generar el PDF del evento.');
  }
}

export async function exportSatisfaccionExcel({ fromDate, metrics, operativaData, satisfactionData, selectedTplId, templates, toDate, viewTab }) {
    try {
      const { exportSheetsToExcel } = await import('../../../utils/excelUtils');
      const sheets = [];

      // Hoja 1: Resumen
      const resumenRows = [
        { Métrica: 'Módulo', Valor: 'Reporte Ejecutivo de Auditoría y Satisfacción' },
        { Métrica: 'Período', Valor: `${fromDate} al ${toDate}` },
        { Métrica: 'Filtro Checklist', Valor: selectedTplId ? (templates.find(t => String(t.id) === selectedTplId)?.name || selectedTplId) : 'Todas' },
        { Métrica: 'Eventos Evaluados', Valor: viewTab === 'satisfaccion' ? (satisfactionData?.length || 0) : (operativaData?.length || 0) },
        { Métrica: 'Calificación Global', Valor: metrics ? `${metrics.globalAvg.toFixed(2)} / 10.0` : 'N/A' },
        { Métrica: 'Satisfacción Positiva (%)', Valor: metrics ? `${metrics.positivePct.toFixed(1)}%` : 'N/A' },
        { Métrica: 'Total Calificaciones', Valor: metrics ? metrics.totalRatings : 0 },
        { Métrica: 'Incidencias (Malo/Muy Malo)', Valor: metrics ? metrics.incidentsCount : 0 },
      ];
      sheets.push({ name: 'Resumen Ejecutivo', rows: resumenRows });

      // Hoja 2: Eventos
      if (viewTab === 'satisfaccion') {
        const rowsEventos = satisfactionData.map((ev, idx) => ({
          '#': idx + 1,
          Evento: ev.eventName,
          Fecha: ev.date,
          Salón: ev.salon,
          Estado: ev.status,
          Checklist: ev.templateNames.join(', ') || 'Check Satisfacción',
          Promedio: Number(ev.avg.toFixed(1)),
          Calificación: getRatingLabel(ev.avg),
          Excelente: ev.distribution.excelente,
          Bueno: ev.distribution.bueno,
          Regular: ev.distribution.regular,
          Malo: ev.distribution.malo,
          'Muy Malo': ev.distribution.muy_malo,
          'N/A': ev.notApplicableCount,
          Total: ev.total,
          Comentarios: ev.comments.map(c => `[${c.rating}] ${c.text}`).join(' | '),
        }));
        sheets.push({ name: 'Eventos Evaluados', rows: rowsEventos });

        // Hoja 3: Todos los comentarios
        const allComments = satisfactionData.flatMap(ev =>
          ev.comments.map(c => ({
            Evento: ev.eventName,
            Fecha: ev.date,
            Salón: ev.salon,
            Sección: c.section,
            Nivel: c.rating,
            Punto: c.itemText,
            Comentario: c.text,
          }))
        );
        if (allComments.length > 0) {
          sheets.push({ name: 'Comentarios de Clientes', rows: allComments });
        }
      } else {
        const rowsOperativa = operativaData.map((ev, idx) => ({
          '#': idx + 1,
          Evento: ev.eventName,
          Fecha: ev.date,
          Salón: ev.salon,
          Checklist: ev.templateNames.join(', ') || 'Operativa',
          'Avance (%)': Number(ev.completionPct.toFixed(0)),
          Cumplidos: ev.distribution.cumplido,
          'En Proceso': ev.distribution.en_proceso,
          Pendientes: ev.distribution.pendiente,
          'No Aplica': ev.distribution.no_aplica,
          'Total Ítems': ev.total,
        }));
        sheets.push({ name: 'Eventos Operativos', rows: rowsOperativa });
      }

      await exportSheetsToExcel(sheets, `auditoria-satisfaccion-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      console.error('Error exportando Excel:', err);
      alert('Error al exportar el archivo Excel.');
    }
  }

export async function exportSatisfaccionPdf({ fromDate, metrics, operativaData, satisfactionData, toDate, viewTab }) {
    try {
      const { default: jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 14;
      const contentW = pageW - margin * 2;
      let y = margin;

      // Header Banner Azul
      doc.setFillColor(30, 58, 138); // Blue 900
      doc.rect(0, 0, pageW, 26, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text('JARDINES DEL LAGO', margin, 12);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text('Auditoría & Calidad de Servicio  ·  Reporte Ejecutivo Consolidado', margin, 18);
      doc.setFont('helvetica', 'bold');
      doc.text(`Período: ${fromDate} al ${toDate}`, pageW - margin, 15, { align: 'right' });
      y = 34;

      // KPIs Box
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(margin, y, contentW, 24, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('CALIFICACIÓN GLOBAL', margin + 6, y + 6);
      doc.text('EVENTOS EVALUADOS', margin + 6 + contentW / 4, y + 6);
      doc.text('SATISFACCIÓN POSITIVA', margin + 6 + (contentW / 4) * 2, y + 6);
      doc.text('INCIDENCIAS', margin + 6 + (contentW / 4) * 3, y + 6);

      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(metrics ? `${metrics.globalAvg.toFixed(1)} / 10` : '—', margin + 6, y + 14);
      doc.text(metrics ? String(metrics.totalEvents) : '0', margin + 6 + contentW / 4, y + 14);
      doc.text(metrics ? `${metrics.positivePct.toFixed(1)}%` : '—', margin + 6 + (contentW / 4) * 2, y + 14);
      doc.text(metrics ? `${metrics.incidentsCount} (${metrics.incidentsPct.toFixed(1)}%)` : '0', margin + 6 + (contentW / 4) * 3, y + 14);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`Nivel: ${metrics ? getRatingLabel(metrics.globalAvg) : '—'}`, margin + 6, y + 19);
      doc.text('Auditorías completadas', margin + 6 + contentW / 4, y + 19);
      doc.text(`Excelente + Bueno (${metrics ? metrics.positiveCount : 0})`, margin + 6 + (contentW / 4) * 2, y + 19);
      doc.text('Casos en revisión', margin + 6 + (contentW / 4) * 3, y + 19);
      y += 30;

      // Tabla de Eventos
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('Detalle Operativo por Evento', margin, y);
      y += 5;

      const colWidths = [8, 55, 30, 24, 25, contentW - 8 - 55 - 30 - 24 - 25];
      const headers = ['#', 'Evento & Fecha', 'Salón', 'Score', 'Nivel', 'Comentarios Clave'];

      const drawHeader = () => {
        doc.setFillColor(37, 99, 235);
        doc.rect(margin, y, contentW, 7, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        let x = margin + 2;
        headers.forEach((h, i) => {
          doc.text(h, x, y + 5);
          x += colWidths[i];
        });
        y += 7;
      };
      drawHeader();

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      let rowIdx = 0;
      const list = viewTab === 'satisfaccion' ? satisfactionData : operativaData;

      for (const ev of list) {
        const commentsStr = ev.comments.map(c => c.text).slice(0, 2).join(' · ') || '—';
        const lineH = 4;
        const linesComment = doc.splitTextToSize(commentsStr, colWidths[5] - 4);
        const rowH = Math.max(10, lineH * linesComment.length + 4);

        if (y + rowH > pageH - margin) {
          doc.addPage();
          y = margin;
          drawHeader();
        }

        if (rowIdx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(margin, y, contentW, rowH, 'F');
        }

        doc.setTextColor(148, 163, 184);
        doc.text(String(rowIdx + 1), margin + 2, y + 4.5);

        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.text(ev.eventName.substring(0, 32), margin + colWidths[0] + 2, y + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(ev.date, margin + colWidths[0] + 2, y + 7.5);
        doc.setFontSize(8);

        doc.setTextColor(51, 65, 85);
        doc.text((ev.salon || '—').substring(0, 18), margin + colWidths[0] + colWidths[1] + 2, y + 4.5);

        doc.setFont('helvetica', 'bold');
        if (viewTab === 'satisfaccion') {
          doc.setTextColor(getRatingColor(ev.avg));
          doc.text(`${ev.avg.toFixed(1)} / 10`, margin + colWidths[0] + colWidths[1] + colWidths[2] + 2, y + 4.5);
          doc.text(getRatingLabel(ev.avg), margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + 2, y + 4.5);
        } else {
          doc.setTextColor(37, 99, 235);
          doc.text(`${ev.completionPct.toFixed(0)}%`, margin + colWidths[0] + colWidths[1] + colWidths[2] + 2, y + 4.5);
          doc.text(`${ev.completed}/${ev.total}`, margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + 2, y + 4.5);
        }
        doc.setFont('helvetica', 'normal');

        doc.setTextColor(71, 85, 105);
        let cy = y + 4.5;
        linesComment.forEach(ln => {
          doc.text(ln, margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + 2, cy);
          cy += lineH;
        });

        doc.setDrawColor(241, 245, 249);
        doc.line(margin, y + rowH, margin + contentW, y + rowH);
        y += rowH;
        rowIdx++;
      }

      // Footer
      const totalPages = doc.internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 6, { align: 'right' });
        doc.text('EMS Reservas · Jardines del Lago · Sistema de Calidad y Auditoría Operacional', margin, pageH - 6);
      }

      doc.save(`auditoria-satisfaccion-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Error generando PDF ejecutivo:', err);
      alert('Error al generar el PDF del reporte.');
    }
  }
