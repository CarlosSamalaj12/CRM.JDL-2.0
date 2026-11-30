import html2canvas from 'html2canvas';
import { escapeHtml } from '../../../../utils/htmlSanitizer';
import { fmtTime, getEventGroupId, getServiceCounts, statusMap } from './kanbanUtils';

export function buildPrintHtmlDoc({ currentUser, events, selectedDate, weeklyServices }) {
    const user = currentUser;
    const userName = user?.name || user?.nombre || user?.username || '—';

    const d = new Date(selectedDate + 'T12:00:00');
    const dayOfWeek = d.getDay();
    const diffToMon = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    const monday = new Date(d);
    monday.setDate(diffToMon);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const getWeekNum = (date) => {
      const target = new Date(date.valueOf());
      const dayNr = (date.getDay() + 6) % 7;
      target.setDate(target.getDate() - dayNr + 3);
      const firstThursday = target.valueOf();
      target.setMonth(0, 1);
      if (target.getDay() !== 4) {
        target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
      }
      return 1 + Math.ceil((firstThursday - target) / 604800000);
    };

    const weekNumber = getWeekNum(monday);
    const mes1 = monday.toLocaleDateString('es-ES', { month: 'long' });
    const mes2 = sunday.toLocaleDateString('es-ES', { month: 'long' });
    const anio1 = monday.getFullYear();
    const anio2 = sunday.getFullYear();

    const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
    const mesCap1 = cap(mes1);
    const mesCap2 = cap(mes2);

    const mesLabel = (mes1 === mes2 && anio1 === anio2)
      ? `${mesCap1.toUpperCase()} ${anio1}`
      : `${mesCap1.toUpperCase()} - ${mesCap2.toUpperCase()} ${anio2}`;

    const rangoSemanaTexto = (mes1 === mes2 && anio1 === anio2)
      ? `Semana ${weekNumber} • Del ${monday.getDate()} al ${sunday.getDate()} de ${mes1} de ${anio1}`
      : `Semana ${weekNumber} • Del ${monday.getDate()} de ${mes1} al ${sunday.getDate()} de ${mes2} de ${anio2}`;

    const fmtShort = (date) => date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

    const now = new Date();
    const printTimestamp = now.toLocaleDateString('es-ES', {
      day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const currentDay = new Date(monday);
      currentDay.setDate(monday.getDate() + i);
      const isoDate = currentDay.toISOString().slice(0, 10);
      const label = currentDay.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      const realDayIndex = currentDay.getDay();
      const dayEvents = events.filter((e) => e.dayIndex === realDayIndex);
      return { isoDate, label, events: dayEvents };
    });

    let tableRows = '';
    const weeklyTotalsPrint = { pax: 0, desayunos: 0, ref_am: 0, almuerzos: 0, ref_pm: 0, cenas: 0 };
    for (const day of weekDays) {
      const hasEvents = day.events.length > 0;
      tableRows += `<tr class="dia-header${hasEvents ? '' : ' sin-eventos'}"><td colspan="13" style="background:#f5f3ff;color:#3730a3;font-weight:800;padding:7px 12px;font-size:12.5px;border-bottom:1.5px solid #c7d2fe;border-left:4px solid #6366f1;-webkit-print-color-adjust:exact;print-color-adjust:exact;">${day.label}</td></tr>`;
      if (!hasEvents) {
        tableRows += `<tr><td colspan="13" style="text-align:center;padding:8px;color:#94a3b8;font-style:italic;border:none;">Sin eventos</td></tr>`;
      } else {
        const dayTotals = { pax: 0, desayunos: 0, ref_am: 0, almuerzos: 0, ref_pm: 0, cenas: 0 };
        const seenSharedPaxPrint = new Set();
        const seenFoodPrint = new Set();
        for (const ev of day.events) {
          const paxVal = Number(ev.Pax) || 0;
          const groupId = getEventGroupId(ev.Idocupacion);
          const isPrincipalMode = (ev.PaxCompartido === 2 || ev.PaxCompartido === 'principal');
          const isShared = isPrincipalMode || (ev.PaxCompartido === 1 || ev.PaxCompartido === true);
          if (isShared) {
            const key = `${groupId}_${day.isoDate}`;
            if (!seenSharedPaxPrint.has(key)) {
              seenSharedPaxPrint.add(key);
              dayTotals.pax += paxVal;
            }
          } else {
            dayTotals.pax += paxVal;
          }

          const foodKey = `${groupId}_${day.isoDate}`;
          const canReceiveFood = !seenFoodPrint.has(foodKey);
          if (canReceiveFood) seenFoodPrint.add(foodKey);

          const svcP = (canReceiveFood && weeklyServices.length > 0)
            ? getServiceCounts(weeklyServices, ev.Idocupacion, day.isoDate)
            : null;
          const evDes = svcP ? svcP.desayunos : (canReceiveFood ? (Number(ev.cant_desayunos) || 0) : 0);
          const evRefAm = svcP ? svcP.refacciones_am : (canReceiveFood ? (Number(ev.cant_refacciones_am) || 0) : 0);
          const evAlm = svcP ? svcP.almuerzos : (canReceiveFood ? (Number(ev.cant_almuerzos) || 0) : 0);
          const evRefPm = svcP ? svcP.refacciones_pm : (canReceiveFood ? (Number(ev.cant_refacciones_pm) || 0) : 0);
          const evCen = svcP ? svcP.cenas : (canReceiveFood ? (Number(ev.cant_cenas) || 0) : 0);
          dayTotals.desayunos += evDes;
          dayTotals.ref_am += evRefAm;
          dayTotals.almuerzos += evAlm;
          dayTotals.ref_pm += evRefPm;
          dayTotals.cenas += evCen;
          const st = statusMap[ev.Estatuscotizacion] || { label: '—', color: 'gray' };
          const alerta = (ev.tiene_alertas == 1 || ev.tiene_alertas === true) ? '⚠' : '';
          tableRows += `<tr>
            <td style="padding:5px 6px;font-size:11px;white-space:nowrap;border-bottom:1px solid #e2e8f0;">${escapeHtml(fmtShort(new Date(ev.displayDate + 'T12:00:00')))}</td>
            <td style="padding:5px 6px;font-size:11px;border-bottom:1px solid #e2e8f0;"><span class="tag tag-${escapeHtml(st.color)}">${escapeHtml(st.label)}</span></td>
            <td style="padding:5px 6px;font-size:11px;font-weight:600;border-bottom:1px solid #e2e8f0;line-height:1.25;">${escapeHtml(ev.Institucion || '—')}</td>
            <td style="padding:5px 6px;font-size:11px;border-bottom:1px solid #e2e8f0;line-height:1.25;">${escapeHtml(ev.Salon || '—')}</td>
            <td style="padding:5px 6px;font-size:11px;white-space:nowrap;border-bottom:1px solid #e2e8f0;">${escapeHtml(fmtTime(ev.HoraI))} - ${escapeHtml(fmtTime(ev.HoraF))}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;font-weight:600;">${paxVal || '—'}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;">${evDes || '—'}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;">${evRefAm || '—'}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;">${evAlm || '—'}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;">${evRefPm || '—'}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;">${evCen || '—'}</td>
            <td style="padding:5px 6px;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;">${alerta}</td>
            <td style="padding:5px 6px;font-size:11px;border-bottom:1px solid #e2e8f0;line-height:1.2;">${escapeHtml(ev.Vendedor || '—')}</td>
          </tr>`;
        }
        weeklyTotalsPrint.pax += dayTotals.pax;
        weeklyTotalsPrint.desayunos += dayTotals.desayunos;
        weeklyTotalsPrint.ref_am += dayTotals.ref_am;
        weeklyTotalsPrint.almuerzos += dayTotals.almuerzos;
        weeklyTotalsPrint.ref_pm += dayTotals.ref_pm;
        weeklyTotalsPrint.cenas += dayTotals.cenas;
        const shortDate = day.events[0]?.displayDate ? new Date(day.events[0].displayDate + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
        tableRows += `<tr style="background:#f8fafc;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
          <td colspan="5" style="font-size:11px;font-weight:700;text-align:right;padding:5px 8px;border-bottom:1px solid #e2e8f0;color:#475569;">Total ${shortDate}</td>
          <td style="font-size:11px;font-weight:800;text-align:center;padding:5px 6px;border-bottom:1px solid #e2e8f0;color:#4f46e5;">${dayTotals.pax}</td>
          <td style="font-size:11px;font-weight:700;text-align:center;padding:5px 6px;border-bottom:1px solid #e2e8f0;color:#475569;">${dayTotals.desayunos}</td>
          <td style="font-size:11px;font-weight:700;text-align:center;padding:5px 6px;border-bottom:1px solid #e2e8f0;color:#475569;">${dayTotals.ref_am}</td>
          <td style="font-size:11px;font-weight:700;text-align:center;padding:5px 6px;border-bottom:1px solid #e2e8f0;color:#475569;">${dayTotals.almuerzos}</td>
          <td style="font-size:11px;font-weight:700;text-align:center;padding:5px 6px;border-bottom:1px solid #e2e8f0;color:#475569;">${dayTotals.ref_pm}</td>
          <td style="font-size:11px;font-weight:700;text-align:center;padding:5px 6px;border-bottom:1px solid #e2e8f0;color:#475569;">${dayTotals.cenas}</td>
          <td colspan="2" style="border-bottom:1px solid #e2e8f0;"></td>
        </tr>`;
      }
    }
    if (weekDays.length > 0) {
      tableRows += `<tr style="background:#e0e7ff;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
        <td colspan="5" style="font-size:11.5px;font-weight:800;text-align:right;padding:6px 8px;border-top:2px solid #6366f1;color:#312e81;">TOTAL SEMANA</td>
        <td style="font-size:12px;font-weight:900;text-align:center;padding:6px 6px;border-top:2px solid #6366f1;color:#4338ca;">${weeklyTotalsPrint.pax}</td>
        <td style="font-size:11.5px;font-weight:800;text-align:center;padding:6px 6px;border-top:2px solid #6366f1;color:#3730a3;">${weeklyTotalsPrint.desayunos}</td>
        <td style="font-size:11.5px;font-weight:800;text-align:center;padding:6px 6px;border-top:2px solid #6366f1;color:#3730a3;">${weeklyTotalsPrint.ref_am}</td>
        <td style="font-size:11.5px;font-weight:800;text-align:center;padding:6px 6px;border-top:2px solid #6366f1;color:#3730a3;">${weeklyTotalsPrint.almuerzos}</td>
        <td style="font-size:11.5px;font-weight:800;text-align:center;padding:6px 6px;border-top:2px solid #6366f1;color:#3730a3;">${weeklyTotalsPrint.ref_pm}</td>
        <td style="font-size:11.5px;font-weight:800;text-align:center;padding:6px 6px;border-top:2px solid #6366f1;color:#3730a3;">${weeklyTotalsPrint.cenas}</td>
        <td colspan="2" style="border-top:2px solid #6366f1;"></td>
      </tr>`;
    }

    return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><title>Ocupación Semanal — ${mesLabel}</title>
<style>
  @page { margin: 10mm 10mm; size: portrait; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 10px 12px; background: #ffffff; }
  .print-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
    padding-bottom: 8px;
    border-bottom: 2.5px solid #4f46e5;
  }
  .print-brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .print-logo-circle {
    width: 44px;
    height: 44px;
    border-radius: 10px;
    background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    padding: 6px;
    box-shadow: 0 2px 8px rgba(99, 102, 241, 0.25);
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .print-logo-img {
    max-width: 32px;
    max-height: 32px;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .print-title-group {
    display: flex;
    flex-direction: column;
  }
  .print-main-title {
    font-family: 'Cinzel', 'Playfair Display', 'Segoe UI', serif;
    font-size: 16px;
    font-weight: 800;
    color: #312e81;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    margin: 0;
    line-height: 1.15;
  }
  .print-sub-title {
    font-size: 9.5px;
    font-weight: 700;
    color: #6366f1;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin: 2px 0 0 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  }
  .print-period-badge {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    text-align: right;
  }
  .print-month-pill {
    background: #f5f3ff;
    border: 1.5px solid #ddd6fe;
    color: #4f46e5;
    font-weight: 800;
    font-size: 12px;
    padding: 3px 12px;
    border-radius: 6px;
    letter-spacing: 0.04em;
    white-space: nowrap;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .print-week-range {
    font-size: 10px;
    font-weight: 600;
    color: #475569;
    margin-top: 3px;
  }
  .print-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
    padding: 7px 12px;
    background: #faf5ff;
    border: 1px solid #e0e7ff;
    border-left: 3.5px solid #6366f1;
    border-radius: 6px;
    font-size: 10.5px;
    color: #475569;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .print-meta strong { color: #1e1b4b; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; table-layout: fixed; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid !important; break-inside: avoid !important; }
  .dia-header { page-break-after: avoid !important; break-after: avoid !important; }
  th, td { word-break: break-word; overflow-wrap: break-word; vertical-align: middle; }
  th {
    background: linear-gradient(135deg, #4f46e5 0%, #4338ca 100%);
    color: #ffffff;
    padding: 7px 5px;
    text-align: left;
    font-weight: 700;
    font-size: 10.5px;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  th:first-child { border-radius: 6px 0 0 0; }
  th:last-child { border-radius: 0 6px 0 0; }
  .tag { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9.5px; font-weight: 700; white-space: nowrap; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .tag-green { background: #dcfce7; color: #16a34a; }
  .tag-fucsia { background: #fdf2f8; color: #d946ef; }
  .tag-gray { background: #f1f5f9; color: #64748b; }
  .tag-purple { background: #f3e8ff; color: #a855f7; }
  tr.sin-eventos td { background: #fafafa; }
  .print-footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #94a3b8; text-align: center; }
</style></head>
<body>
  <div class="print-header">
    <div class="print-brand">
      <div class="print-logo-circle">
        <img src="/logo.png" alt="JDL" class="print-logo-img" onerror="this.src='/Oficial_JDL_acua.png'" />
      </div>
      <div class="print-title-group">
        <h1 class="print-main-title">INFORME DE OCUPACIÓN SEMANAL</h1>
        <p class="print-sub-title">CONTROL OPERATIVO Y SERVICIOS • JARDINES DEL LAGO</p>
      </div>
    </div>
    <div class="print-period-badge">
      <div class="print-month-pill">${mesLabel}</div>
      <div class="print-week-range">${rangoSemanaTexto}</div>
    </div>
  </div>
  <div class="print-meta">
    <span>📅 <strong>Período:</strong> ${escapeHtml(rangoSemanaTexto)}</span>
    <span>👤 <strong>Impreso por:</strong> ${escapeHtml(userName)}</span>
    <span>🕒 <strong>Fecha y hora:</strong> ${escapeHtml(printTimestamp)}</span>
  </div>
  <table>
    <colgroup>
      <col style="width: 78px;" />
      <col style="width: 82px;" />
      <col style="width: 250px;" />
      <col style="width: 130px;" />
      <col style="width: 95px;" />
      <col style="width: 48px;" />
      <col style="width: 42px;" />
      <col style="width: 48px;" />
      <col style="width: 42px;" />
      <col style="width: 48px;" />
      <col style="width: 42px;" />
      <col style="width: 38px;" />
      <col style="width: 145px;" />
    </colgroup>
    <thead><tr>
      <th>Día</th>
      <th>Estado</th>
      <th>Institución</th>
      <th>Salón</th>
      <th>Horario</th>
      <th style="text-align:center;">Pax</th>
      <th style="text-align:center;" title="Cantidad Desayunos">Des.</th>
      <th style="text-align:center;" title="Cantidad Refacciones AM">Ref.AM</th>
      <th style="text-align:center;" title="Cantidad Almuerzos">Alm.</th>
      <th style="text-align:center;" title="Cantidad Refacciones PM">Ref.PM</th>
      <th style="text-align:center;" title="Cantidad Cenas">Cenas</th>
      <th style="text-align:center;">Alertas</th>
      <th>Vendedor</th>
    </tr></thead>
    <tbody>${tableRows}</tbody>
  </table>
  <div class="print-footer">Documento generado por Jardines EMS • ${mesLabel} — ${printTimestamp}</div>
</body></html>`;
  }

export async function exportToPdfDoc({ currentUser, events, selectedDate, setPdfLoading, weeklyServices }) {
    setPdfLoading(true);
    const html = buildPrintHtmlDoc({ currentUser, events, selectedDate, weeklyServices });

    // Crear un contenedor oculto para renderizar el HTML
    const container = document.createElement('div');
    container.style.cssText = 'position:absolute;left:-9999px;top:0;width:1100px;background:#fff;z-index:-1;padding:0;margin:0;';
    container.innerHTML = html;
    document.body.appendChild(container);

    try {
      // Esperar a que se carguen las imágenes
      const imgs = container.querySelectorAll('img');
      await Promise.all(Array.from(imgs).map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise(resolve => { img.onload = resolve; img.onerror = resolve; });
      }));

      const scale = 2;
      const canvas = await html2canvas(container, {
        scale,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        width: 1100,
        logging: false,
      });

      const { default: jsPDF } = await import('jspdf');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageW = pdf.internal.pageSize.getWidth();  // 210 mm
      const pageH = pdf.internal.pageSize.getHeight(); // 297 mm
      const marginMm = 10; // 10 mm de margen uniforme en todos los bordes
      const usableW = pageW - marginMm * 2;  // 190 mm
      const usableH = pageH - marginMm * 2;  // 277 mm

      const mmPerPx = usableW / canvas.width;
      const maxPageCanvasH = usableH / mmPerPx; // altura máxima en px de canvas por hoja

      // Medir coordenadas de elementos sobre el contenedor para cortes limpios entre filas
      const containerRect = container.getBoundingClientRect();
      const cTop = containerRect.top;
      const canvasRatio = canvas.height / containerRect.height;

      // Medir thead para poder repetirlo en páginas 2+
      const theadEl = container.querySelector('thead');
      let theadTop = 0;
      let theadBottom = 0;
      let theadH = 0;
      if (theadEl) {
        const thRect = theadEl.getBoundingClientRect();
        theadTop = Math.max(0, Math.round((thRect.top - cTop) * canvasRatio));
        theadBottom = Math.min(canvas.height, Math.round((thRect.bottom - cTop) * canvasRatio));
        theadH = theadBottom - theadTop;
      }

      // Medir cada fila (tr) de tbody
      const trEls = Array.from(container.querySelectorAll('tbody tr'));
      const rowBounds = trEls.map(tr => {
        const r = tr.getBoundingClientRect();
        return {
          isDayHeader: tr.classList.contains('dia-header'),
          top: Math.round((r.top - cTop) * canvasRatio),
          bottom: Math.round((r.bottom - cTop) * canvasRatio),
          height: Math.round(r.height * canvasRatio),
        };
      }).filter(r => r.height > 0);

      let isFirstPage = true;
      let currentRowIdx = 0;

      if (rowBounds.length === 0) {
        const imgData = canvas.toDataURL('image/png');
        const sliceH = Math.min(canvas.height, maxPageCanvasH);
        pdf.addImage(imgData, 'PNG', marginMm, marginMm, usableW, sliceH * mmPerPx);
      } else {
        while (currentRowIdx < rowBounds.length) {
          if (!isFirstPage) {
            pdf.addPage();
          }

          if (isFirstPage) {
            // Página 1: incluye el encabezado institucional, metadata, thead y las primeras filas
            const startCanvasY = 0;
            let endRowIdx = currentRowIdx;

            while (endRowIdx < rowBounds.length) {
              const nextRow = rowBounds[endRowIdx];
              if (nextRow.bottom - startCanvasY > maxPageCanvasH) {
                break;
              }
              endRowIdx++;
            }

            // Si no cupo ninguna fila (caso extremo), forzar al menos la primera
            if (endRowIdx <= currentRowIdx) {
              endRowIdx = currentRowIdx + 1;
            } else if (endRowIdx < rowBounds.length) {
              // Si la última fila que cabe es un título de día (dia-header), moverlo a la página siguiente
              if (rowBounds[endRowIdx - 1]?.isDayHeader && (endRowIdx - 1 > currentRowIdx)) {
                endRowIdx--;
              }
            }

            const isLastBatch = (endRowIdx >= rowBounds.length);
            const cutY = isLastBatch ? canvas.height : rowBounds[endRowIdx - 1].bottom;
            const sliceH = cutY - startCanvasY;

            const pageCanvas = document.createElement('canvas');
            pageCanvas.width = canvas.width;
            pageCanvas.height = sliceH;
            const ctx = pageCanvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
            ctx.drawImage(canvas, 0, startCanvasY, canvas.width, sliceH, 0, 0, pageCanvas.width, sliceH);

            const imgData = pageCanvas.toDataURL('image/png');
            pdf.addImage(imgData, 'PNG', marginMm, marginMm, usableW, sliceH * mmPerPx);

            currentRowIdx = endRowIdx;
            isFirstPage = false;
          } else {
            // Páginas 2+: repetimos thead arriba y continuamos con las siguientes filas
            const availCanvasH = maxPageCanvasH - theadH;
            const startRowTop = (currentRowIdx > 0) ? rowBounds[currentRowIdx - 1].bottom : rowBounds[currentRowIdx].top;

            let endRowIdx = currentRowIdx;
            while (endRowIdx < rowBounds.length) {
              const nextRow = rowBounds[endRowIdx];
              if (nextRow.bottom - startRowTop > availCanvasH) {
                break;
              }
              endRowIdx++;
            }

            if (endRowIdx <= currentRowIdx) {
              endRowIdx = currentRowIdx + 1;
            } else if (endRowIdx < rowBounds.length) {
              if (rowBounds[endRowIdx - 1]?.isDayHeader && (endRowIdx - 1 > currentRowIdx)) {
                endRowIdx--;
              }
            }

            const isLastBatch = (endRowIdx >= rowBounds.length);
            const cutY = isLastBatch ? canvas.height : rowBounds[endRowIdx - 1].bottom;
            const dataH = cutY - startRowTop;
            const totalSliceH = theadH + dataH;

            const pageCanvas = document.createElement('canvas');
            pageCanvas.width = canvas.width;
            pageCanvas.height = totalSliceH;
            const ctx = pageCanvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

            // 1. Dibujar thead arriba
            if (theadH > 0) {
              ctx.drawImage(canvas, 0, theadTop, canvas.width, theadH, 0, 0, canvas.width, theadH);
            }

            // 2. Dibujar las filas de datos debajo del thead
            ctx.drawImage(canvas, 0, startRowTop, canvas.width, dataH, 0, theadH, canvas.width, dataH);

            const imgData = pageCanvas.toDataURL('image/png');
            pdf.addImage(imgData, 'PNG', marginMm, marginMm, usableW, totalSliceH * mmPerPx);

            currentRowIdx = endRowIdx;
          }
        }
      }

      const filename = `ocupacion-semana-${selectedDate}.pdf`;
      pdf.save(filename);
    } catch (err) {
      console.error('Error generando PDF:', err);
    } finally {
      if (document.body.contains(container)) {
        document.body.removeChild(container);
      }
      setPdfLoading(false);
    }
  }
