import { useState, useMemo, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import { loadState } from '../../services/stateService';
import ReportInfo from './components/ReportInfo';
import MobileCollapsibleFilters from './components/MobileCollapsibleFilters';
import { RATING_SCORE_MAP } from './satisfaccion/satisfaccionUtils';
import { AlertConfigModal, CustomerCommentsModal, SingleEventInspectionView } from './satisfaccion/SatisfaccionViewsAndCharts';
import { exportSatisfaccionExcel, exportSatisfaccionPdf } from './satisfaccion/satisfaccionExport';
import SatisfaccionTabContent from './satisfaccion/SatisfaccionTabContent';

// Cache ligero en memoria para reapertura instantánea (stale-while-revalidate)
let satisfaccionCache = null;


// ─── Helper: Generar PDF individual por evento ───

// ─── Componente Principal: ReportsSatisfaccion ───
export default function ReportsSatisfaccion({ onClose }) {
  const { events } = useOutletContext();

  // Estados de filtro y navegación
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [viewTab, setViewTab] = useState('satisfaccion'); // 'satisfaccion' | 'operativa'
  const [selectedTplId, setSelectedTplId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventId, setSelectedEventId] = useState('');

  // Modales
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [selectedEventForComments, setSelectedEventForComments] = useState(null);

  // Alertas configuradas en localStorage
  const [alertConfig, setAlertConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('crm_satisfaction_alerts');
      return saved ? JSON.parse(saved) : { minScore: 8.5, emailAlerts: true, criticalIncidents: true, notifyTo: 'calidad@jardinesdellago.com' };
    } catch {
      return { minScore: 8.5, emailAlerts: true, criticalIncidents: true, notifyTo: 'calidad@jardinesdellago.com' };
    }
  });

  // Datos del backend (endpoint ligero dedicado + caché instantánea en memoria)
  const [checklists, setChecklists] = useState(() => satisfaccionCache?.checklists || {});
  const [templates, setTemplates] = useState(() => satisfaccionCache?.templates || []);
  const [loading, setLoading] = useState(() => !satisfaccionCache);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let nextChecklists = {};
        let nextTemplates = [];
        try {
          const data = await api.get('/api/reportes/satisfaccion-data');
          nextChecklists = (data?.eventChecklists && typeof data.eventChecklists === 'object') ? data.eventChecklists : {};
          nextTemplates = Array.isArray(data?.checklistTemplates) ? data.checklistTemplates : [];
        } catch (_endpointErr) {
          const state = await loadState({ cacheBust: false });
          nextChecklists = (state?.eventChecklists && typeof state.eventChecklists === 'object') ? state.eventChecklists : {};
          nextTemplates = Array.isArray(state?.checklistTemplates) ? state.checklistTemplates : [];
        }
        if (cancelled) return;
        satisfaccionCache = { checklists: nextChecklists, templates: nextTemplates, updatedAt: Date.now() };
        setChecklists(nextChecklists);
        setTemplates(nextTemplates);
      } catch (err) {
        console.error('Error cargando checklists de satisfacción:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Índices O(1) para evitar escaneos cuadráticos O(C * E) sobre todos los eventos/plantillas
  const eventsById = useMemo(() => {
    const map = new Map();
    if (Array.isArray(events)) {
      for (const e of events) map.set(String(e.id), e);
    }
    return map;
  }, [events]);

  const templatesById = useMemo(() => {
    const map = new Map();
    for (const t of (templates || [])) map.set(String(t.id), t);
    return map;
  }, [templates]);

  // ── Cálculo de Satisfacción (Tab: Satisfacción) ──
  const rawSatisfactionData = useMemo(() => {
    if (loading || !events) return [];

    const results = [];
    for (const [evtId, chk] of Object.entries(checklists)) {
      const ev = eventsById.get(evtId);
      if (!ev) continue;
      const date = ev.date || ev.eventDate || '';
      if (date < fromDate || date > toDate) continue;

      const evTplIds = (Array.isArray(chk?.evaluacion?.templateIds) ? chk.evaluacion.templateIds
        : (chk?.evaluacion?.templateId ? [chk.evaluacion.templateId] : [])
      ).map(id => String(id));

      if (selectedTplId && !evTplIds.includes(selectedTplId)) continue;

      const items = Array.isArray(chk?.evaluacion?.items)
        ? chk.evaluacion.items
        : (Array.isArray(chk?.items) ? chk.items.filter(i => i.sectionType === 'evaluacion') : []);

      let notApplicableCount = 0;
      let unratedCount = 0;
      let totalScore = 0;
      const dist = { muy_malo: 0, malo: 0, regular: 0, bueno: 0, excelente: 0 };
      const commentsList = [];
      const mappedItems = [];

      for (const i of items) {
        const rating = i.rating;
        if (rating === 'no_aplica') {
          notApplicableCount++;
          continue;
        }
        if (rating === null || rating === undefined) {
          unratedCount++;
          continue;
        }
        const score = RATING_SCORE_MAP[rating] || 0;
        totalScore += score;
        if (dist[rating] !== undefined) dist[rating]++;
        const sectionName = i.sectionName || 'General';
        const comment = (i.comment || i.comentario || '').trim();
        if (comment.length > 0) {
          commentsList.push({ text: comment, rating, section: sectionName, itemText: i.text });
        }
        mappedItems.push({ text: i.text, sectionName, rating, score, comment });
      }

      if (mappedItems.length === 0) continue;

      const avg = totalScore / mappedItems.length;
      const evTplNames = evTplIds.map(id => templatesById.get(id)?.name || `Plantilla #${id}`);

      results.push({
        eventId: evtId,
        eventName: ev.eventName || ev.client || ev.name || 'Evento',
        client: ev.client || ev.institucion || ev.companyName || '',
        date,
        salon: ev.salon || 'Salón Principal',
        status: ev.status || 'Confirmado',
        avg,
        total: mappedItems.length,
        notApplicableCount,
        unratedCount,
        distribution: dist,
        templateIds: evTplIds,
        templateNames: evTplNames,
        comments: commentsList,
        items: mappedItems,
      });
    }

    return results.sort((a, b) => b.date.localeCompare(a.date));
  }, [checklists, events, eventsById, templatesById, fromDate, toDate, loading, selectedTplId]);

  // Filtrado reactivo en vivo por texto de búsqueda
  const satisfactionData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawSatisfactionData;
    return rawSatisfactionData.filter(ev => {
      const matchHeader = (ev.eventName || '').toLowerCase().includes(q)
        || (ev.client || '').toLowerCase().includes(q)
        || (ev.salon || '').toLowerCase().includes(q);
      if (matchHeader) return true;
      const matchItem = ev.items.some(it =>
        (it.text || '').toLowerCase().includes(q)
        || (it.sectionName || '').toLowerCase().includes(q)
        || (it.comment || '').toLowerCase().includes(q)
      );
      return matchItem;
    });
  }, [rawSatisfactionData, searchQuery]);

  // ── Cálculo de Operativa (Tab: Operativa) ──
  const rawOperativaData = useMemo(() => {
    if (loading || !events) return [];
    const results = [];
    for (const [evtId, chk] of Object.entries(checklists)) {
      const ev = eventsById.get(evtId);
      if (!ev) continue;
      const date = ev.date || ev.eventDate || '';
      if (date < fromDate || date > toDate) continue;

      const opTplIds = (Array.isArray(chk?.operativa?.templateIds) ? chk.operativa.templateIds
        : (chk?.operativa?.templateId ? [chk.operativa.templateId] : [])
      ).map(id => String(id));

      if (selectedTplId && !opTplIds.includes(selectedTplId)) continue;

      const items = Array.isArray(chk?.operativa?.items) ? chk.operativa.items : [];
      if (items.length === 0) continue;

      const dist = { pendiente: 0, en_proceso: 0, cumplido: 0, no_aplica: 0 };
      const commentsList = [];
      const mappedItems = [];
      for (const i of items) {
        const st = i.status || 'pendiente';
        if (dist[i.status] !== undefined) dist[i.status]++;
        const sectionName = i.sectionName || 'General';
        const comment = (i.comment || i.comentario || '').trim();
        if (comment.length > 0) {
          commentsList.push({ text: comment, status: i.status, section: i.sectionName || 'Operativa', itemText: i.text });
        }
        mappedItems.push({ text: i.text, sectionName, status: st, comment });
      }
      const completed = dist.cumplido + dist.no_aplica;
      const completionPct = items.length > 0 ? (completed / items.length) * 100 : 0;
      const opTplNames = opTplIds.map(id => templatesById.get(id)?.name || `Plantilla #${id}`);

      results.push({
        eventId: evtId,
        eventName: ev.eventName || ev.client || ev.name || 'Evento',
        client: ev.client || ev.institucion || '',
        date,
        salon: ev.salon || 'Salón Principal',
        status: ev.status || 'Confirmado',
        total: items.length,
        completed,
        completionPct,
        distribution: dist,
        templateIds: opTplIds,
        templateNames: opTplNames,
        comments: commentsList,
        items: mappedItems,
      });
    }

    return results.sort((a, b) => b.date.localeCompare(a.date));
  }, [checklists, events, eventsById, templatesById, fromDate, toDate, loading, selectedTplId]);

  const operativaData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawOperativaData;
    return rawOperativaData.filter(ev => {
      const matchHeader = (ev.eventName || '').toLowerCase().includes(q)
        || (ev.client || '').toLowerCase().includes(q)
        || (ev.salon || '').toLowerCase().includes(q);
      if (matchHeader) return true;
      return ev.items.some(it =>
        (it.text || '').toLowerCase().includes(q)
        || (it.sectionName || '').toLowerCase().includes(q)
        || (it.comment || '').toLowerCase().includes(q)
      );
    });
  }, [rawOperativaData, searchQuery]);

  // ── Métricas Agregadas de Satisfacción ──
  const metrics = useMemo(() => {
    if (!satisfactionData || satisfactionData.length === 0) return null;

    const totalRatings = satisfactionData.reduce((sum, ev) => sum + ev.total, 0);
    const allScores = satisfactionData.flatMap(ev => ev.items.map(i => i.score));
    const globalAvg = totalRatings > 0 ? allScores.reduce((a, b) => a + b, 0) / allScores.length : 0;

    const totalDist = { muy_malo: 0, malo: 0, regular: 0, bueno: 0, excelente: 0 };
    let notApplicableTotal = 0;
    satisfactionData.forEach(ev => {
      Object.entries(ev.distribution).forEach(([k, v]) => { if (totalDist[k] !== undefined) totalDist[k] += v; });
      notApplicableTotal += (ev.notApplicableCount || 0);
    });

    const recentAvg = satisfactionData.slice(0, 10).reduce((sum, ev) => sum + ev.avg, 0) / Math.min(10, satisfactionData.length);
    const positiveCount = totalDist.excelente + totalDist.bueno;
    const positivePct = totalRatings > 0 ? (positiveCount / totalRatings) * 100 : 0;
    const incidentsCount = totalDist.malo + totalDist.muy_malo;
    const incidentsPct = totalRatings > 0 ? (incidentsCount / totalRatings) * 100 : 0;

    return {
      totalEvents: satisfactionData.length,
      totalRatings,
      globalAvg,
      recentAvg,
      totalDist,
      notApplicableTotal,
      positiveCount,
      positivePct,
      incidentsCount,
      incidentsPct,
      excellentPct: totalRatings > 0 ? (totalDist.excelente / totalRatings) * 100 : 0,
      goodPct: totalRatings > 0 ? (totalDist.bueno / totalRatings) * 100 : 0,
      regularPct: totalRatings > 0 ? (totalDist.regular / totalRatings) * 100 : 0,
      badPct: totalRatings > 0 ? (incidentsCount / totalRatings) * 100 : 0,
    };
  }, [satisfactionData]);

  // ── Tendencia Mensual (Line Chart) ──
  const monthlyTrend = useMemo(() => {
    if (!satisfactionData || satisfactionData.length === 0) return [];
    const byMonth = {};
    satisfactionData.forEach(ev => {
      const mk = ev.date.substring(0, 7);
      if (!byMonth[mk]) byMonth[mk] = { scores: [], count: 0, events: 0 };
      byMonth[mk].scores.push(ev.avg);
      byMonth[mk].count += ev.total;
      byMonth[mk].events++;
    });
    return Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({
        month,
        avg: data.scores.reduce((a, b) => a + b, 0) / data.scores.length,
        total: data.count,
        events: data.events,
      }));
  }, [satisfactionData]);

  // ── Desglose por Sección de Checklist ──
  const satisfaccionBySection = useMemo(() => {
    if (!satisfactionData || satisfactionData.length === 0) return [];
    const bySection = {};
    satisfactionData.forEach(ev => {
      (ev.items || []).forEach(it => {
        const sec = (it.sectionName || 'General').trim();
        if (!bySection[sec]) bySection[sec] = { sum: 0, count: 0 };
        bySection[sec].sum += (it.score || 0);
        bySection[sec].count += 1;
      });
    });
    return Object.entries(bySection)
      .map(([section, d]) => ({
        section,
        avg: d.sum / d.count,
        count: d.count,
        approvalPct: Math.min(100, Math.round((d.sum / d.count) * 10)),
      }))
      .sort((a, b) => b.avg - a.avg);
  }, [satisfactionData]);

  // ── Métricas Agregadas de Operativa ──
  const operativaMetrics = useMemo(() => {
    if (!operativaData || operativaData.length === 0) return null;
    const totalItems = operativaData.reduce((sum, ev) => sum + ev.total, 0);
    const totalDist = { pendiente: 0, en_proceso: 0, cumplido: 0, no_aplica: 0 };
    operativaData.forEach(ev => { Object.entries(ev.distribution).forEach(([k, v]) => { totalDist[k] += v; }); });
    const completed = totalDist.cumplido + totalDist.no_aplica;
    const completionPct = totalItems > 0 ? (completed / totalItems) * 100 : 0;
    return { totalItems, totalDist, completed, completionPct, eventsCount: operativaData.length };
  }, [operativaData]);

  const operativaBySection = useMemo(() => {
    if (!operativaData || operativaData.length === 0) return [];
    const bySection = {};
    operativaData.forEach(ev => {
      (ev.items || []).forEach(it => {
        const sec = (it.sectionName || 'General').trim();
        if (!bySection[sec]) bySection[sec] = { total: 0, done: 0 };
        bySection[sec].total += 1;
        if (it.status === 'cumplido' || it.status === 'no_aplica') bySection[sec].done += 1;
      });
    });
    return Object.entries(bySection)
      .map(([section, d]) => ({
        section,
        total: d.total,
        done: d.done,
        completionPct: d.total > 0 ? (d.done / d.total) * 100 : 0,
      }))
      .sort((a, b) => b.completionPct - a.completionPct);
  }, [operativaData]);

  // ── Exportar a Excel (.xlsx) ──
  const handleExportExcel = () => exportSatisfaccionExcel({ fromDate, metrics, operativaData, satisfactionData, selectedTplId, templates, toDate, viewTab });

  // ── Exportar a PDF (Reporte Ejecutivo Consolidado) ──
  const handleExportPDF = () => exportSatisfaccionPdf({ fromDate, metrics, operativaData, satisfactionData, toDate, viewTab });

  const handleReset3Months = () => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    setFromDate(d.toISOString().split('T')[0]);
    setToDate(new Date().toISOString().split('T')[0]);
    setSelectedTplId('');
    setSearchQuery('');
  };

  if (loading) {
    return (
      <div className="reports-page-container" style={{ background: '#f8fafc', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', color: '#64748b' }}>
          <div style={{ width: '44px', height: '44px', border: '3px solid #e2e8f0', borderTopColor: '#2563eb', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 14px' }} />
          <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>Cargando Auditoría & Calidad de Servicio...</div>
          <div style={{ fontSize: '12px', marginTop: '4px' }}>Sincronizando checklists y percepciones de clientes</div>
        </div>
      </div>
    );
  }

  // Si se selecciona un evento para inspección en pantalla completa
  if (selectedEventId) {
    const ev = viewTab === 'satisfaccion'
      ? satisfactionData.find(e => e.eventId === selectedEventId)
      : operativaData.find(e => e.eventId === selectedEventId);
    return (
      <SingleEventInspectionView
        event={ev}
        isOperativa={viewTab === 'operativa'}
        onBack={() => setSelectedEventId('')}
      />
    );
  }

  return (
    <div className="reports-page-container" style={{ background: '#f8fafc', minHeight: '100vh', paddingBottom: '60px' }}>
      {/* ── BARRA SUPERIOR INSTITUCIONAL ── */}
      <header className="reports-page-header" style={{
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        padding: '14px 28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        position: 'sticky',
        top: 0,
        zIndex: 50,
      }}>
        {/* Lado Izquierdo: Icono + Título + Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 2px 6px rgba(37,99,235,0.3)',
            flexShrink: 0,
          }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="reports-title" style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.01em' }}>
                Auditoría & Calidad de Servicio
              </span>
              <span className="reports-mobile-hide" style={{
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#059669',
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '9999px',
                lineHeight: 1.2,
              }}>
                Producción
              </span>
            </div>
            <div className="reports-mobile-hide" style={{ fontSize: '11.5px', color: '#64748b', marginTop: '1px' }}>
              Métricas consolidadas de servicio en sitio y percepción de clientes
            </div>
          </div>
        </div>

        {/* Lado Derecho: Acciones Rápidas */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="reports-btn-pdf"
            onClick={handleExportPDF}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            Exportar PDF
          </button>

          <button
            type="button"
            className="reports-btn-excel"
            onClick={handleExportExcel}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Descargar Excel
          </button>

          <button
            type="button"
            className="reports-btn-alertas"
            onClick={() => setShowAlertModal(true)}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            Configurar Alertas
          </button>

          <ReportInfo reportKey="satisfaccion" />

          <button
            type="button"
            className="reports-btn-back"
            onClick={onClose}
            title="Volver a la selección de reportes"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Volver a Reportes</span>
          </button>
        </div>
      </header>

      {/* ── CUERPO PRINCIPAL DEL DASHBOARD ── */}
      <main className="reports-page-body" style={{ maxWidth: '1260px', margin: '0 auto', padding: '24px 24px', display: 'flex', flexDirection: 'column', gap: '22px' }}>

        {/* ── TÍTULO Y SELECTOR SEGMENTADO ── */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div className="reports-mobile-hide">
            <h1 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
              Reporte Ejecutivo de Auditoría y Satisfacción
            </h1>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>
              Supervisión integral de checklists operacionales y percepción directa del cliente
            </p>
          </div>

          {/* Selector de Pestañas Tipo Cápsula */}
          <div style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '9999px',
            padding: '3px',
            display: 'inline-flex',
            boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
          }}>
            <button
              type="button"
              onClick={() => { setViewTab('satisfaccion'); setSelectedEventId(''); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: '9999px',
                border: viewTab === 'satisfaccion' ? '1.5px solid #2563eb' : '1.5px solid transparent',
                background: viewTab === 'satisfaccion' ? '#eff6ff' : 'transparent',
                color: viewTab === 'satisfaccion' ? '#1d4ed8' : '#64748b',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Satisfacción
              <span style={{
                background: viewTab === 'satisfaccion' ? '#dbeafe' : '#f1f5f9',
                color: viewTab === 'satisfaccion' ? '#1d4ed8' : '#64748b',
                padding: '1px 7px',
                borderRadius: '9999px',
                fontSize: '11px',
                fontWeight: 700,
              }}>
                {rawSatisfactionData.length} eventos
              </span>
            </button>

            <button
              type="button"
              onClick={() => { setViewTab('operativa'); setSelectedEventId(''); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: '9999px',
                border: viewTab === 'operativa' ? '1.5px solid #2563eb' : '1.5px solid transparent',
                background: viewTab === 'operativa' ? '#eff6ff' : 'transparent',
                color: viewTab === 'operativa' ? '#1d4ed8' : '#64748b',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Operativa
              <span style={{
                background: viewTab === 'operativa' ? '#dbeafe' : '#f1f5f9',
                color: viewTab === 'operativa' ? '#1d4ed8' : '#64748b',
                padding: '1px 7px',
                borderRadius: '9999px',
                fontSize: '11px',
                fontWeight: 700,
              }}>
                {rawOperativaData.length} eventos
              </span>
            </button>
          </div>
        </div>

        {/* ── TARJETA UNIFICADA: BÚSQUEDA RÁPIDA EN VIVO + FILTROS (Colapsable en móvil) ── */}
        <MobileCollapsibleFilters
          title="Filtros y Búsqueda"
          summary={`${fromDate || '—'} → ${toDate || '—'}`}
          activeCount={(searchQuery.trim() ? 1 : 0) + (selectedTplId ? 1 : 0)}
        >
        <div style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          padding: '18px 22px',
          boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}>
          {/* Fila 1: Búsqueda Rápida en Vivo */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                BÚSQUEDA RÁPIDA EN VIVO
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#16a34a', fontWeight: 600 }}>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} />
                Indexación reactiva activa
              </span>
            </div>
            <div style={{ position: 'relative' }}>
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre del evento, cliente, salón o cualquier ítem del checklist..."
                style={{
                  width: '100%',
                  height: '42px',
                  paddingLeft: '40px',
                  paddingRight: searchQuery ? '40px' : '14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '13px',
                  color: '#0f172a',
                  outline: 'none',
                  boxSizing: 'border-box',
                  transition: 'border-color 0.15s ease',
                }}
                onFocus={e => e.target.style.borderColor = '#2563eb'}
                onBlur={e => e.target.style.borderColor = '#cbd5e1'}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: '16px',
                    padding: '4px',
                  }}
                  title="Limpiar búsqueda"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Fila 2: Filtros de Período y Muestreo */}
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.6px', textTransform: 'uppercase', marginBottom: '8px' }}>
              FILTROS DE PERÍODO Y MUESTREO
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '0 0 150px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Desde</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  style={{
                    height: '38px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12.5px',
                    color: '#0f172a',
                    outline: 'none',
                    background: '#ffffff',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '0 0 150px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Hasta</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => setToDate(e.target.value)}
                  style={{
                    height: '38px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12.5px',
                    color: '#0f172a',
                    outline: 'none',
                    background: '#ffffff',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 240px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Tipo de Checklist</span>
                <select
                  value={selectedTplId}
                  onChange={e => setSelectedTplId(e.target.value)}
                  style={{
                    height: '38px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12.5px',
                    color: '#0f172a',
                    outline: 'none',
                    background: '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <option value="">Check Satisfacción del Cliente (Todas)</option>
                  {(templates || []).filter(t => t.active !== false).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                style={{
                  height: '38px',
                  padding: '0 18px',
                  borderRadius: '8px',
                  background: '#2563eb',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  boxShadow: '0 2px 4px rgba(37,99,235,0.2)',
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#1d4ed8'}
                onMouseLeave={e => e.currentTarget.style.background = '#2563eb'}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                Filtrar
              </button>

              <button
                type="button"
                onClick={handleReset3Months}
                style={{
                  height: '38px',
                  padding: '0 16px',
                  borderRadius: '8px',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  color: '#334155',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = '#94a3b8'}
                onMouseLeave={e => e.currentTarget.style.borderColor = '#cbd5e1'}
              >
                Últimos 3 meses
              </button>
            </div>
          </div>
        </div>
        </MobileCollapsibleFilters>

        {/* ── CONTENIDO SEGÚN LA PESTAÑA ACTIVA ── */}
        <SatisfaccionTabContent metrics={metrics} monthlyTrend={monthlyTrend} operativaBySection={operativaBySection} operativaData={operativaData} operativaMetrics={operativaMetrics} rawSatisfactionData={rawSatisfactionData} satisfaccionBySection={satisfaccionBySection} satisfactionData={satisfactionData} setSelectedEventForComments={setSelectedEventForComments} setSelectedEventId={setSelectedEventId} setShowCommentsModal={setShowCommentsModal} viewTab={viewTab} />
      </main>

      {/* ── MODAL: CONFIGURAR ALERTAS ── */}
      {showAlertModal && (
        <AlertConfigModal
          config={alertConfig}
          onSave={newCfg => {
            setAlertConfig(newCfg);
            localStorage.setItem('crm_satisfaction_alerts', JSON.stringify(newCfg));
            setShowAlertModal(false);
          }}
          onClose={() => setShowAlertModal(false)}
        />
      )}

      {/* ── MODAL: COMENTARIOS DEL CLIENTE ── */}
      {showCommentsModal && selectedEventForComments && (
        <CustomerCommentsModal
          event={selectedEventForComments}
          onClose={() => {
            setShowCommentsModal(false);
            setSelectedEventForComments(null);
          }}
        />
      )}
    </div>
  );
}

// ─── Pestaña Operativa con Estética Ejecutiva ───
