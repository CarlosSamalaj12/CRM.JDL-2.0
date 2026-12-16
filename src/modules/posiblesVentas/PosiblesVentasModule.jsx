import { useState, useMemo, useEffect, useCallback } from 'react';
import { useOutletContext, useNavigate, useSearchParams } from 'react-router-dom';
import Swal from 'sweetalert2';
import api from '../../services/api';
import authService from '../../services/authService';
import { useToast } from '../informes/context/ToastContext';
import './posiblesVentas.css';
import { swalBase, swalConfirmDelete, swalError, swalConfirmRestore, ESTADOS, ESTADO_MAP, parseServicios, formatFechaCompleta } from './components/posiblesVentasUtils';
import { Icon, MetricCardClean, DeletedLeadCard, VendedorCard } from './components/PosiblesVentasCards';
import { Sparkles, Loader2, ArrowDownUp } from 'lucide-react';
import LeadCard from './components/LeadCard';
import LeadMlAnalysisModal from './components/LeadMlAnalysisModal';
import PosiblesVentasModals from './components/PosiblesVentasModals';

// ─── Wrapper de iconos minimalistas con color ─────────────────

// ─── Helpers de SweetAlert2 con el estilo del módulo ──────────





// ─── Componente principal ─────────────────────────────────
export default function PosiblesVentasModule() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const outlet = useOutletContext() || {};
  const outletSalones = outlet?.salones;
  const outletUsers = outlet?.users;
  const outletEvents = outlet?.events;
  const salones = useMemo(() => (Array.isArray(outletSalones) ? outletSalones : []), [outletSalones]);
  const users = useMemo(() => (Array.isArray(outletUsers) ? outletUsers : []), [outletUsers]);
  const events = useMemo(() => (Array.isArray(outletEvents) ? outletEvents : []), [outletEvents]);

  const currentUser = authService.getCurrentUser();
  const userRole = String(currentUser?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin';
  const isCoordinator = userRole.includes('coordinad') || userRole === 'eventos';
  const canCreate = !isCoordinator;
  const canAnalyzeMl = isAdmin || userRole === 'vendedor';

  const vendedores = useMemo(() => {
    return (users || [])
      .filter(u => {
        const r = String(u.role || '').trim().toLowerCase();
        const isActive = u.active !== false;
        return r === 'vendedor' && isActive;
      })
      .sort((a, b) => {
        const nameA = (a.fullName || a.name || a.nombre || '').trim();
        const nameB = (b.fullName || b.name || b.nombre || '').trim();
        return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
      });
  }, [users]);

  // Lista deduplicada de reservas para vinculación en el modal
  const availableEventsList = useMemo(() => {
    if (!Array.isArray(events)) return [];
    const seen = new Set();
    const list = [];
    for (const ev of events) {
      if (!ev || !ev.id) continue;
      const baseId = String(ev.id).replace(/_(s|slot)\d+_\d{6,}$/, '') || String(ev.id);
      if (seen.has(baseId)) continue;
      seen.add(baseId);
      list.push(ev);
    }
    return list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [events]);

  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [vendedorFilter, setVendedorFilter] = useState(() => (isAdmin ? 'all' : 'mine'));
  const [estadoFilter, setEstadoFilter] = useState('all');
  const [showVendorSummary, setShowVendorSummary] = useState(false);
  const [focusedLeadId, setFocusedLeadId] = useState(() => searchParams.get('focus') || null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // Estado de análisis ML bajo demanda (solo en memoria durante la sesión)
  const [mlResultsById, setMlResultsById] = useState({});
  const [mlLoadingId, setMlLoadingId] = useState(null);
  const [mlBatchLoading, setMlBatchLoading] = useState(false);
  const [sortByMlPriority, setSortByMlPriority] = useState(false);
  const [mlModalLead, setMlModalLead] = useState(null);

  // Soft delete UI (solo admin)
  const [vista, setVista] = useState('activas'); // 'activas' | 'eliminadas'
  const [eliminadas, setEliminadas] = useState([]);
  const [loadingEliminadas, setLoadingEliminadas] = useState(false);
  const [restoringId, setRestoringId] = useState(null);

  // Filtros adicionales: salón y vista list/grid
  const [salonFilter, setSalonFilter] = useState('all');
  const [layoutMode, setLayoutMode] = useState('list');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Form state
  const [form, setForm] = useState({
    nombreCliente: '', telefono: '', correo: '', fechaEvento: '',
    pax: '', notas: '', vendedorId: '', eventoId: '',
  });
  const [formSalones, setFormSalones] = useState(new Set());
  const [formServicios, setFormServicios] = useState(new Set());

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/api/posibles-ventas');
      const raw = Array.isArray(data) ? data : [];
      // Garantizar unicidad defensiva por ID y exclusión estricta de eliminadas
      const map = new Map();
      for (const item of raw) {
        if (item && item.id && !item.deletedAt && !map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      setLeads([...map.values()]);
    } catch (err) {
      console.error('Error cargando posibles ventas:', err);
      toast.error('No se pudieron cargar las posibles ventas');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEliminadas = useCallback(async () => {
    setLoadingEliminadas(true);
    try {
      const data = await api.get('/api/posibles-ventas/eliminadas');
      const raw = Array.isArray(data) ? data : [];
      const map = new Map();
      for (const item of raw) {
        if (item && item.id && !map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      setEliminadas([...map.values()]);
    } catch (err) {
      console.error('Error cargando posibles ventas eliminadas:', err);
      await swalError('No se pudieron cargar las eliminadas', err.message || 'Error inesperado.');
    } finally {
      setLoadingEliminadas(false);
    }
  }, []);

  useEffect(() => {
    loadLeads();

    const handleEntityChange = (e) => {
      const detail = e.detail || {};
      const entity = detail.entity || detail.table;
      if (!entity || entity === 'posible_venta' || entity === 'evento' || entity === 'evento_status') {
        loadLeads();
        if (vista === 'eliminadas' && isAdmin) {
          loadEliminadas();
        }
      }
    };

    window.addEventListener('entity:changed', handleEntityChange);
    return () => {
      window.removeEventListener('entity:changed', handleEntityChange);
    };
  }, [loadLeads, loadEliminadas, vista, isAdmin]);

  useEffect(() => {
    const focusId = searchParams.get('focus');
    if (focusId) {
      setFocusedLeadId(focusId);
      setVendedorFilter('all');
      setEstadoFilter('all');
      setVista('activas');
    }
  }, [searchParams]);

  useEffect(() => {
    if (!focusedLeadId || loading || leads.length === 0) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`pv-lead-${focusedLeadId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);

    const t = setTimeout(() => {
      setFocusedLeadId(null);
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('focus');
        return next;
      }, { replace: true });
    }, 5000);
    return () => {
      clearTimeout(timer);
      clearTimeout(t);
    };
  }, [focusedLeadId, loading, leads.length, setSearchParams]);

  useEffect(() => {
    if (vista === 'eliminadas' && isAdmin && eliminadas.length === 0) {
      loadEliminadas();
    }
  }, [vista, isAdmin, eliminadas.length, loadEliminadas]);

  const handleRestore = async (lead) => {
    const result = await swalConfirmRestore(lead.nombreCliente);
    if (!result.isConfirmed) return;
    setRestoringId(lead.id);
    try {
      await api.post(`/api/posibles-ventas/${lead.id}/restore`);
      toast.success('Evento asignado restaurado. Volvió a la lista principal.');
      setEliminadas(prev => prev.filter(l => l.id !== lead.id));
      loadLeads();
    } catch (err) {
      await swalError('No se pudo restaurar', err.message || 'Error inesperado al restaurar.');
    } finally {
      setRestoringId(null);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ nombreCliente: '', telefono: '', correo: '', fechaEvento: '', pax: '', notas: '', vendedorId: '', eventoId: '' });
    setFormSalones(new Set());
    setFormServicios(new Set());
    setModalOpen(true);
  };

  const openEdit = (lead) => {
    setEditing(lead);
    setForm({
      nombreCliente: lead.nombreCliente || '',
      telefono: lead.telefono || '',
      correo: lead.correo || '',
      fechaEvento: lead.fechaEvento || '',
      pax: lead.pax ?? '',
      notas: lead.notas || '',
      vendedorId: lead.vendedorId || '',
      eventoId: lead.eventoId || '',
    });
    setFormSalones(new Set(Array.isArray(lead.salones) ? lead.salones : []));
    setFormServicios(new Set(parseServicios(lead.servicios)));
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.nombreCliente.trim()) {
      toast.warning('El nombre del cliente es requerido');
      return;
    }
    const servicios = [...formServicios];
    const payload = {
      nombreCliente: form.nombreCliente.trim(),
      telefono: form.telefono.trim(),
      correo: form.correo.trim(),
      fechaEvento: form.fechaEvento || null,
      salones: [...formSalones],
      pax: form.pax === '' ? null : Number(form.pax),
      servicios,
      notas: form.notas.trim(),
      vendedorId: form.vendedorId || null,
      eventoId: form.eventoId !== undefined ? (form.eventoId || null) : undefined,
    };
    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/api/posibles-ventas/${editing.id}`, payload);
        toast.success('Evento asignado actualizado correctamente');
      } else {
        await api.post('/api/posibles-ventas', payload);
        toast.success('Evento asignado registrado. Se notificó al vendedor asignado.');
      }
      setModalOpen(false);
      loadLeads();
    } catch (err) {
      await swalError('No se pudo guardar', err.message || 'Ocurrió un error inesperado al guardar el evento asignado.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lead) => {
    const result = await swalConfirmDelete(lead.nombreCliente);
    if (!result.isConfirmed) return;
    try {
      await api.delete(`/api/posibles-ventas/${lead.id}`);
      toast.success('Evento asignado eliminado');
      loadLeads();
    } catch (err) {
      await swalError('No se pudo eliminar', err.message || 'Ocurrió un error inesperado al eliminar.');
    }
  };

  const leadsForVendorFilter = useMemo(() => {
    let items = leads;
    if (vendedorFilter === 'mine') {
      const myId = String(currentUser?.id || '');
      items = items.filter(l =>
        String(l.vendedorId || '') === myId ||
        String(l.creadoPorId || '') === myId ||
        String(l.atendidoPorId || '') === myId
      );
    } else if (vendedorFilter !== 'all') {
      const vId = String(vendedorFilter);
      items = items.filter(l =>
        String(l.vendedorId || '') === vId ||
        String(l.atendidoPorId || '') === vId
      );
    }
    return items;
  }, [leads, vendedorFilter, currentUser?.id]);

  const filteredLeads = useMemo(() => {
    let items = leadsForVendorFilter.filter(l => !l.deletedAt);
    if (estadoFilter === 'sin_seguimiento') {
      items = items.filter(l => !l.ultimoSeguimientoEn);
    } else if (estadoFilter !== 'all') {
      items = items.filter(l => l.estado === estadoFilter);
    }
    if (salonFilter !== 'all') {
      items = items.filter(l => (l.salones || []).includes(salonFilter));
    }
    if (search) {
      const term = search.toLowerCase();
      items = items.filter(l =>
        (l.nombreCliente || '').toLowerCase().includes(term) ||
        (l.telefono || '').toLowerCase().includes(term) ||
        (l.correo || '').toLowerCase().includes(term) ||
        (l.vendedorNombre || '').toLowerCase().includes(term) ||
        (l.atendidoPorNombre || '').toLowerCase().includes(term) ||
        (l.creadoPorNombre || '').toLowerCase().includes(term) ||
        (l.salones || []).some(s => String(s).toLowerCase().includes(term)) ||
        (l.notas || '').toLowerCase().includes(term)
      );
    }
    if (sortByMlPriority) {
      items = [...items].sort((a, b) => {
        const mlA = mlResultsById[String(a.id)];
        const mlB = mlResultsById[String(b.id)];
        const urgA = mlA ? mlA.urgencyScore : -1;
        const urgB = mlB ? mlB.urgencyScore : -1;
        if (urgB !== urgA) return urgB - urgA;
        const probA = mlA ? mlA.winProbability : -1;
        const probB = mlB ? mlB.winProbability : -1;
        return probB - probA;
      });
    }
    return items;
  }, [leadsForVendorFilter, estadoFilter, salonFilter, search, sortByMlPriority, mlResultsById]);

  const totalLeadsCount = filteredLeads.length;
  const totalPages = Math.max(1, Math.ceil(totalLeadsCount / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [estadoFilter, vendedorFilter, salonFilter, search]);

  const paginatedLeads = useMemo(() => {
    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredLeads.slice(start, start + pageSize);
  }, [filteredLeads, currentPage, pageSize, totalPages]);

  const exportToExcel = async () => {
    try {
      const { exportSheetsToExcel } = await import('../../utils/excelUtils');
      const rows = filteredLeads.map(l => ({
        ID: l.id,
        Cliente: l.nombreCliente || '—',
        Teléfono: l.telefono || '—',
        Correo: l.correo || '—',
        'Fecha Evento': l.fechaEvento || '—',
        Pax: l.pax || 0,
        Salones: (l.salones || []).join(', ') || '—',
        Estado: ESTADO_MAP[l.estado]?.label || l.estado || '—',
        Vendedor: l.vendedorNombre || 'Sin asignar',
        'Creado Por': l.creadoPorNombre || '—',
        'Atendido Por': l.tomadoPorOtro && l.atendidoPorNombre ? l.atendidoPorNombre : (l.atendidoPorNombre || l.vendedorNombre || '—'),
        'Fecha Asignación': l.asignadoEn ? formatFechaCompleta(l.asignadoEn) : '—',
        'Último Seguimiento': l.ultimoSeguimientoEn ? formatFechaCompleta(l.ultimoSeguimientoEn) : 'Sin seguimiento',
        Notas: l.notas || '—',
      }));
      await exportSheetsToExcel(
        [{ name: 'Eventos Asignados', rows }],
        `eventos-asignados-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      toast.success('Eventos asignados exportados a Excel');
    } catch (err) {
      console.error('Error exportando Excel:', err);
      toast.error('Error al exportar a Excel');
    }
  };

  const handleSync = async () => {
    toast.info('Sincronizando...');
    await loadLeads();
    toast.success('Eventos asignados sincronizados');
  };

  const stats = useMemo(() => {
    const byEstado = { pendiente: 0, en_proceso: 0, ganada: 0, perdida: 0 };
    const porVendedor = new Map();
    let sinSeguimiento = 0;
    let eventosAsignados = 0;
    let sinAsignar = 0;
    for (const l of leadsForVendorFilter) {
      const estado = ESTADO_MAP[l.estado] ? l.estado : 'pendiente';
      byEstado[estado] += 1;
      if (!l.ultimoSeguimientoEn) sinSeguimiento += 1;
      const hasVendor = l.vendedorId !== null && l.vendedorId !== undefined && l.vendedorId !== '';
      if (hasVendor) eventosAsignados += 1;
      else sinAsignar += 1;
      const vid = l.vendedorId || '__sin_asignar__';
      if (!porVendedor.has(vid)) {
        porVendedor.set(vid, {
          vendedorId: l.vendedorId,
          nombre: l.vendedorNombre || 'Sin asignar',
          total: 0, pendiente: 0, en_proceso: 0, ganada: 0, perdida: 0,
          totalRespMs: 0, nConSeguimiento: 0,
        });
      }
      const row = porVendedor.get(vid);
      row.total += 1;
      row[estado] += 1;
      const asigDate = l.asignadoEn || l.creadoEn;
      if (l.primerSeguimientoEn && asigDate) {
        const t = new Date(String(l.primerSeguimientoEn).replace(' ', 'T')).getTime()
          - new Date(String(asigDate).replace(' ', 'T')).getTime();
        if (Number.isFinite(t) && t >= 0) {
          row.totalRespMs += t;
          row.nConSeguimiento += 1;
        }
      }
    }
    const total = leadsForVendorFilter.length;
    const pctOf = (key) => (total > 0 ? Math.round((byEstado[key] / total) * 100) : 0);
    const conversion = total > 0 ? Math.round((byEstado.ganada / total) * 100) : 0;
    const pctAsignados = total > 0 ? Math.round((eventosAsignados / total) * 100) : 0;
    const vendedoresRows = [...porVendedor.values()]
      .map(r => ({
        ...r,
        pctConversion: r.total > 0 ? Math.round((r.ganada / r.total) * 100) : 0,
        respuestaPromedioMs: r.nConSeguimiento > 0 ? Math.round(r.totalRespMs / r.nConSeguimiento) : null,
      }))
      .sort((a, b) => {
        if (!a.vendedorId) return -1;
        if (!b.vendedorId) return 1;
        return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
      });
    return { total, byEstado, pctOf, conversion, sinSeguimiento, eventosAsignados, sinAsignar, pctAsignados, vendedoresRows };
  }, [leadsForVendorFilter]);

  const userName = (id) => {
    const u = (users || []).find(x => String(x.id) === String(id));
    return u ? (u.fullName || u.name) : null;
  };

  const canEditLead = (lead) => {
    if (lead?.estado === 'ganada') return false;
    if (isAdmin) return true;
    if (userRole === 'vendedor') return true;
    if (userRole === 'frontoffice' || userRole === 'recepcionista') return true;
    return String(lead?.creadoPorId || '') === String(currentUser?.id || '');
  };

  const canDeleteLead = (lead) => {
    if (lead?.estado !== 'pendiente') return false;
    if (isAdmin) return true;
    return String(lead.creadoPorId || '') === String(currentUser?.id || '');
  };

  /**
   * Determina si el usuario actual puede enviar un mensaje recordatorio
   * al vendedor de este lead. Reglas:
   *  - El lead debe tener vendedor asignado.
   *  - El estado derivado no debe ser "ganada" (ya cerrado) ni "perdida" (cancelado).
   *  - Admin: puede siempre.
   *  - Recepcionista/frontoffice: sólo si él creó el lead.
   *  - Vendedor y coordinador: nunca.
   * Definición de "sin seguimiento" operativa (alineada con
   * `cleanupNotificacionesPorSeguimiento` y el filtro del GET del feature
   * anterior): no hay reserva ligada, o la reserva ligada NO está en
   * estado 'Seguimiento'. El estado derivado "pendiente" o "en_proceso"
   * implica sin seguimiento.
   */
  const handleAnalyzeLead = async (lead, { forceRetrain = false } = {}) => {
    if (!lead || !canAnalyzeMl) return;
    setMlModalLead(lead);
    const key = String(lead.id);
    if (!forceRetrain && mlResultsById[key]?.deepAnalyzed) {
      return;
    }
    setMlLoadingId(lead.id);
    try {
      const result = await api.post(`/api/posibles-ventas/${lead.id}/ml-analyze`, { forceRetrain });
      setMlResultsById(prev => ({ ...prev, [key]: result }));
    } catch (err) {
      toast.error(err?.message || 'No se pudo completar el análisis ML');
      if (!mlResultsById[key]) setMlModalLead(null);
    } finally {
      setMlLoadingId(null);
    }
  };

  const handleAnalyzeBatch = async () => {
    if (!canAnalyzeMl || mlBatchLoading) return;
    const targetIds = filteredLeads
      .filter(l => l.estado !== 'ganada' && l.estado !== 'perdida')
      .map(l => l.id);
    if (targetIds.length === 0) {
      toast.info('No hay eventos activos en la lista filtrada para analizar');
      return;
    }
    setMlBatchLoading(true);
    try {
      const data = await api.post('/api/posibles-ventas/ml-analyze-batch', { leadIds: targetIds });
      const list = Array.isArray(data?.results) ? data.results : [];
      setMlResultsById(prev => {
        const next = { ...prev };
        for (const r of list) next[String(r.leadId)] = r;
        return next;
      });
      setSortByMlPriority(true);
      setCurrentPage(1);
      const highCount = list.filter(r => r.priority === 'alta').length;
      const riskCount = list.filter(r => r.priority === 'riesgo').length;
      toast.success(`Análisis ML listo (${list.length} eventos): ${highCount} alta prob. · ${riskCount} en riesgo`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo analizar la lista');
    } finally {
      setMlBatchLoading(false);
    }
  };

  const canSendMessage = (lead) => {
    if (!lead || !lead.vendedorId) return false;
    if (lead.estado === 'ganada' || lead.estado === 'perdida') return false;
    if (isAdmin) return true;
    if (userRole === 'frontoffice' || userRole === 'recepcionista') {
      return String(lead.creadoPorId || '') === String(currentUser?.id || '');
    }
    return false;
  };

  /**
   * Abre el modal SweetAlert2 para escribir el mensaje al vendedor.
   * Al confirmar, hace POST y muestra toast. Loading state nativo via
   * `showLoaderOnConfirm` + `preConfirm` (mantiene el modal abierto
   * durante el envío y muestra el spinner en el botón).
   */
  const openSendMessage = async (lead) => {
    if (!lead) return;
    const vendedorNombre = lead.vendedorNombre || 'el vendedor';
    const safeVendedorNombre = String(vendedorNombre).replace(/[<>]/g, '');

    const result = await Swal.fire({
      ...swalBase,
      title: 'Enviar mensaje al vendedor',
      html: `
        <div class="pv-swal-pill">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="2"></rect>
            <path d="m22 7-10 5L2 7"></path>
          </svg>
          Para: <strong>${safeVendedorNombre}</strong>
        </div>
        <div class="pv-swal-counter">0 / 500</div>
      `,
      input: 'textarea',
      inputPlaceholder: 'Escribe un recordatorio breve para el vendedor...',
      inputAttributes: {
        'aria-label': 'Mensaje para el vendedor',
        maxlength: '500',
        style: 'min-height: 96px; font-size: 13.5px;',
      },
      showCancelButton: true,
      confirmButtonText: 'Enviar mensaje',
      cancelButtonText: 'Cancelar',
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      inputValidator: (value) => {
        const v = String(value || '').trim();
        if (!v) return 'El mensaje no puede estar vacío';
        if (v.length > 500) return 'El mensaje no puede exceder 500 caracteres';
        return null;
      },
      preConfirm: async (mensaje) => {
        const mensajeTrim = String(mensaje || '').trim();
        try {
          await api.post(`/api/posibles-ventas/${lead.id}/mensaje-vendedor`, { mensaje: mensajeTrim });
          return mensajeTrim;
        } catch (err) {
          const msg = err?.responseBody?.message || err?.message || 'No se pudo enviar el mensaje';
          Swal.showValidationMessage(msg);
          return false; // mantiene el modal abierto
        }
      },
      didOpen: () => {
        // Foco automático en el textarea + wiring del contador en vivo
        const ta = document.querySelector('.swal2-textarea');
        const counter = document.querySelector('.pv-swal-counter');
        if (ta) {
          ta.focus();
          if (counter) {
            const update = () => { counter.textContent = `${ta.value.length} / 500`; };
            ta.addEventListener('input', update);
            update();
          }
        }
      },
    });

    if (result.isConfirmed && result.value) {
      toast.success('Mensaje enviado al vendedor');
    }
  };

  const linkedEventObj = useMemo(() => {
    if (!form.eventoId || !Array.isArray(events)) return null;
    const baseId = String(form.eventoId).replace(/_(s|slot)\d+_\d{6,}$/, '') || String(form.eventoId);
    return events.find(e => String(e.id) === form.eventoId || String(e.id).startsWith(baseId)) || null;
  }, [form.eventoId, events]);

  const suggestedMatch = useMemo(() => {
    if (!editing || form.eventoId || !Array.isArray(events)) return null;
    const clientWords = String(form.nombreCliente || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 3 && !['boda', 'cumpleanos', 'cumpleaños', 'anos', 'años', 'evento', 'para', 'hotel'].includes(w));
    if (clientWords.length === 0) return null;

    return availableEventsList.find(ev => {
      const evName = String(ev.name || '').toLowerCase();
      const matchWords = clientWords.filter(w => evName.includes(w));
      const wordsMatch = matchWords.length >= Math.min(2, clientWords.length);
      const dateMatch = form.fechaEvento && ev.date && String(form.fechaEvento).slice(0, 10) === String(ev.date).slice(0, 10);
      return wordsMatch || (dateMatch && matchWords.length >= 1);
    }) || null;
  }, [editing, form.eventoId, form.nombreCliente, form.fechaEvento, availableEventsList, events]);

  const inputStyle = {
    padding: '9px 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1',
    fontSize: '13px', background: '#ffffff', color: '#0f172a', outline: 'none',
    boxSizing: 'border-box', width: '100%',
  };

  return (
    <div className="pv-module-wrapper" style={{ padding: '0', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxSizing: 'border-box', background: '#f8fafc' }}>
      <div style={{
        display: 'flex', flexDirection: 'column', height: '100%', width: '100%',
        margin: '0 auto', background: '#f8fafc', overflow: 'hidden',
      }}>

        {/* ── 1. ENCABEZADO MODERNO: PIPELINE ACTIVO + ACCIONES ── */}
        <div className="pv-header-container">
          <div className="pv-header-wrap">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                  Eventos Asignados
                </h1>
                <span style={{
                  background: '#ecfdf5',
                  color: '#059669',
                  border: '1px solid #a7f3d0',
                  borderRadius: '999px',
                  padding: '2px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                }}>
                  Seguimiento activo
                </span>
              </div>
              <p style={{ color: '#64748b', fontSize: '12.5px', margin: '4px 0 0', fontWeight: 500 }}>
                Seguimiento comercial de solicitudes, prospectos y reservas vinculadas.
              </p>
            </div>

            <div className="pv-header-actions">
              {canAnalyzeMl && vista === 'activas' && (
                <>
                  <button
                    type="button"
                    onClick={handleAnalyzeBatch}
                    disabled={mlBatchLoading}
                    title="Analizar bajo demanda los eventos activos de la lista con Machine Learning"
                    style={{
                      background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                      color: '#ffffff',
                      border: 'none',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: mlBatchLoading ? 'wait' : 'pointer',
                      boxShadow: '0 2px 6px rgba(79,70,229,0.26)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      opacity: mlBatchLoading ? 0.75 : 1,
                    }}
                  >
                    {mlBatchLoading
                      ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      : <Sparkles size={14} />}
                    <span>{mlBatchLoading ? 'Analizando...' : 'Analizar lista'}</span>
                  </button>

                  {Object.keys(mlResultsById).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSortByMlPriority(p => !p)}
                      title="Alternar orden por prioridad de cierre ML"
                      style={{
                        background: sortByMlPriority ? '#eef2ff' : '#ffffff',
                        color: sortByMlPriority ? '#4338ca' : '#475569',
                        border: `1px solid ${sortByMlPriority ? '#a5b4fc' : '#cbd5e1'}`,
                        padding: '7px 11px',
                        borderRadius: '8px',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <ArrowDownUp size={13} />
                      <span>{sortByMlPriority ? 'Prioridad ML' : 'Orden normal'}</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={exportToExcel}
                style={{
                  background: '#ffffff',
                  color: '#334155',
                  border: '1px solid #cbd5e1',
                  padding: '7px 14px',
                  borderRadius: '8px',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  transition: 'all 0.12s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
              >
                <Icon name="download" size={14} color="#64748b" strokeWidth={2.2} />
                Exportar
              </button>

              {canCreate && (
                <button
                  type="button"
                  onClick={openCreate}
                  style={{
                    background: 'linear-gradient(135deg, #0f766e 0%, #0d9488 100%)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '7px 16px',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(15,118,110,0.25)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.12s',
                  }}
                >
                  <Icon name="plus" size={14} color="#ffffff" strokeWidth={2.5} />
                  Asignar evento
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── 2. KPIS REDISEÑADOS: TARJETAS EN FILA HORIZONTAL ── */}
        {vista === 'activas' && (
          <div className="pv-kpis-grid">
            <MetricCardClean
              label="TOTAL PROSPECTOS"
              value={stats.total}
              pill={stats.sinSeguimiento > 0 ? { text: `${stats.sinSeguimiento} s/seg`, bg: '#fef3c7', color: '#b45309' } : null}
              active={estadoFilter === 'all'}
              onClick={() => { setVista('activas'); setEstadoFilter('all'); setCurrentPage(1); }}
            />
            <MetricCardClean
              label="PENDIENTE"
              value={stats.byEstado.pendiente}
              subtitle={`${stats.pctOf('pendiente')}%`}
              dotColor="#f59e0b"
              active={estadoFilter === 'pendiente'}
              onClick={() => { setVista('activas'); setEstadoFilter('pendiente'); setCurrentPage(1); }}
            />
            <MetricCardClean
              label="EN PROCESO"
              value={stats.byEstado.en_proceso}
              subtitle={{ text: `${stats.pctOf('en_proceso')}%`, color: '#2563eb' }}
              dotColor="#3b82f6"
              active={estadoFilter === 'en_proceso'}
              onClick={() => { setVista('activas'); setEstadoFilter('en_proceso'); setCurrentPage(1); }}
            />
            <MetricCardClean
              label="GANADA"
              value={stats.byEstado.ganada}
              subtitle={`${stats.pctOf('ganada')}%`}
              dotColor="#10b981"
              active={estadoFilter === 'ganada'}
              onClick={() => { setVista('activas'); setEstadoFilter('ganada'); setCurrentPage(1); }}
            />
            <MetricCardClean
              label="PERDIDA"
              value={stats.byEstado.perdida}
              subtitle={`${stats.pctOf('perdida')}%`}
              dotColor="#ef4444"
              active={estadoFilter === 'perdida'}
              onClick={() => { setVista('activas'); setEstadoFilter('perdida'); setCurrentPage(1); }}
            />
            <MetricCardClean
              label="CONVERSIÓN"
              value={`${stats.conversion}%`}
              subtitle={`${stats.byEstado.ganada} ganadas`}
            />
            <MetricCardClean
              label="ASIGNADOS"
              value={stats.eventosAsignados}
              pill={{ text: `${stats.pctAsignados}%`, bg: '#ecfdf5', color: '#059669' }}
            />
            <MetricCardClean
              label="ATENCIÓN"
              value={stats.sinSeguimiento}
              subtitle="s/seguimiento"
              dotColor="#e11d48"
              isAttention={stats.sinSeguimiento > 0}
              active={estadoFilter === 'sin_seguimiento'}
              onClick={() => { setVista('activas'); setEstadoFilter(f => f === 'sin_seguimiento' ? 'all' : 'sin_seguimiento'); setCurrentPage(1); }}
            />
          </div>
        )}

        {/* ── 3. TOOLBAR: TABS TIPO CÁPSULA + VENDEDORES + SALONES + VISTA + BUSCADOR ── */}
        <div className="pv-toolbar-container">
          {/* Lado izquierdo: Tabs redondeados */}
          <div className="pv-status-tabs-wrap">
            <div className="pv-status-tabs-track">
              <button
                type="button"
                onClick={() => { setVista('activas'); setEstadoFilter('all'); setCurrentPage(1); }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  border: 'none',
                  background: estadoFilter === 'all' && vista === 'activas' ? '#ffffff' : 'transparent',
                  color: estadoFilter === 'all' && vista === 'activas' ? '#0f172a' : '#64748b',
                  fontWeight: estadoFilter === 'all' && vista === 'activas' ? 700 : 500,
                  fontSize: '12px',
                  cursor: 'pointer',
                  boxShadow: estadoFilter === 'all' && vista === 'activas' ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.12s',
                }}
              >
                Todos
                <span style={{
                  background: estadoFilter === 'all' && vista === 'activas' ? '#f1f5f9' : 'transparent',
                  color: '#64748b',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '0 4px',
                  borderRadius: '4px',
                }}>
                  {stats.total}
                </span>
              </button>

              {ESTADOS.map(e => {
                const isActive = estadoFilter === e.key && vista === 'activas';
                const count = stats.byEstado[e.key] || 0;
                return (
                  <button
                    key={e.key}
                    type="button"
                    onClick={() => { setVista('activas'); setEstadoFilter(e.key); setCurrentPage(1); }}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '999px',
                      border: 'none',
                      background: isActive ? '#ffffff' : 'transparent',
                      color: isActive ? '#0f172a' : '#64748b',
                      fontWeight: isActive ? 700 : 500,
                      fontSize: '12px',
                      cursor: 'pointer',
                      boxShadow: isActive ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all 0.12s',
                    }}
                  >
                    {e.label}
                    <span style={{
                      background: e.key === 'en_proceso' ? '#dbeafe' : (e.key === 'perdida' ? '#fee2e2' : (isActive ? '#f1f5f9' : 'transparent')),
                      color: e.key === 'en_proceso' ? '#2563eb' : (e.key === 'perdida' ? '#dc2626' : '#64748b'),
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '0 6px',
                      borderRadius: '999px',
                    }}>
                      {count}
                    </span>
                  </button>
                );
              })}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => { setVista(v => v === 'eliminadas' ? 'activas' : 'eliminadas'); setCurrentPage(1); }}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    border: 'none',
                    background: vista === 'eliminadas' ? '#fee2e2' : 'transparent',
                    color: vista === 'eliminadas' ? '#dc2626' : '#64748b',
                    fontWeight: vista === 'eliminadas' ? 700 : 500,
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.12s',
                  }}
                >
                  <Icon name="trash" size={12} color={vista === 'eliminadas' ? '#dc2626' : '#64748b'} strokeWidth={2.2} />
                  Eliminadas
                  {eliminadas.length > 0 && (
                    <span style={{
                      background: '#dc2626',
                      color: '#ffffff',
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '1px 6px',
                      borderRadius: '999px',
                    }}>
                      {eliminadas.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Lado derecho: Vendedores dropdown + Salones dropdown + Vista List/Grid + Buscador */}
          <div className="pv-filter-controls">
            <div className="pv-filter-dropdowns-row">
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <div style={{
                  position: 'absolute',
                  left: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  pointerEvents: 'none',
                }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#0d9488', border: '1.5px solid #fff' }} />
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#3b82f6', border: '1.5px solid #fff', marginLeft: '-3px' }} />
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#8b5cf6', border: '1.5px solid #fff', marginLeft: '-3px' }} />
                </div>
                <select
                  value={vendedorFilter}
                  onChange={e => setVendedorFilter(e.target.value)}
                  style={{
                    height: '34px',
                    padding: '0 28px 0 34px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 600,
                    background: '#ffffff',
                    color: '#334155',
                    outline: 'none',
                    cursor: 'pointer',
                    appearance: 'none',
                  }}
                >
                  <option value="all">Vendedores ({vendedores.length})</option>
                  <option value="mine">👤 Mis asignaciones</option>
                  {vendedores.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.fullName || v.name}
                    </option>
                  ))}
                </select>
                <span style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }}>
                  <Icon name="chevronDown" size={13} color="#64748b" strokeWidth={2.4} />
                </span>
              </div>

              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <span style={{ position: 'absolute', left: '10px', pointerEvents: 'none' }}>
                  <Icon name="mapPin" size={13} color="#64748b" strokeWidth={2.2} />
                </span>
                <select
                  value={salonFilter}
                  onChange={e => setSalonFilter(e.target.value)}
                  style={{
                    height: '34px',
                    padding: '0 28px 0 28px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 600,
                    background: '#ffffff',
                    color: '#334155',
                    outline: 'none',
                    cursor: 'pointer',
                    appearance: 'none',
                    maxWidth: '180px',
                  }}
                >
                  <option value="all">Todos los salones</option>
                  {salones.map(s => {
                    const name = typeof s === 'string' ? s : (s.nombre || s.name);
                    return <option key={name} value={name}>{name}</option>;
                  })}
                </select>
                <span style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }}>
                  <Icon name="chevronDown" size={13} color="#64748b" strokeWidth={2.4} />
                </span>
              </div>

              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '2px',
              }}>
                <button
                  type="button"
                  onClick={() => setLayoutMode('list')}
                  title="Vista de lista"
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '6px',
                    border: 'none',
                    background: layoutMode === 'list' ? '#ffffff' : 'transparent',
                    color: layoutMode === 'list' ? '#0f172a' : '#64748b',
                    boxShadow: layoutMode === 'list' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Icon name="clipboard" size={13} strokeWidth={2.3} />
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode('grid')}
                  title="Vista de cuadrícula"
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '6px',
                    border: 'none',
                    background: layoutMode === 'grid' ? '#ffffff' : 'transparent',
                    color: layoutMode === 'grid' ? '#0f172a' : '#64748b',
                    boxShadow: layoutMode === 'grid' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Icon name="barChart" size={13} strokeWidth={2.3} />
                </button>
              </div>
            </div>

            <div className="pv-search-wrap">
              <span style={{ position: 'absolute', left: '10px', display: 'inline-flex', pointerEvents: 'none' }}>
                <Icon name="search" size={13} color="#94a3b8" strokeWidth={2.3} />
              </span>
              <input
                type="text"
                placeholder="Buscar cliente, teléfono..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 10px 6px 30px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  height: '34px',
                  background: '#ffffff',
                  color: '#1e293b',
                  outline: 'none',
                }}
              />
            </div>
          </div>
        </div>

        {/* ── 4. RESUMEN POR VENDEDOR (Plegable / Opcional) ── */}
        {vista === 'activas' && showVendorSummary && stats.vendedoresRows.length > 0 && (
          <div style={{ padding: '12px 24px', borderBottom: '1px solid #cbd5e1', background: '#f8fafc', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <Icon name="handshake" size={14} color="#0f766e" strokeWidth={2.3} />
              <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a' }}>Resumen por Vendedor</span>
              <span style={{ fontSize: '11px', color: '#64748b' }}>· {stats.eventosAsignados} eventos con vendedor</span>
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '8px',
              maxHeight: '136px',
              overflowY: 'auto',
              paddingRight: '4px',
            }}>
              {stats.vendedoresRows.map(r => <VendedorCard key={r.vendedorId || '__sin_asignar__'} row={r} />)}
            </div>
          </div>
        )}

        {/* ── 5. LISTA PRINCIPAL DE TARJETAS DE EVENTOS ASIGNADOS ── */}
        <div className="pv-leads-scroll-container">
          {vista === 'activas' ? (
            loading ? (
              <div key="pv-loading" style={{ textAlign: 'center', color: '#94a3b8', padding: '40px', fontSize: '13px' }}>
                <div style={{ display: 'inline-flex', marginBottom: '8px' }}>
                  <Icon name="loader" size={32} color="#94a3b8" className="pv-spin" strokeWidth={2} />
                </div>
                <div>Cargando eventos asignados...</div>
              </div>
            ) : filteredLeads.length === 0 ? (
              <div key="pv-empty" style={{
                textAlign: 'center', color: '#94a3b8', padding: '50px 20px',
                border: '2px dashed #cbd5e1', borderRadius: '14px', background: '#ffffff',
              }}>
                <div style={{ display: 'inline-flex', marginBottom: '10px', color: '#cbd5e1' }}>
                  <Icon name={canCreate ? 'handshake' : 'inbox'} size={44} strokeWidth={1.5} />
                </div>
                <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#64748b' }}>
                  {canCreate ? 'No hay eventos asignados coincidentes' : 'No tienes eventos asignados'}
                </div>
                {canCreate && (
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                    Ajusta los filtros o presiona "+ Asignar evento" para agregar uno nuevo
                  </div>
                )}
              </div>
            ) : (
              <div key={`pv-view-activas-${estadoFilter}-${vendedorFilter}-${salonFilter}-${currentPage}`}>
                <div
                  key={`pv-grid-mode-${layoutMode}`}
                  style={layoutMode === 'grid' ? {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(460px, 1fr))',
                    gap: '12px',
                  } : {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  {paginatedLeads.map(lead => (
                    <div
                      key={`pv-active-lead-${lead.id}`}
                      id={`pv-lead-${lead.id}`}
                      style={{
                        borderRadius: '12px',
                        transition: 'box-shadow 0.3s ease, transform 0.3s ease',
                        boxShadow: focusedLeadId && String(focusedLeadId) === String(lead.id)
                          ? '0 0 0 3px #14b8a6, 0 8px 24px rgba(20,184,166,0.35)'
                          : 'none',
                        transform: focusedLeadId && String(focusedLeadId) === String(lead.id)
                          ? 'scale(1.01)'
                          : 'scale(1)',
                      }}
                    >
                      <LeadCard
                        lead={lead}
                        userName={userName}
                        canEdit={canEditLead(lead)}
                        canDelete={canDeleteLead(lead)}
                        canSendMessage={canSendMessage(lead)}
                        canAnalyzeMl={canAnalyzeMl}
                        mlResult={mlResultsById[String(lead.id)] || null}
                        mlLoading={String(mlLoadingId || '') === String(lead.id)}
                        onAnalyzeMl={() => handleAnalyzeLead(lead)}
                        onEdit={() => openEdit(lead)}
                        onDelete={() => handleDelete(lead)}
                        onSendMessage={() => openSendMessage(lead)}
                        onReactivar={() => openEdit(lead)}
                        onConvert={() => {
                          const params = new URLSearchParams();
                          params.set('pv', String(lead.id));
                          if (lead.fechaEvento) params.set('date', lead.fechaEvento);
                          navigate(`/nueva-reserva?${params.toString()}`);
                        }}
                        onVerReserva={() => {
                          if (!lead.eventoId) return;
                          navigate(`/reserva/${lead.eventoId}`);
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* ── FOOTER DE PAGINACIÓN ── */}
                {totalLeadsCount > 0 && (
                  <div key="pv-pagination-footer" style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 4px 8px',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginTop: '8px',
                  }}>
                    <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
                      Mostrando <strong>{Math.min(totalLeadsCount, (currentPage - 1) * pageSize + 1)}</strong> a{' '}
                      <strong>{Math.min(totalLeadsCount, currentPage * pageSize)}</strong> de{' '}
                      <strong>{totalLeadsCount}</strong> eventos activos
                    </span>

                    {totalPages > 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: currentPage === 1 ? '#94a3b8' : '#334155',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                            transition: 'all 0.12s',
                          }}
                        >
                          Anterior
                        </button>

                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                          <button
                            key={`pv-page-${page}`}
                            type="button"
                            onClick={() => setCurrentPage(page)}
                            style={{
                              minWidth: '32px',
                              height: '32px',
                              padding: '0 6px',
                              borderRadius: '8px',
                              border: page === currentPage ? '1px solid #0f766e' : '1px solid #cbd5e1',
                              background: page === currentPage ? '#0f766e' : '#ffffff',
                              color: page === currentPage ? '#ffffff' : '#334155',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                              transition: 'all 0.12s',
                            }}
                          >
                            {page}
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                          disabled={currentPage === totalPages}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: currentPage === totalPages ? '#94a3b8' : '#334155',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                            transition: 'all 0.12s',
                          }}
                        >
                          Siguiente
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : (
            /* Vista eliminadas */
            loadingEliminadas ? (
              <div key="pv-loading-eliminadas" style={{ textAlign: 'center', color: '#94a3b8', padding: '40px', fontSize: '13px' }}>
                <div style={{ display: 'inline-flex', marginBottom: '8px' }}>
                  <Icon name="loader" size={32} color="#94a3b8" className="pv-spin" strokeWidth={2} />
                </div>
                <div>Cargando eventos eliminados...</div>
              </div>
            ) : eliminadas.length === 0 ? (
              <div key="pv-empty-eliminadas" style={{
                textAlign: 'center', color: '#94a3b8', padding: '50px 20px',
                border: '2px dashed #fecaca', borderRadius: '14px', background: '#ffffff',
              }}>
                <div style={{ display: 'inline-flex', marginBottom: '10px', color: '#fecaca' }}>
                  <Icon name="trash" size={44} strokeWidth={1.5} />
                </div>
                <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#991b1b' }}>
                  No hay eventos asignados eliminados
                </div>
                <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '4px' }}>
                  Los eventos asignados que eliminen los administradores o creadores aparecerán aquí para ser restaurados.
                </div>
              </div>
            ) : (
              <div key="pv-view-eliminadas" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {eliminadas
                  .filter(l => {
                    if (!search) return true;
                    const term = search.toLowerCase();
                    return (
                      (l.nombreCliente || '').toLowerCase().includes(term) ||
                      (l.telefono || '').toLowerCase().includes(term) ||
                      (l.vendedorNombre || '').toLowerCase().includes(term) ||
                      (l.atendidoPorNombre || '').toLowerCase().includes(term) ||
                      (l.salones || []).some(s => String(s).toLowerCase().includes(term))
                    );
                  })
                  .map(lead => (
                    <DeletedLeadCard
                      key={`pv-deleted-lead-${lead.id}`}
                      lead={lead}
                      restoring={restoringId === lead.id}
                      onRestore={() => handleRestore(lead)}
                    />
                  ))}
              </div>
            )
          )}
        </div>
      </div>


      {/* ── MODAL NUEVO / EDITAR LEAD ── */}
      <PosiblesVentasModals availableEventsList={availableEventsList} editing={editing} form={form} formSalones={formSalones} formServicios={formServicios} handleSave={handleSave} inputStyle={inputStyle} linkedEventObj={linkedEventObj} modalOpen={modalOpen} salones={salones} saving={saving} setForm={setForm} setFormSalones={setFormSalones} setFormServicios={setFormServicios} setModalOpen={setModalOpen} suggestedMatch={suggestedMatch} vendedores={vendedores} />

      {/* ── MODAL ANÁLISIS PREDICTIVO ML ── */}
      <LeadMlAnalysisModal
        isOpen={Boolean(mlModalLead)}
        lead={mlModalLead}
        analysis={mlModalLead ? (mlResultsById[String(mlModalLead.id)] || null) : null}
        loading={Boolean(mlModalLead && String(mlLoadingId || '') === String(mlModalLead.id))}
        onClose={() => setMlModalLead(null)}
        onRecalculate={(lead) => handleAnalyzeLead(lead, { forceRetrain: true })}
        onOpenReservation={(lead) => {
          if (lead?.eventoId) navigate(`/reserva/${lead.eventoId}`);
        }}
        onCreateQuote={(lead) => {
          if (!lead) return;
          const params = new URLSearchParams();
          params.set('pv', String(lead.id));
          if (lead.fechaEvento) params.set('date', lead.fechaEvento);
          navigate(`/nueva-reserva?${params.toString()}`);
        }}
      />
    </div>
  );
}
