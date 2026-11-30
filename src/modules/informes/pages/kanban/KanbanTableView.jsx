import { IconDownload, IconFileText, IconPrinter } from '../../components/Icons.jsx';
import { createPortal } from 'react-dom';
import { fmtTime, getDayLabelFull, getEventGroupId, getServiceCounts, statusMap } from './kanbanUtils';
import MobileTablaCard from './MobileTablaCard';

export default function KanbanTableView({ currentCol, dayEvents, dayPax, error, eventoResaltado, expandedRows, exportToExcel, exportToPdf, filteredDays, handlePrint, isMobileView, loading, navigate, pdfLoading, setExpandedRows, viewMode, weekMeta, weeklyServices }) {
  return (
    <>
      {!loading && !error && viewMode === 'tabla' && (
        isMobileView ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', paddingBottom: '95px' }}>
            {/* Header del Día Seleccionado: Programación del día + Eventos + Pax */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 2px',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '2px',
            }}>
              <div>
                <div style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#64748b',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                }}>
                  PROGRAMACIÓN DEL DÍA
                </div>
                <div style={{
                  fontSize: '16px',
                  fontWeight: 800,
                  color: '#0f172a',
                  letterSpacing: '-0.01em',
                  marginTop: '1px',
                }}>
                  {getDayLabelFull(currentCol?.isoDate)}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{
                  background: '#ecfdf5',
                  color: '#059669',
                  border: '1px solid #a7f3d0',
                  borderRadius: '999px',
                  padding: '3px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}>
                  <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#059669' }} />
                  {currentCol?.items.length || 0} Eventos
                </span>

                <span style={{
                  background: '#eef2ff',
                  color: '#4f46e5',
                  border: '1px solid #c7d2fe',
                  borderRadius: '999px',
                  padding: '3px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                }}>
                  {dayPax}+ Pax
                </span>
              </div>
            </div>

            {/* ─── BARRA INFERIOR DE ACCIONES EN MÓVIL (PORTAL AL BODY) ─── */}
            {typeof document !== 'undefined' && createPortal(
              <div
                className="iv-mobile-bottom-bar kanban-mobile-bottom-bar no-print"
                style={{
                  position: 'fixed',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  width: '100%',
                  maxWidth: '100%',
                  zIndex: 99995,
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-around',
                  gap: '8px',
                  background: 'rgba(255, 255, 255, 0.97)',
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                  borderTop: '1px solid rgba(226, 232, 240, 0.95)',
                  boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.12)',
                  paddingTop: '6px',
                  paddingBottom: 'max(14px, env(safe-area-inset-bottom, 14px))',
                  paddingLeft: 'max(12px, env(safe-area-inset-left, 12px))',
                  paddingRight: 'max(12px, env(safe-area-inset-right, 12px))',
                  boxSizing: 'border-box',
                  transform: 'translateZ(0)',
                  WebkitTransform: 'translateZ(0)',
                  willChange: 'transform',
                }}
              >
                {/* 1. Descargar PDF */}
                <button
                  type="button"
                  onClick={exportToPdf}
                  disabled={pdfLoading}
                  className="iv-mob-btn iv-mob-btn-pdf"
                  title="Descargar PDF"
                  style={{
                    flex: '1 1 0',
                    minWidth: 0,
                    height: '42px',
                    borderRadius: '10px',
                    border: '1px solid rgba(79, 70, 229, 0.25)',
                    background: 'rgba(79, 70, 229, 0.08)',
                    color: '#4338ca',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '2px',
                    cursor: pdfLoading ? 'wait' : 'pointer',
                    padding: '2px 0',
                    opacity: pdfLoading ? 0.7 : 1,
                    touchAction: 'manipulation',
                  }}
                >
                  <IconFileText size={17} color="#4338ca" strokeWidth={2.2} />
                  <span className="iv-mob-label" style={{ color: '#4338ca', fontWeight: 700 }}>
                    {pdfLoading ? 'PDF...' : 'Descargar PDF'}
                  </span>
                </button>

                {/* 2. Exportar Excel */}
                <button
                  type="button"
                  onClick={exportToExcel}
                  className="iv-mob-btn"
                  title="Exportar Excel"
                  style={{
                    flex: '1 1 0',
                    minWidth: 0,
                    height: '42px',
                    borderRadius: '10px',
                    border: '1px solid rgba(5, 150, 105, 0.25)',
                    background: 'rgba(5, 150, 105, 0.08)',
                    color: '#065f46',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '2px',
                    cursor: 'pointer',
                    padding: '2px 0',
                    touchAction: 'manipulation',
                  }}
                >
                  <IconDownload size={17} color="#065f46" strokeWidth={2.2} />
                  <span className="iv-mob-label" style={{ color: '#065f46', fontWeight: 700 }}>
                    Exportar Excel
                  </span>
                </button>

                {/* 3. Imprimir */}
                <button
                  type="button"
                  onClick={handlePrint}
                  className="iv-mob-btn iv-mob-btn-print"
                  title="Imprimir"
                  style={{
                    flex: '1 1 0',
                    minWidth: 0,
                    height: '42px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                    color: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '2px',
                    cursor: 'pointer',
                    padding: '2px 0',
                    boxShadow: '0 2px 8px rgba(99, 102, 241, 0.35)',
                    touchAction: 'manipulation',
                  }}
                >
                  <IconPrinter size={17} color="#ffffff" strokeWidth={2.2} />
                  <span className="iv-mob-label" style={{ color: '#ffffff', fontWeight: 700 }}>
                    Imprimir
                  </span>
                </button>
              </div>,
              document.body
            )}

            {/* Lista de Tarjetas Estilo Referencia para Lista/Tabla en Móvil */}
            {dayEvents.length === 0 ? (
              <div style={{
                textAlign: 'center',
                color: '#64748b',
                padding: '40px 20px',
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px dashed #cbd5e1',
                margin: '8px 0',
              }}>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#475569' }}>
                  Sin eventos programados este día
                </div>
                <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '4px' }}>
                  Selecciona otro día en el carrusel para ver sus eventos
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {dayEvents.map(event => (
                  <MobileTablaCard
                    key={`${event.Idocupacion}-${event.displayDate}`}
                    event={event}
                    dayNum={currentCol?.isoDate?.split('-')[2] || ''}
                    dayIso={currentCol?.isoDate}
                    highlighted={eventoResaltado === String(event.Idocupacion)}
                    navigate={navigate}
                    weeklyServices={weeklyServices}
                  />
                ))}
              </div>
            )}

            {/* Resumen y Totales del Día en Móvil */}
            {dayEvents.length > 0 && (
              <div style={{
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.06) 0%, rgba(79, 70, 229, 0.02) 100%)',
                border: '1px solid #e0e7ff',
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                marginTop: '4px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#3730a3', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Total Día {currentCol?.isoDate?.split('-')[2]}
                  </span>
                  <span style={{ fontSize: '14px', fontWeight: 900, color: '#4338ca' }}>
                    {dayPax} PAX
                  </span>
                </div>
                {/* Desglose de Alimentos del Día si existen */}
                {(() => {
                  let totalDes = 0, totalRefAm = 0, totalAlm = 0, totalRefPm = 0, totalCen = 0;
                  dayEvents.forEach(ev => {
                    const sc = (weeklyServices && weeklyServices.length > 0)
                      ? getServiceCounts(weeklyServices, ev.Idocupacion, currentCol?.isoDate)
                      : null;
                    totalDes += sc ? (Number(sc.desayunos) || 0) : (Number(ev.cant_desayunos) || 0);
                    totalRefAm += sc ? (Number(sc.refacciones_am || sc.ref_am) || 0) : (Number(ev.cant_refacciones_am) || 0);
                    totalAlm += sc ? (Number(sc.almuerzos) || 0) : (Number(ev.cant_almuerzos) || 0);
                    totalRefPm += sc ? (Number(sc.refacciones_pm || sc.ref_pm) || 0) : (Number(ev.cant_refacciones_pm) || 0);
                    totalCen += sc ? (Number(sc.cenas) || 0) : (Number(ev.cant_cenas) || 0);
                  });
                  const hasDayFood = (totalDes > 0 || totalRefAm > 0 || totalAlm > 0 || totalRefPm > 0 || totalCen > 0);
                  if (!hasDayFood) return null;
                  return (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '4px', borderTop: '1px dashed #c7d2fe' }}>
                      {totalDes > 0 ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', padding: '2px 6px', borderRadius: '5px' }}>🍳 {totalDes} Desayunos</span> : null}
                      {totalRefAm > 0 ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '2px 6px', borderRadius: '5px' }}>☕ {totalRefAm} Ref.AM</span> : null}
                      {totalAlm > 0 ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#047857', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '2px 6px', borderRadius: '5px' }}>🍽️ {totalAlm} Almuerzos</span> : null}
                      {totalRefPm > 0 ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#7c3aed', background: '#faf5ff', border: '1px solid #e9d5ff', padding: '2px 6px', borderRadius: '5px' }}>🍪 {totalRefPm} Ref.PM</span> : null}
                      {totalCen > 0 ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#be123c', background: '#fff1f2', border: '1px solid #fecdd3', padding: '2px 6px', borderRadius: '5px' }}>🍲 {totalCen} Cenas</span> : null}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        ) : (
          <div className="tabla-eventos-container">
          <div className="tabla-header-banner" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '0.75rem 1.2rem',
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(79, 70, 229, 0.03) 100%)',
            border: '1px solid #e0e7ff',
            borderLeft: '4px solid #6366f1',
            borderRadius: '10px',
            marginBottom: '0.75rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(99, 102, 241, 0.25)',
                padding: '4px',
                flexShrink: 0
              }}>
                <img src="/logo.png" alt="JDL" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#312e81', letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                  Control de Ocupación Semanal
                </h2>
                <p style={{ margin: '1px 0 0', fontSize: '0.72rem', color: '#6366f1', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  JARDINES DEL LAGO • VISTA TABULAR DE EVENTOS
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{
                background: '#f5f3ff',
                border: '1.5px solid #ddd6fe',
                color: '#4f46e5',
                fontWeight: 800,
                fontSize: '0.8rem',
                padding: '0.25rem 0.75rem',
                borderRadius: '6px',
                letterSpacing: '0.04em'
              }}>
                {weekMeta.mesLabel}
              </span>
              <span style={{
                background: '#ffffff',
                border: '1px solid #c7d2fe',
                color: '#3730a3',
                fontWeight: 700,
                fontSize: '0.8rem',
                padding: '0.25rem 0.75rem',
                borderRadius: '6px'
              }}>
                {weekMeta.rangoSemana}
              </span>
            </div>
          </div>
          <div className="tabla-eventos-wrapper">
          <table className="tabla-eventos"><thead><tr>
                <th className="col-dia">Día</th>
                <th className="col-estado">Estado</th>
                <th className="col-inst">Institución</th>
                <th className="col-salon">Salón</th>
                <th className="col-horario">Horario</th>
                <th className="col-pax">Pax</th>
                <th className="col-food" title="Cantidad Desayunos">Des.</th>
                <th className="col-food" title="Cantidad Refacciones AM">Ref. AM</th>
                <th className="col-food" title="Cantidad Almuerzos">Alm.</th>
                <th className="col-food" title="Cantidad Refacciones PM">Ref. PM</th>
                <th className="col-food" title="Cantidad Cenas">Cenas</th>
                <th className="col-alertas">Alertas</th>
                <th className="col-vendedor">Vendedor</th>
              </tr></thead><tbody>
              {filteredDays.length === 0 ? (
                <tr>
                <td colSpan={13} style={{textAlign:'center',padding:'2rem',color:'var(--text-muted)'}}>
                  {isMobileView && viewMode === 'tabla' ? 'Sin eventos este día' : 'No hay eventos esta semana'}
                </td>
                </tr>
              ) : (() => {
                let weeklyTotals = { pax: 0, desayunos: 0, ref_am: 0, almuerzos: 0, ref_pm: 0, cenas: 0 };
                return filteredDays.flatMap((day) => {
                  const rows = [];
                  rows.push(
                    <tr key={day.isoDate} className="tabla-dia-header">
                      <td colSpan={13}><div className="tabla-dia-inner">
                        <span className="tabla-dia-label">{day.label}</span>
                      </div></td>
                    </tr>
                  );
                  if (day.events.length === 0) {
                    rows.push(
                      <tr key={`${day.isoDate}-empty`}>
                        <td style={{fontSize:'0.75rem',color:'var(--text-muted)'}}>{isMobileView ? day.isoDate.slice(8) : day.shortDate}</td>
                        <td colSpan={12} style={{color:'var(--text-muted)',fontSize:'0.82rem',textAlign:'center'}}>
                          {isMobileView ? 'Sin eventos' : 'Sin eventos este día'}
                        </td>
                      </tr>
                    );
                  } else {
                    const dayTotals = { pax: 0, desayunos: 0, ref_am: 0, almuerzos: 0, ref_pm: 0, cenas: 0 };
                    const seenSharedPaxTable = new Set();
                    const seenFoodTable = new Set();
                    day.events.forEach((ev, ei) => {
                      const paxVal = Number(ev.Pax) || 0;
                      const groupId = getEventGroupId(ev.Idocupacion);
                      const isPrincipalMode = (ev.PaxCompartido === 2 || ev.PaxCompartido === 'principal');
                      const isShared = isPrincipalMode || (ev.PaxCompartido === 1 || ev.PaxCompartido === true);
                      if (isShared) {
                        const key = `${groupId}_${day.isoDate}`;
                        if (!seenSharedPaxTable.has(key)) {
                          seenSharedPaxTable.add(key);
                          dayTotals.pax += paxVal;
                        }
                      } else {
                        dayTotals.pax += paxVal;
                      }

                      const rowId = `${day.isoDate}-${ev.Idocupacion}-${ei}`;
                      const isExpanded = expandedRows.has(rowId);
                      const st = statusMap[ev.Estatuscotizacion] || { label: 'Desconocido', color: 'gray' };
                      const sCounts = getServiceCounts(weeklyServices, ev.Idocupacion, day.isoDate);
                      let dVal, raVal, aVal, rpVal, cVal;
                      if (sCounts) {
                        dVal = Number(sCounts.desayunos) || 0;
                        raVal = Number(sCounts.refacciones_am ?? sCounts.ref_am) || 0;
                        aVal = Number(sCounts.almuerzos) || 0;
                        rpVal = Number(sCounts.refacciones_pm ?? sCounts.ref_pm) || 0;
                        cVal = Number(sCounts.cenas) || 0;
                      } else {
                        dVal = Number(ev.cant_desayunos) || 0;
                        raVal = Number(ev.cant_refacciones_am) || 0;
                        aVal = Number(ev.cant_almuerzos) || 0;
                        rpVal = Number(ev.cant_refacciones_pm) || 0;
                        cVal = Number(ev.cant_cenas) || 0;
                      }
                      if (isShared) {
                        const foodKey = `${groupId}_${day.isoDate}`;
                        if (!seenFoodTable.has(foodKey)) {
                          seenFoodTable.add(foodKey);
                          dayTotals.desayunos += Number(dVal) || 0;
                          dayTotals.ref_am += Number(raVal) || 0;
                          dayTotals.almuerzos += Number(aVal) || 0;
                          dayTotals.ref_pm += Number(rpVal) || 0;
                          dayTotals.cenas += Number(cVal) || 0;
                        }
                      } else {
                        dayTotals.desayunos += Number(dVal) || 0;
                        dayTotals.ref_am += Number(raVal) || 0;
                        dayTotals.almuerzos += Number(aVal) || 0;
                        dayTotals.ref_pm += Number(rpVal) || 0;
                        dayTotals.cenas += Number(cVal) || 0;
                      }
                      const hasAlerts = ev.tiene_alertas == 1 || ev.tiene_alertas === true;
                      rows.push(
                        <tr
                          key={rowId}
                          onClick={() => {
                            if (isMobileView) {
                              setExpandedRows((prev) => {
                                const next = new Set(prev);
                                if (next.has(rowId)) next.delete(rowId);
                                else next.add(rowId);
                                return next;
                              });
                            }
                          }}
                          style={{
                            cursor: isMobileView ? 'pointer' : 'default',
                            background: isExpanded ? 'var(--surface-2, #f8fafc)' : 'transparent',
                          }}
                        >
                          <td className="col-dia">{isMobileView ? day.isoDate.slice(8) : day.shortDate}</td>
                          <td className="col-estado">
                            <span className={`event-tag event-tag-${st.color}`} style={{fontSize:'0.65rem',padding:'0.15rem 0.4rem'}}>
                              {st.label}
                            </span>
                          </td>
                          <td className="col-inst" style={{fontWeight:600}} title={ev.Institucion || ev.NombreEvento || '—'}>
                            {ev.Institucion || ev.NombreEvento || '—'}
                          </td>
                          <td className="col-salon" title={ev.Salon || '—'}>{ev.Salon || '—'}</td>
                          <td className="col-horario">{fmtTime(ev.HoraI)} - {fmtTime(ev.HoraF)}</td>
                          <td className="col-pax" style={{fontWeight:700}}>{ev.Pax || 0}</td>
                          <td className="col-food">{dVal || 0}</td>
                          <td className="col-food">{raVal || 0}</td>
                          <td className="col-food">{aVal || 0}</td>
                          <td className="col-food">{rpVal || 0}</td>
                          <td className="col-food">{cVal || 0}</td>
                          <td className="col-alertas" style={{textAlign:'center'}}>
                            {hasAlerts ? <span className="event-tag event-tag-warning" style={{fontSize:'0.65rem',padding:'0.1rem 0.35rem'}}>⚠️ Alertas</span> : '—'}
                          </td>
                          <td className="col-vendedor" title={ev.Vendedor || '—'}>{ev.Vendedor || '—'}</td>
                        </tr>
                      );
                      if (isExpanded) {
                        rows.push(
                          <tr key={`${rowId}-detail`} className="tabla-detail-row">
                            <td colSpan={13}>
                              <div className="tabla-detail-content">
                                <div className="detail-section">
                                  <span className="detail-label">Fecha</span>
                                  <div className="detail-info-row">
                                    <span>{new Date(day.isoDate + 'T12:00:00').toLocaleDateString('es-ES', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}</span>
                                    <span>{fmtTime(ev.HoraI)} - {fmtTime(ev.HoraF)}</span>
                                  </div>
                                </div>
                                <div className="detail-section">
                                  <span className="detail-label">Estado</span>
                                  <div className="detail-info-row">
                                    <span className={`event-tag event-tag-${st.color}`} style={{fontSize:'0.6rem',padding:'0.1rem 0.35rem'}}>{st.label}</span>
                                    <span>Salón: {ev.Salon || '—'}</span>
                                  </div>
                                </div>
                                <div className="detail-section">
                                  <span className="detail-label">Alimentos</span>
                                  <div className="detail-food-grid">
                                    <span className="detail-food-item"><span className="food-title">Des.</span> {dVal || 0}</span>
                                    <span className="detail-food-item"><span className="food-title">Ref.AM</span> {raVal || 0}</span>
                                    <span className="detail-food-item"><span className="food-title">Alm.</span> {aVal || 0}</span>
                                    <span className="detail-food-item"><span className="food-title">Ref.PM</span> {rpVal || 0}</span>
                                    <span className="detail-food-item"><span className="food-title">Cenas</span> {cVal || 0}</span>
                                  </div>
                                </div>
                                <div className="detail-section">
                                  <span className="detail-label">Información</span>
                                  <div className="detail-info-row">
                                    <span>Vendedor: {ev.Vendedor || '—'}</span>
                                    {hasAlerts && <span className="event-tag event-tag-warning" style={{fontSize:'0.55rem',padding:'0.08rem 0.25rem'}}>⚠️ Alertas</span>}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      }
                    });
                    weeklyTotals.pax += dayTotals.pax;
                    weeklyTotals.desayunos += dayTotals.desayunos;
                    weeklyTotals.ref_am += dayTotals.ref_am;
                    weeklyTotals.almuerzos += dayTotals.almuerzos;
                    weeklyTotals.ref_pm += dayTotals.ref_pm;
                    weeklyTotals.cenas += dayTotals.cenas;
                    rows.push(
                      <tr key={`${day.isoDate}-total`} className="tabla-total-row" style={{background:'var(--surface-2, #f1f5f9)'}}>
                        <td colSpan={5} className="col-dia col-estado col-inst col-salon col-horario" style={{fontSize:'0.72rem',fontWeight:700,textAlign:'right',padding:'4px 12px',borderBottom:'1px solid var(--border)',color:'#475569'}}>
                          {isMobileView ? 'Total' : `Total ${day.shortDate}`}
                        </td>
                        <td className="col-pax" style={{fontSize:'0.75rem',fontWeight:800,textAlign:'center',padding:'4px 8px',borderBottom:'1px solid var(--border)',color:'#4f46e5'}}>
                          {dayTotals.pax}
                        </td>
                        <td className="col-food" style={{fontSize:'0.72rem',fontWeight:700,textAlign:'center',padding:'4px 8px',borderBottom:'1px solid var(--border)',color:'#475569'}}>{dayTotals.desayunos}</td>
                        <td className="col-food" style={{fontSize:'0.72rem',fontWeight:700,textAlign:'center',padding:'4px 8px',borderBottom:'1px solid var(--border)',color:'#475569'}}>{dayTotals.ref_am}</td>
                        <td className="col-food" style={{fontSize:'0.72rem',fontWeight:700,textAlign:'center',padding:'4px 8px',borderBottom:'1px solid var(--border)',color:'#475569'}}>{dayTotals.almuerzos}</td>
                        <td className="col-food" style={{fontSize:'0.72rem',fontWeight:700,textAlign:'center',padding:'4px 8px',borderBottom:'1px solid var(--border)',color:'#475569'}}>{dayTotals.ref_pm}</td>
                        <td className="col-food" style={{fontSize:'0.72rem',fontWeight:700,textAlign:'center',padding:'4px 8px',borderBottom:'1px solid var(--border)',color:'#475569'}}>{dayTotals.cenas}</td>
                        <td colSpan={2} className="col-alertas col-vendedor" style={{borderBottom:'1px solid var(--border)'}}></td>
                      </tr>
                    );
                  }
                  return rows;
                }).concat(
                  filteredDays.length > 0 && !(isMobileView && viewMode === 'tabla') ? (
                    <tr key="semana-total" style={{background:'linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(79, 70, 229, 0.06) 100%)'}}>
                      <td colSpan={5} style={{fontSize:'0.78rem',fontWeight:800,textAlign:'right',padding:'6px 12px',borderTop:'2px solid #6366f1',color:'#3730a3',letterSpacing:'0.03em'}}>
                        TOTAL SEMANA
                      </td>
                      <td style={{fontSize:'0.82rem',fontWeight:900,textAlign:'center',padding:'6px 8px',borderTop:'2px solid #6366f1',color:'#4338ca'}}>
                        {weeklyTotals.pax}
                      </td>
                      <td style={{fontSize:'0.75rem',fontWeight:800,textAlign:'center',padding:'6px 8px',borderTop:'2px solid #6366f1',color:'#3730a3'}}>{weeklyTotals.desayunos}</td>
                      <td style={{fontSize:'0.75rem',fontWeight:800,textAlign:'center',padding:'6px 8px',borderTop:'2px solid #6366f1',color:'#3730a3'}}>{weeklyTotals.ref_am}</td>
                      <td style={{fontSize:'0.75rem',fontWeight:800,textAlign:'center',padding:'6px 8px',borderTop:'2px solid #6366f1',color:'#3730a3'}}>{weeklyTotals.almuerzos}</td>
                      <td style={{fontSize:'0.75rem',fontWeight:800,textAlign:'center',padding:'6px 8px',borderTop:'2px solid #6366f1',color:'#3730a3'}}>{weeklyTotals.ref_pm}</td>
                      <td style={{fontSize:'0.75rem',fontWeight:800,textAlign:'center',padding:'6px 8px',borderTop:'2px solid #6366f1',color:'#3730a3'}}>{weeklyTotals.cenas}</td>
                      <td colSpan={2} style={{borderTop:'2px solid #6366f1'}}></td>
                    </tr>
                  ) : null
                );
              })()}
            </tbody></table>
          </div>
        </div>
        )
      )}
    </>
  );
}
