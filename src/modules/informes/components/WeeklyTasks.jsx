import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  getTareasSemanaMerged,
  createTareaSemanal,
  updateTareaSemanal,
  updateTarea,
  deleteTarea,
  deleteTareaSemanal,
  getHistorialTareasSemana,
  autoMarcarNoRealizado,
  logHistorialEntry,
  getEquiposTrabajo,
} from '../services/api.js';
import './weeklyTasks.css';

const ACCION_LABELS = {
  created: 'creó',
  completed: 'completó',
  uncompleted: 'desmarcó',
  edited: 'editó',
  deleted: 'eliminó',
  no_realizado: 'marcó como no realizado',
};

const DAY_LABELS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const PRIORITY_OPTIONS = [
  { key: 'normal', label: 'Normal' },
  { key: 'importante', label: 'Importante' },
  { key: 'urgente', label: 'Urgente' },
];

function toLocalIso(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMonday(isoDate) {
  const d = new Date(isoDate + 'T12:00:00');
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const m = new Date(d);
  m.setDate(diff);
  return toLocalIso(m);
}

function addDaysToIso(isoDate, days) {
  const d = new Date(isoDate + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return toLocalIso(d);
}

function isoToMobileDayIndex(isoDate) {
  if (!isoDate) return 0;
  const d = new Date(String(isoDate).slice(0, 10) + 'T12:00:00');
  return (d.getDay() + 6) % 7;
}

function formatHora(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatFechaCorta(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '--';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getCurrentUser() {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const u = JSON.parse(raw);
    const r = String(u.role || '').trim().toLowerCase();
    let rol = r;
    if (r === 'admin') rol = 'Admin';
    else if (r === 'frontoffice' || r === 'front_office' || r === 'recepcionista') rol = 'FrontOffice';
    else if (r === 'vendedor' || r === 'sales') rol = 'Vendedor';
    else if (r === 'coordinador') rol = 'Coordinador';
    else if (r === 'eventos') rol = 'Eventos';
    return { ...u, rol, teamId: u.teamId || u.equipo_id || null };
  } catch {
    return null;
  }
}

/* ── Minimalist SVG Icons (1.8px stroke) ── */
function SvgCheck({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function SvgPlus({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function SvgCalendar({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function SvgClipboard({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <line x1="9" y1="12" x2="15" y2="12" />
      <line x1="9" y1="16" x2="13" y2="16" />
    </svg>
  );
}

function SvgCheckCircle({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function SvgClock({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function SvgAlert({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function SvgSearch({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function SvgEdit({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function SvgTrash({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function SvgX({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function SvgChevronRight({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export default function WeeklyTasks({
  selectedDate,
  events = [],
  onDateChange,
  mobileDayIndex: parentMobileDayIndex,
  setMobileDayIndex: parentSetMobileDayIndex,
  setTaskCounts,
  targetEventId,
  highlightTareaId,
  onTargetEventProcessed,
  onHighlightTareaProcessed,
  initialTareas = null,
}) {
  const user = getCurrentUser();
  const semana_lunes = getMonday(selectedDate);

  const [tareas, setTareas] = useState(() => Array.isArray(initialTareas) ? initialTareas : []);
  const [loading, setLoading] = useState(!Array.isArray(initialTareas));
  const [togglingIds, setTogglingIds] = useState(() => new Set());
  const [showHistorial, setShowHistorial] = useState(false);
  const showHistorialRef = useRef(false);
  const [historial, setHistorial] = useState([]);
  const [histLoading, setHistLoading] = useState(false);
  const localHistoryRef = useRef([]);

  const [equipos, setEquipos] = useState([]);
  const [filterStatus, setFilterStatus] = useState('todas');
  const [collapseNoPending, setCollapseNoPending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [equipoFilter, setEquipoFilter] = useState('all');

  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false));
  const [showFloatingFab, setShowFloatingFab] = useState(false);
  const [mobileShowAllDays, setMobileShowAllDays] = useState(false);
  const [localMobileDayIndex, setLocalMobileDayIndex] = useState(() => ((new Date().getDay() + 6) % 7));
  const mobileDayIndex = parentMobileDayIndex !== undefined ? parentMobileDayIndex : localMobileDayIndex;
  const setMobileDayIndex = parentSetMobileDayIndex !== undefined ? parentSetMobileDayIndex : setLocalMobileDayIndex;

  // Fecha ISO exacta correspondiente al día seleccionado en el carrusel móvil (LUN=0 .. DOM=6)
  const selectedMobileIso = useMemo(() => {
    const safeIdx = Math.min(Math.max(Number(mobileDayIndex) || 0, 0), 6);
    return addDaysToIso(semana_lunes, safeIdx);
  }, [semana_lunes, mobileDayIndex]);

  // Modal / Bottom Sheet unificado (Crear & Editar)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [savingSheet, setSavingSheet] = useState(false);
  const [form, setForm] = useState(() => ({
    contenido: '',
    fecha: isMobile ? selectedMobileIso : selectedDate,
    idOcupacion: '',
    selectedDays: [],
    equipoValue: 'personal',
    prioridad: 'normal',
  }));
  const titleInputRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    setIsMobile(mq.matches);
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (!isMobile) {
      setShowFloatingFab(false);
      return;
    }
    const onScroll = () => {
      setShowFloatingFab((window.scrollY || window.pageYOffset || 0) > 180);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isMobile]);

  // Al cambiar de día en la barra superior mientras se veía "Toda la semana", volver a enfocar ese día
  const prevMobileDayRef = useRef(mobileDayIndex);
  useEffect(() => {
    if (prevMobileDayRef.current !== mobileDayIndex) {
      prevMobileDayRef.current = mobileDayIndex;
      if (mobileShowAllDays) {
        setMobileShowAllDays(false);
      }
    }
  }, [mobileDayIndex, mobileShowAllDays]);

  useEffect(() => {
    getEquiposTrabajo().then(data => setEquipos(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  const loadTareas = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    autoMarcarNoRealizado().catch(err => {
      console.warn('autoMarcarNoRealizado falló (no crítico):', err);
    });
    try {
      const params = {};
      const uid = String(user?.id || user?._id || '');
      if (uid) params.usuario_id = uid;
      if (user?.teamId) params.equipo_id = user.teamId;
      const semanales = await getTareasSemanaMerged(semana_lunes, params);
      if (!Array.isArray(semanales)) {
        setTareas([]);
      } else {
        semanales.sort((a, b) => {
          const da = String(a.fecha_tarea || '').slice(0, 10);
          const db = String(b.fecha_tarea || '').slice(0, 10);
          if (da !== db) return da < db ? -1 : 1;
          return (a.id || 0) - (b.id || 0);
        });
        setTareas(semanales);
      }
    } catch (err) {
      console.error('Error loading weekly tasks:', err);
      toast.error('Error al cargar tareas. Verifica tu conexión.');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [semana_lunes, user?.teamId, user?.id, user?._id]);

  const loadedWeekRef = useRef(Array.isArray(initialTareas) ? semana_lunes : null);

  useEffect(() => {
    if (loadedWeekRef.current === semana_lunes) {
      loadTareas(false);
    } else {
      loadedWeekRef.current = semana_lunes;
      loadTareas(true);
    }
  }, [loadTareas, semana_lunes]);

  // Escuchar cambios en tiempo real vía socket
  useEffect(() => {
    const handler = (e) => {
      const entity = e.detail?.entity;
      if (entity === 'tarea_semanal' || entity === 'tarea_evento') {
        loadTareas(false);
      }
    };
    window.addEventListener('entity:changed', handler);
    return () => window.removeEventListener('entity:changed', handler);
  }, [loadTareas]);

  const addLocalHistory = (entry) => {
    localHistoryRef.current.unshift({ id: `local-${Date.now()}`, ...entry });
  };

  const loadHistorial = async () => {
    setHistLoading(true);
    try {
      const data = await getHistorialTareasSemana(semana_lunes);
      const localIds = new Set(localHistoryRef.current.map(h => h.id));
      const merged = [...localHistoryRef.current, ...data.filter(h => !localIds.has(h.id))];
      setHistorial(merged);
    } catch (err) {
      console.error('Error loading history:', err);
      setHistorial([...localHistoryRef.current]);
    } finally {
      setHistLoading(false);
    }
  };

  const handleToggleHistorial = () => {
    const next = !showHistorial;
    setShowHistorial(next);
    showHistorialRef.current = next;
    if (next) loadHistorial();
  };

  // Días disponibles para eventos de varios días dentro del modal
  const diasEvento = useMemo(() => {
    if (!form.idOcupacion) return [];
    const sel = events.find(e => String(e.Idocupacion) === String(form.idOcupacion));
    if (!sel) return [];
    return events
      .filter(e => e.Institucion === sel.Institucion && e.Salon === sel.Salon)
      .map(e => e.displayDate)
      .filter((d, i, arr) => d && arr.indexOf(d) === i)
      .sort();
  }, [form.idOcupacion, events]);

  // Eventos únicos que ocurren en form.fecha (incluyendo rango FechaEvento..FechaSalida)
  const uniqueEvents = useMemo(() => {
    const targetFecha = form.fecha || '';
    if (!targetFecha) return [];
    const seen = new Set();
    return events.filter(e => {
      const evInicio = String(e.FechaEvento || e.displayDate || '').slice(0, 10);
      const evFin = e.FechaSalida ? String(e.FechaSalida).slice(0, 10) : evInicio;
      const matchesDate = e.displayDate === targetFecha || evInicio === targetFecha || (targetFecha >= evInicio && targetFecha <= evFin);
      if (!matchesDate) return false;
      const key = `${e.Institucion || ''}|${e.Salon || ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [events, form.fecha]);

  const openCreateSheet = () => {
    const defaultFecha = isMobile && !mobileShowAllDays ? selectedMobileIso : selectedDate;
    setEditingTask(null);
    setForm({
      contenido: '',
      fecha: defaultFecha ?? '',
      idOcupacion: '',
      selectedDays: [],
      equipoValue: 'personal',
      prioridad: 'normal',
    });
    setSheetOpen(true);
    setTimeout(() => titleInputRef.current?.focus(), 140);
  };

  const openEditSheet = (tarea) => {
    const taskFecha = String(tarea.fecha_tarea || '').slice(0, 10);
    setEditingTask(tarea);
    setForm({
      contenido: tarea.contenido ?? '',
      fecha: taskFecha || (isMobile ? selectedMobileIso : selectedDate),
      idOcupacion: tarea.id_ocupacion ? String(tarea.id_ocupacion) : '',
      selectedDays: [],
      equipoValue: tarea.equipo_id ? String(tarea.equipo_id) : 'personal',
      prioridad: ['normal', 'importante', 'urgente'].includes(String(tarea.prioridad || '').toLowerCase())
        ? String(tarea.prioridad).toLowerCase()
        : 'normal',
    });
    setSheetOpen(true);
    setTimeout(() => titleInputRef.current?.focus(), 140);
  };

  const closeSheet = () => {
    if (savingSheet) return;
    setSheetOpen(false);
    setEditingTask(null);
  };

  const handleSubmitSheet = async (e) => {
    e.preventDefault();
    const cleanText = String(form.contenido || '').trim();
    if (!cleanText || !user || savingSheet) return;

    setSavingSheet(true);
    const chosenFecha = form.fecha || (isMobile ? selectedMobileIso : selectedDate);
    const isPersonal = !form.equipoValue || form.equipoValue === 'personal';
    const equipoIdPayload = isPersonal ? null : Number(form.equipoValue);
    const uid = user.id || user._id || '';
    const uname = user.name || user.nombre || user.username || '';

    try {
      if (editingTask) {
        if (editingTask._source === 'evento') {
          await updateTarea(editingTask.id, { contenido: cleanText });
          logHistorialEntry({
            tarea_id: editingTask.id,
            accion: 'edited',
            contenido_previo: editingTask.contenido,
            contenido_nuevo: cleanText,
            usuario_id: uid,
            usuario_nombre: uname,
          }).catch(() => {});
        } else {
          await updateTareaSemanal(editingTask.id, {
            contenido: cleanText,
            prioridad: form.prioridad,
            fecha_tarea: chosenFecha,
            semana_lunes: getMonday(chosenFecha),
            id_ocupacion: form.idOcupacion || null,
            equipo_id: equipoIdPayload,
            solo_personal: isPersonal,
            usuario_id: uid,
            usuario_nombre: uname,
          });
        }
        toast.success('Tarea actualizada');
        addLocalHistory({
          accion: 'edited',
          contenido_previo: editingTask.contenido,
          contenido_nuevo: cleanText,
          usuario_nombre: uname,
          creado_en: new Date().toISOString(),
        });
        if (getMonday(chosenFecha) !== semana_lunes) {
          onDateChange?.(chosenFecha);
        }
        if (isMobile && !mobileShowAllDays) {
          setMobileDayIndex(isoToMobileDayIndex(chosenFecha));
        }
      } else {
        const daysToCreate = form.selectedDays.length > 0 ? form.selectedDays : [chosenFecha];
        const firstIso = String(daysToCreate[0] || chosenFecha).slice(0, 10);
        for (const day of daysToCreate) {
          await createTareaSemanal({
            semana_lunes: getMonday(day),
            fecha_tarea: day,
            contenido: cleanText,
            prioridad: form.prioridad,
            id_ocupacion: form.idOcupacion || null,
            equipo_id: equipoIdPayload,
            solo_personal: isPersonal,
            usuario_id: uid,
            usuario_nombre: uname,
          });
        }
        toast.success(`Tarea${daysToCreate.length > 1 ? 's' : ''} guardada${daysToCreate.length > 1 ? 's' : ''}`);
        addLocalHistory({
          accion: 'created',
          contenido_previo: null,
          contenido_nuevo: cleanText,
          usuario_nombre: uname,
          creado_en: new Date().toISOString(),
        });
        if (getMonday(firstIso) !== semana_lunes) {
          onDateChange?.(firstIso);
        }
        if (isMobile && !mobileShowAllDays) {
          setMobileDayIndex(isoToMobileDayIndex(firstIso));
        }
      }

      setSheetOpen(false);
      setEditingTask(null);
      await loadTareas(false);
      if (showHistorialRef.current) loadHistorial();
    } catch (err) {
      toast.error(editingTask ? 'Error al actualizar tarea' : 'Error al crear tarea');
      console.error('Error saving task:', err);
    } finally {
      setSavingSheet(false);
    }
  };

  const handleToggleComplete = async (tarea) => {
    if (!user || togglingIds.has(tarea.id)) return;
    const nextCompletada = !tarea.completada;

    setTogglingIds(prev => new Set(prev).add(tarea.id));
    setTareas(prev => prev.map(t => t.id === tarea.id ? {
      ...t,
      completada: nextCompletada ? 1 : 0,
      no_realizado: 0,
      completada_en: nextCompletada ? new Date().toISOString() : null,
    } : t));

    const uid = user.id || user._id || '';
    const uname = user.name || user.nombre || user.username || '';

    try {
      if (tarea._source === 'evento') {
        await updateTarea(tarea.id, { completada: nextCompletada });
        logHistorialEntry({
          tarea_id: tarea.id,
          accion: nextCompletada ? 'completed' : 'uncompleted',
          contenido_previo: tarea.contenido,
          contenido_nuevo: tarea.contenido,
          usuario_id: uid,
          usuario_nombre: uname,
        }).catch(() => {});
      } else {
        await updateTareaSemanal(tarea.id, {
          completada: nextCompletada,
          usuario_id: uid,
          usuario_nombre: uname,
        });
      }
      addLocalHistory({
        accion: nextCompletada ? 'completed' : 'uncompleted',
        contenido_previo: tarea.contenido,
        contenido_nuevo: tarea.contenido,
        usuario_nombre: uname,
        creado_en: new Date().toISOString(),
      });
      if (showHistorialRef.current) loadHistorial();
    } catch (err) {
      setTareas(prev => prev.map(t => t.id === tarea.id ? tarea : t));
      toast.error('Error al cambiar estado');
      console.error('Error toggling task:', err);
    } finally {
      setTogglingIds(prev => {
        const next = new Set(prev);
        next.delete(tarea.id);
        return next;
      });
    }
  };

  const handleDelete = async (tarea) => {
    if (!user) return;
    const uid = user.id || user._id || '';
    const uname = user.name || user.nombre || user.username || '';
    try {
      if (tarea._source === 'evento') {
        await deleteTarea(tarea.id);
        logHistorialEntry({
          tarea_id: tarea.id,
          accion: 'deleted',
          contenido_previo: tarea.contenido,
          contenido_nuevo: null,
          usuario_id: uid,
          usuario_nombre: uname,
        }).catch(() => {});
      } else {
        await deleteTareaSemanal(tarea.id, {
          usuario_id: uid,
          usuario_nombre: uname,
        });
      }
      toast.success('Tarea eliminada');
      addLocalHistory({
        accion: 'deleted',
        contenido_previo: tarea.contenido,
        contenido_nuevo: null,
        usuario_nombre: uname,
        creado_en: new Date().toISOString(),
      });
      await loadTareas(false);
      if (showHistorialRef.current) loadHistorial();
    } catch (err) {
      toast.error('Error al eliminar tarea');
      console.error('Error deleting task:', err);
    }
  };

  const canCompleteTask = (tarea) => {
    if (!user) return false;
    const uid = String(user.id || user._id || '');
    const isCreator = uid && String(tarea.usuario_id) === uid;
    if (tarea.equipo_id) {
      if (user?.teamId) {
        return Number(user.teamId) === Number(tarea.equipo_id);
      }
      return isCreator;
    }
    return isCreator;
  };

  // Búsqueda y filtro por equipo (sobre el universo semanal antes de dividir por estado)
  const baseScopedTareas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tareas.filter(t => {
      if (equipoFilter === 'personal' && t.equipo_id) return false;
      if (equipoFilter !== 'all' && equipoFilter !== 'personal' && Number(t.equipo_id) !== Number(equipoFilter)) return false;
      if (q) {
        const hay = `${t.contenido || ''} ${t.evento_institucion || ''} ${t.evento_salon || ''} ${t.usuario_nombre || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tareas, equipoFilter, searchQuery]);

  // Métricas globales siempre coherentes respecto a la semana/equipo/búsqueda
  const totalCount = baseScopedTareas.length;
  const completedCount = useMemo(() => baseScopedTareas.filter(t => t.completada).length, [baseScopedTareas]);
  const noRealizadoCount = useMemo(() => baseScopedTareas.filter(t => !t.completada && t.no_realizado).length, [baseScopedTareas]);
  const pendingCount = useMemo(() => baseScopedTareas.filter(t => !t.completada && !t.no_realizado).length, [baseScopedTareas]);
  const urgentPendingCount = useMemo(
    () => baseScopedTareas.filter(t => !t.completada && !t.no_realizado && t.prioridad === 'urgente').length,
    [baseScopedTareas]
  );
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredTareas = useMemo(() => {
    return baseScopedTareas.filter(t => {
      if (filterStatus === 'pendientes') return !t.completada && !t.no_realizado;
      if (filterStatus === 'completadas') return Boolean(t.completada);
      if (filterStatus === 'no_realizado') return !t.completada && Boolean(t.no_realizado);
      return true;
    });
  }, [baseScopedTareas, filterStatus]);

  const weekDays = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(semana_lunes + 'T12:00:00');
      d.setDate(d.getDate() + i);
      const iso = toLocalIso(d);
      const tareasDia = filteredTareas.filter(t => String(t.fecha_tarea || '').slice(0, 10) === iso);
      return { iso, label: `${DAY_LABELS[d.getDay()]} ${d.getDate()}`, tareas: tareasDia };
    });
    // Días con pendientes primero, luego orden cronológico
    return days.sort((a, b) => {
      const aHasPending = a.tareas.some(t => !t.completada && !t.no_realizado);
      const bHasPending = b.tareas.some(t => !t.completada && !t.no_realizado);
      if (aHasPending && !bHasPending) return -1;
      if (!aHasPending && bHasPending) return 1;
      return a.iso < b.iso ? -1 : 1;
    });
  }, [semana_lunes, filteredTareas]);

  // Navegar al primer día cronológico con tareas pendientes del evento
  useEffect(() => {
    if (!targetEventId || !tareas.length) return;
    const sortedChrono = [...weekDays].sort((a, b) => (a.iso < b.iso ? -1 : 1));
    for (const day of sortedChrono) {
      const hasPending = day.tareas.some(t =>
        String(t.id_ocupacion) === String(targetEventId) && !t.completada && !t.no_realizado
      );
      if (hasPending) {
        setMobileShowAllDays(false);
        setMobileDayIndex(isoToMobileDayIndex(day.iso));
        break;
      }
    }
    onTargetEventProcessed?.();
  }, [targetEventId, tareas, weekDays, setMobileDayIndex, onTargetEventProcessed]);

  // Enfocar automáticamente día y filtros cuando se abre desde una notificación (móvil & PC)
  const scrolledHighlightRef = useRef(null);
  useEffect(() => {
    if (!highlightTareaId) {
      scrolledHighlightRef.current = null;
      return;
    }
    if (!tareas.length) return;
    const targetTask = tareas.find(t => String(t.id) === String(highlightTareaId));
    if (!targetTask) return;

    const taskDate = String(targetTask.fecha_tarea || '').slice(0, 10);
    if (taskDate) {
      setMobileShowAllDays(false);
      setMobileDayIndex(isoToMobileDayIndex(taskDate));
    }
    // Asegurar que ningún filtro oculte la tarea resaltada
    setFilterStatus('todas');
    setSearchQuery('');
    setEquipoFilter('all');
  }, [highlightTareaId, tareas, setMobileDayIndex]);

  const todayIso = toLocalIso(new Date());
  const visibleDays = useMemo(() => {
    return weekDays
      .filter(day => !isMobile || mobileShowAllDays || day.iso === selectedMobileIso)
      .filter(day => (isMobile && !mobileShowAllDays) || !collapseNoPending || day.tareas.some(t => !t.completada && !t.no_realizado));
  }, [weekDays, isMobile, mobileShowAllDays, selectedMobileIso, collapseNoPending]);

  // Hacer scroll infalible una vez el elemento resaltado esté montado en el DOM
  useEffect(() => {
    if (!highlightTareaId || loading) return;
    if (scrolledHighlightRef.current === String(highlightTareaId)) return;

    let rafId = requestAnimationFrame(() => {
      const el = document.getElementById(`tarea-row-${highlightTareaId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        scrolledHighlightRef.current = String(highlightTareaId);
        if (onHighlightTareaProcessed) {
          setTimeout(onHighlightTareaProcessed, 7000);
        }
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [highlightTareaId, visibleDays, loading, onHighlightTareaProcessed]);

  useEffect(() => {
    if (setTaskCounts) {
      const counts = {};
      weekDays.forEach(day => {
        counts[day.iso] = day.tareas.length;
      });
      setTaskCounts(prev => {
        const hasChanged = Object.keys(counts).some(k => prev[k] !== counts[k]);
        return hasChanged ? counts : prev;
      });
    }
  }, [weekDays, setTaskCounts]);

  const filterChips = [
    { key: 'todas', label: 'Todas', count: totalCount },
    { key: 'pendientes', label: 'Pendientes', count: pendingCount },
    { key: 'completadas', label: 'Completadas', count: completedCount },
    { key: 'no_realizado', label: 'No realizadas', count: noRealizadoCount },
  ];

  const activeDayLabel = formatFechaCorta(isMobile && !mobileShowAllDays ? selectedMobileIso : selectedDate);

  return (
    <div className="wt-root">
      {/* ── 1. Resumen Semanal KPI + Barra de Progreso ── */}
      <section className="wt-summary-card">
        <div className="wt-summary-head">
          <div className="wt-summary-title">
            <span className="wt-summary-title-badge">
              <SvgCheckCircle size={15} />
            </span>
            <span>Resumen semanal de tareas</span>
          </div>
          <button type="button" className="wt-btn-history" onClick={handleToggleHistorial}>
            <span>{showHistorial ? 'Ocultar historial' : 'Historial'}</span>
            <SvgChevronRight size={12} />
          </button>
        </div>

        <div className={`wt-kpi-grid ${isMobile && noRealizadoCount > 0 ? 'has-overdue' : (!isMobile ? '' : 'cols-3')}`}>
          <div className="wt-kpi-box">
            <div>
              <span className="wt-kpi-label">Total</span>
              <div className="wt-kpi-value">{totalCount}</div>
            </div>
            <span className="wt-kpi-icon"><SvgClipboard size={15} /></span>
          </div>

          <div className="wt-kpi-box is-completed">
            <div>
              <span className="wt-kpi-label">Completadas</span>
              <div className="wt-kpi-value">{completedCount}</div>
            </div>
            <span className="wt-kpi-icon" style={{ color: '#10b981' }}><SvgCheckCircle size={15} /></span>
          </div>

          <div className="wt-kpi-box is-pending">
            <div>
              <span className="wt-kpi-label">Pendientes</span>
              <div className="wt-kpi-value">{pendingCount}</div>
            </div>
            <span className="wt-kpi-icon" style={{ color: '#f59e0b' }}><SvgClock size={15} /></span>
          </div>

          {(!isMobile || noRealizadoCount > 0) && (
            <div className={`wt-kpi-box ${noRealizadoCount > 0 ? 'is-overdue' : ''}`}>
              <div>
                <span className="wt-kpi-label">{isMobile ? 'Vencidas' : 'No realizadas'}</span>
                <div className="wt-kpi-value">{noRealizadoCount}</div>
              </div>
              <span className="wt-kpi-icon" style={{ color: noRealizadoCount > 0 ? '#f43f5e' : undefined }}><SvgAlert size={15} /></span>
            </div>
          )}
        </div>

        <div className="wt-progress-wrap">
          <div className="wt-progress-meta">
            <span>
              Progreso de cumplimiento ({completedCount} de {totalCount} ejecutadas
              {urgentPendingCount > 0 ? ` · ${urgentPendingCount} urgente${urgentPendingCount > 1 ? 's' : ''}` : ''})
            </span>
            <span className="wt-progress-pct">{progressPct}%</span>
          </div>
          <div className="wt-progress-track">
            <div className="wt-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </section>

      {/* ── 2. Quick Prompt Bar en Móvil (no invade el viewport) ── */}
      {isMobile && (
        <section className="wt-quick-prompt-card">
          <button type="button" className="wt-quick-prompt-btn" onClick={openCreateSheet}>
            <div className="wt-quick-prompt-left">
              <span className="wt-quick-plus"><SvgPlus size={16} /></span>
              <div className="wt-quick-text-wrap">
                <span className="wt-quick-title">Añadir nueva tarea...</span>
                <span className="wt-quick-sub">{activeDayLabel}</span>
              </div>
            </div>
            <span className="wt-quick-cta-pill">+ Crear</span>
          </button>
        </section>
      )}

      {/* ── 3. Barra de Filtros, Búsqueda y Nueva Tarea ── */}
      <div className="wt-toolbar">
        <div className="wt-toolbar-row">
          <div className="wt-filter-chips">
            {filterChips.map(c => (
              <button
                key={c.key}
                type="button"
                className={`wt-filter-pill ${filterStatus === c.key ? 'is-active' : ''}`}
                onClick={() => setFilterStatus(c.key)}
              >
                <span>{c.label}</span>
                <span className="wt-filter-count">{c.count}</span>
              </button>
            ))}

            {isMobile && (
              <button
                type="button"
                className={`wt-filter-pill ${mobileShowAllDays ? 'is-toggle-active' : ''}`}
                onClick={() => setMobileShowAllDays(prev => !prev)}
              >
                <SvgCalendar size={12} />
                <span>{mobileShowAllDays ? 'Solo este día' : 'Ver toda la semana'}</span>
              </button>
            )}

            {(!isMobile || mobileShowAllDays) && (
              <button
                type="button"
                className={`wt-filter-pill ${collapseNoPending ? 'is-toggle-active' : ''}`}
                onClick={() => setCollapseNoPending(prev => !prev)}
                title={collapseNoPending ? 'Mostrar todos los días' : 'Ocultar días sin tareas pendientes'}
              >
                <span>{collapseNoPending ? 'Mostrar todos' : 'Ocultar sin pendientes'}</span>
              </button>
            )}
          </div>

          {!isMobile && (
            <button type="button" className="wt-btn-primary" onClick={openCreateSheet}>
              <SvgPlus size={15} />
              <span>Nueva Tarea</span>
            </button>
          )}
        </div>

        {!isMobile && (
          <div className="wt-controls-bar">
            <div className="wt-search-wrap">
              <span className="wt-search-icon"><SvgSearch size={14} /></span>
              <input
                type="text"
                className="wt-search-input"
                placeholder="Buscar por tarea, evento o creador..."
                value={searchQuery ?? ''}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="wt-select-filter"
              value={equipoFilter ?? 'all'}
              onChange={(e) => setEquipoFilter(e.target.value)}
            >
              <option value="all">Todos los equipos y personales</option>
              <option value="personal">Solo tareas personales</option>
              {equipos.map(eq => (
                <option key={eq.id} value={String(eq.id)}>{eq.nombre}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* ── 4. Panel de Historial ── */}
      {showHistorial && (
        <div className="wt-history-panel">
          <div style={{ fontWeight: 700, color: 'var(--text-main, #0f172a)', marginBottom: '8px', fontSize: '12.5px' }}>
            Historial de cambios de la semana
          </div>
          {histLoading ? (
            <span style={{ color: 'var(--text-muted, #64748b)' }}>Cargando historial...</span>
          ) : historial.length === 0 ? (
            <span style={{ color: 'var(--text-muted, #64748b)', fontStyle: 'italic' }}>Sin cambios registrados esta semana</span>
          ) : (
            historial.map(h => (
              <div key={h.id} style={{
                display: 'flex', alignItems: 'flex-start', gap: '8px',
                padding: '7px 0', borderBottom: '1px solid var(--border, #f1f5f9)',
              }}>
                <span style={{
                  padding: '2px 7px', borderRadius: '5px', fontSize: '10px',
                  fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0,
                  background: h.accion === 'deleted' ? 'var(--danger-bg, #ffe4e6)' : h.accion === 'completed' ? 'var(--success-bg, #dcfce7)' : 'var(--surface-2, #f1f5f9)',
                  color: h.accion === 'deleted' ? '#e11d48' : h.accion === 'completed' ? '#047857' : 'var(--text-secondary, #475569)',
                }}>
                  {ACCION_LABELS[h.accion] || h.accion}
                </span>
                <span style={{ flex: 1, color: 'var(--text-main, #0f172a)', minWidth: 0 }}>
                  {h.accion === 'deleted' ? (
                    <span style={{ textDecoration: 'line-through', color: 'var(--text-muted, #64748b)' }}>{h.contenido_previo}</span>
                  ) : h.accion === 'edited' ? (
                    <span>"{h.contenido_previo}" → "{h.contenido_nuevo}"</span>
                  ) : (
                    <span>{h.contenido_nuevo || h.contenido_previo}</span>
                  )}
                </span>
                <span style={{ color: 'var(--text-muted, #64748b)', fontSize: '10.5px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {h.usuario_nombre} · {formatHora(h.creado_en)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── 5. Listado de Tareas por Día ── */}
      {loading ? (
        <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted, #64748b)', fontSize: '13px' }}>
          Cargando tareas de la semana...
        </div>
      ) : (
        <div className="wt-days-stack">
          {visibleDays.length === 0 ? (
            <div className="wt-day-empty">
              <span>No hay días con tareas pendientes bajo los filtros actuales</span>
            </div>
          ) : (
            visibleDays.map(day => {
              const isToday = day.iso === todayIso;
              const pendingDay = day.tareas.filter(t => !t.completada && !t.no_realizado).length;
              const doneDay = day.tareas.filter(t => t.completada).length;
              const allDone = day.tareas.length > 0 && pendingDay === 0 && doneDay === day.tareas.length;

              return (
                <section key={day.iso} className="wt-day-group">
                  <div className="wt-day-group-head">
                    <div className="wt-day-group-title">
                      <span className={`wt-day-dot ${isToday ? 'is-today' : pendingDay > 0 ? 'has-pending' : allDone ? 'all-done' : ''}`} />
                      <span>{formatFechaCorta(day.iso)}</span>
                    </div>
                    <span className={`wt-day-badge ${pendingDay > 0 ? 'has-pending' : allDone ? 'all-done' : ''}`}>
                      {day.tareas.length === 0
                        ? '0 tareas'
                        : pendingDay > 0
                          ? `${pendingDay} de ${day.tareas.length} pendiente${pendingDay > 1 ? 's' : ''}`
                          : `${doneDay} de ${day.tareas.length} completada${doneDay > 1 ? 's' : ''}`}
                    </span>
                  </div>

                  {day.tareas.length === 0 ? (
                    <div className="wt-day-empty">
                      <span>Sin tareas programadas para este día</span>
                    </div>
                  ) : (
                    <div className="wt-cards-list">
                      {day.tareas.map(t => {
                        const isCompleted = Boolean(t.completada);
                        const isOverdue = !isCompleted && Boolean(t.no_realizado);
                        const isUrgent = t.prioridad === 'urgente';
                        const isImportant = t.prioridad === 'importante';
                        const isHighlighted = String(highlightTareaId) === String(t.id);
                        const isToggling = togglingIds.has(t.id);
                        const canToggle = canCompleteTask(t);
                        const eq = equipos.find(e => e.id === t.equipo_id);
                        const isMyTeam = Boolean(eq && user?.teamId && Number(user.teamId) === Number(t.equipo_id));

                        const cardClasses = [
                          'wt-task-card',
                          isCompleted ? 'is-completed' : '',
                          isOverdue ? 'is-overdue' : '',
                          isUrgent ? 'is-urgent' : '',
                          isHighlighted ? 'is-highlighted' : '',
                          isToggling ? 'is-toggling' : '',
                        ].filter(Boolean).join(' ');

                        return (
                          <article id={`tarea-row-${t.id}`} key={t.id} className={cardClasses}>
                            <div className="wt-task-accent" />

                            {canToggle ? (
                              <button
                                type="button"
                                className={`wt-check-btn ${isCompleted ? 'is-done' : isOverdue ? 'is-overdue' : ''}`}
                                disabled={isToggling}
                                onClick={() => handleToggleComplete(t)}
                                title={isCompleted ? 'Desmarcar tarea' : 'Marcar como completada'}
                                aria-label={isCompleted ? 'Desmarcar tarea' : 'Marcar como completada'}
                              >
                                <SvgCheck size={14} />
                              </button>
                            ) : (
                              <span
                                className={`wt-check-btn ${isCompleted ? 'is-done' : isOverdue ? 'is-overdue' : ''}`}
                                style={{ cursor: 'default', opacity: isCompleted ? 1 : 0.45 }}
                                title="Asignada a otro equipo"
                              >
                                {isCompleted && <SvgCheck size={14} />}
                              </span>
                            )}

                            <div className="wt-task-main">
                              <div className="wt-task-top">
                                <div className="wt-task-title-row">
                                  <span className={`wt-status-pill ${isCompleted ? 'is-done' : isOverdue ? 'is-overdue' : 'is-pending'}`}>
                                    {isCompleted ? 'Completada' : isOverdue ? 'No realizada' : 'Pendiente'}
                                  </span>

                                  {!isCompleted && (isUrgent || isImportant) && (
                                    <span className={`wt-priority-pill ${isUrgent ? 'urgente' : 'importante'}`}>
                                      {isUrgent ? 'Urgente' : 'Importante'}
                                    </span>
                                  )}

                                  <span className="wt-task-title">{t.contenido}</span>
                                </div>
                              </div>

                              <div className="wt-task-meta">
                                {(t.evento_institucion || t.id_ocupacion) && (
                                  <span className="wt-event-chip">
                                    <SvgCalendar size={11} />
                                    <span>{t.evento_institucion || 'Evento'}{t.evento_salon ? ` · ${t.evento_salon}` : ''}</span>
                                  </span>
                                )}

                                {eq ? (
                                  <span className={`wt-team-chip ${isMyTeam ? 'is-mine' : ''}`}>
                                    {eq.nombre}
                                  </span>
                                ) : (
                                  <span className="wt-team-chip is-personal">Personal</span>
                                )}
                              </div>

                              <div className="wt-task-footer">
                                <div className="wt-creator">
                                  <span className="wt-avatar">{getInitials(t.usuario_nombre)}</span>
                                  <span>{t.usuario_nombre || 'Sin responsable'}</span>
                                </div>

                                <div className="wt-actions">
                                  <button type="button" className="wt-action-btn" onClick={() => openEditSheet(t)}>
                                    <SvgEdit size={12} />
                                    <span>Editar</span>
                                  </button>
                                  <button type="button" className="wt-action-btn is-delete" onClick={() => handleDelete(t)}>
                                    <SvgTrash size={12} />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* ── 6. Floating Action Button Móvil (montado en document.body vía Portal) ── */}
      {isMobile && !sheetOpen && showFloatingFab && createPortal(
        <button
          type="button"
          className="wt-mobile-fab"
          onClick={openCreateSheet}
          aria-label="Nueva Tarea"
        >
          <SvgPlus size={16} />
          <span>Nueva Tarea</span>
        </button>,
        document.body
      )}

      {/* ── 7. Bottom Sheet (Móvil) / Modal (Desktop) montado en document.body ── */}
      {sheetOpen && createPortal(
        <div className="wt-portal-backdrop" onClick={closeSheet}>
          <div className="wt-portal-dialog" onClick={(e) => e.stopPropagation()}>
            {isMobile && <div className="wt-sheet-handle" onClick={closeSheet} />}

            <div className="wt-dialog-header">
              <div>
                <span className="wt-dialog-kicker">Jardines del Lago</span>
                <h2 className="wt-dialog-title">
                  {editingTask ? 'Editar Tarea' : 'Nueva Tarea'}
                </h2>
              </div>
              <button type="button" className="wt-dialog-close" onClick={closeSheet} aria-label="Cerrar">
                <SvgX size={16} />
              </button>
            </div>

            <form className="wt-form" onSubmit={handleSubmitSheet}>
              <div>
                <label className="wt-field-label" htmlFor="wt-task-desc">
                  Descripción de la tarea *
                </label>
                <input
                  id="wt-task-desc"
                  ref={titleInputRef}
                  type="text"
                  className="wt-input"
                  placeholder="Ej. Revisar audio e iluminación en jardín central..."
                  value={form.contenido ?? ''}
                  onChange={(e) => setForm(prev => ({ ...prev, contenido: e.target.value }))}
                  required
                />
              </div>

              {editingTask?._source === 'evento' ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontStyle: 'italic' }}>
                  Tarea rápida ligada a un evento: solo se puede editar la descripción.
                </div>
              ) : (
                <>
                  <div className="wt-form-row-2">
                    <div>
                      <label className="wt-field-label" htmlFor="wt-task-date">
                        Fecha programada
                      </label>
                      <input
                        id="wt-task-date"
                        type="date"
                        className="wt-input"
                        value={form.fecha ?? ''}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setForm(prev => ({
                            ...prev,
                            fecha: nextVal,
                            idOcupacion: '',
                            selectedDays: [],
                          }));
                        }}
                        required
                      />
                    </div>

                    <div>
                      <label className="wt-field-label" htmlFor="wt-task-team">
                        Asignar a
                      </label>
                      <select
                        id="wt-task-team"
                        className="wt-select"
                        value={form.equipoValue ?? 'personal'}
                        onChange={(e) => setForm(prev => ({ ...prev, equipoValue: e.target.value }))}
                      >
                        <option value="personal">Solo para mí (Personal)</option>
                        {equipos.map(eq => (
                          <option key={eq.id} value={String(eq.id)}>Equipo: {eq.nombre}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="wt-field-label">Prioridad</span>
                    <div className="wt-priority-grid">
                      {PRIORITY_OPTIONS.map(opt => (
                        <button
                          key={opt.key}
                          type="button"
                          className={`wt-prio-btn ${opt.key} ${form.prioridad === opt.key ? 'is-active' : ''}`}
                          onClick={() => setForm(prev => ({ ...prev, prioridad: opt.key }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="wt-field-label" htmlFor="wt-task-event">
                      Vincular a evento del día (opcional)
                    </label>
                    <select
                      id="wt-task-event"
                      className="wt-select"
                      value={form.idOcupacion ?? ''}
                      onChange={(e) => setForm(prev => ({
                        ...prev,
                        idOcupacion: e.target.value,
                        selectedDays: [],
                      }))}
                    >
                      <option value="">Sin evento (Tarea general)</option>
                      {uniqueEvents.map(ev => (
                        <option key={ev.Idocupacion ?? `${ev.Institucion}-${ev.Salon}`} value={ev.Idocupacion}>
                          {ev.Institucion || '—'} · {ev.Salon || '—'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!editingTask && diasEvento.length > 1 && (
                    <div>
                      <span className="wt-field-label">Aplicar a varios días del evento (opcional)</span>
                      <div className="wt-multiday-wrap">
                        {diasEvento.map(day => {
                          const checked = form.selectedDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              className={`wt-multiday-chip ${checked ? 'is-active' : ''}`}
                              onClick={() => {
                                setForm(prev => ({
                                  ...prev,
                                  selectedDays: prev.selectedDays.includes(day)
                                    ? prev.selectedDays.filter(d => d !== day)
                                    : [...prev.selectedDays, day],
                                }));
                              }}
                            >
                              {checked ? '✓ ' : ''}{new Date(day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="wt-dialog-actions">
                <button type="button" className="wt-btn-cancel" onClick={closeSheet} disabled={savingSheet}>
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="wt-btn-submit"
                  disabled={savingSheet || !user || !String(form.contenido || '').trim()}
                >
                  <SvgCheck size={15} />
                  <span>{savingSheet ? 'Guardando...' : editingTask ? 'Guardar Cambios' : 'Guardar Tarea'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
