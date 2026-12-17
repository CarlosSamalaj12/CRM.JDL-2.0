import React, { useState, useEffect, useRef, useMemo } from 'react';
import ReactDOM from 'react-dom';
import { getCachedStateSnapshot, getSettingApi } from '../../services/stateService';
import { toast, modernConfirm } from '../../utils/toast';
import { APP_EVENT_OPEN_EVENT_CHECKLIST } from '../../utils/appEvents';
import { isEventSeriesInPast } from '../../utils/eventSeriesInPast';
import authService from '../../services/authService';
import api from '../../services/api';
import checklistService from '../../services/checklistService';
import { RATING_LEVELS, formatChecklistPublicUrl, EVALUATION_UNLOCK_PIN, normalizeRole, buildHistoryEntry, TAB_OPERATIVA, TAB_EVALUACION } from './checklist/checklistUtils';
export { default as ChecklistTemplateEditor } from './checklist/ChecklistTemplateEditor';
import ChecklistModalContent from './checklist/ChecklistModalContent';
import ChecklistSubModals from './checklist/ChecklistSubModals';

/* ══════════════════════════════════════════════
   EDITOR INLINE DE PLANTILLAS (mismo estilo que los demás settings)
   ══════════════════════════════════════════════ */

/* ══════════════════════════════════════════════
   COMPONENTE PRINCIPAL — solo mantiene el Modal
   del Event Checklist (abierto desde el calendario)
   ══════════════════════════════════════════════ */

export default function SettingsChecklist() {
  const checklistModalRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoadingChecklist, setIsLoadingChecklist] = useState(false);
  const styleElRef = useRef(null);

  // Inyectar/remover estilos del modal directamente en <head> y bloquear scroll del body
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      // Crear el elemento <style> si no existe
      if (!styleElRef.current) {
        const el = document.createElement('style');
        el.id = 'checklist-modal-styles';
        el.textContent = `
          @keyframes checklist-spin { to { transform: rotate(360deg); } }
          #eventChecklistBackdrop {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            height: 100dvh !important;
            margin: 0 !important;
            padding: 0 !important;
            z-index: 999999 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: rgba(15,23,42,0.6) !important;
            overflow: hidden !important;
          }
          #eventChecklistBackdrop > [role="dialog"] {
            width: min(94vw, 840px) !important;
            height: min(92vh, 880px) !important;
            height: min(92dvh, 880px) !important;
            max-width: 100vw !important;
            max-height: 100dvh !important;
            margin: 0 auto !important;
            border-radius: 16px !important;
            background: #ffffff !important;
            box-shadow: 0 20px 50px rgba(15,23,42,0.2) !important;
            display: flex !important;
            flex-direction: column !important;
            overflow: hidden !important;
            position: relative !important;
          }
          #eventChecklistBackdrop .checklist-body {
            flex: 1 1 0% !important;
            min-height: 0 !important;
            overflow-y: auto !important;
            overflow-x: hidden !important;
            -webkit-overflow-scrolling: touch !important;
            overscroll-behavior: contain !important;
            padding: 14px 16px 20px !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 12px !important;
            background: #f8fafd !important;
          }
          @media (max-width: 900px) {
            #eventChecklistBackdrop {
              align-items: stretch !important;
              justify-content: stretch !important;
              padding: 0 !important;
            }
            #eventChecklistBackdrop > [role="dialog"] {
              width: 100vw !important;
              height: 100dvh !important;
              height: 100vh !important;
              max-width: 100vw !important;
              max-height: 100dvh !important;
              border-radius: 0 !important;
              border: none !important;
              box-shadow: none !important;
              position: fixed !important;
              inset: 0 !important;
            }
            #eventChecklistBackdrop .checklist-body {
              padding: 12px 14px 24px !important;
            }
            #eventChecklistBackdrop select,
            #eventChecklistBackdrop input,
            #eventChecklistBackdrop textarea {
              font-size: 16px !important;
            }
          }
        `;
        document.head.appendChild(el);
        styleElRef.current = el;
      }
    } else {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
      if (!document.querySelector('.swal2-container')) {
        document.body.classList.remove('swal2-shown', 'swal2-height-auto', 'swal2-iosfix');
        document.documentElement.classList.remove('swal2-shown', 'swal2-height-auto', 'swal2-iosfix');
      }
      if (styleElRef.current && document.head.contains(styleElRef.current)) {
        document.head.removeChild(styleElRef.current);
        styleElRef.current = null;
      }
    }
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
      if (styleElRef.current && document.head.contains(styleElRef.current)) {
        document.head.removeChild(styleElRef.current);
        styleElRef.current = null;
      }
    };
  }, [isOpen]);


  const [templates, setTemplates] = useState([]);
  const [savingOp, setSavingOp] = useState(false);
  const [savingEv, setSavingEv] = useState(false);
  const [evtId, setEvtId] = useState(null);
  // Public link management (link para que el cliente llene Evaluación sin login)
  const [publicLinks, setPublicLinks] = useState([]);
  const [publicLinksLoading, setPublicLinksLoading] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [lastGeneratedUrl, setLastGeneratedUrl] = useState(null);
  const [publicLinksError, setPublicLinksError] = useState(null);
  const [evtData, setEvtData] = useState(null);
  const [activeTab, setActiveTab] = useState(TAB_OPERATIVA);
  const [currentUser, setCurrentUser] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [pastEventEditGraceDays, setPastEventEditGraceDays] = useState(0);
  // Snapshot de events cargado al abrir el modal. Lo usamos para que
  // isEventSeriesInPast vea la serie completa (mismo groupId) en cada render
  // sin volver a llamar a loadCrmState(). Es estable mientras el modal está
  // abierto; al reabrir el modal se refresca desde el state.
  const [events, setEvents] = useState([]);

  // Operativa checklist
  const [opTplIds, setOpTplIds] = useState([]); // array de ids; soporta múltiples plantillas
  const [opNotes, setOpNotes] = useState('');
  const [opItems, setOpItems] = useState([]);
  const [opHistory, setOpHistory] = useState([]);

  // Evaluacion checklist
  const [evTplIds, setEvTplIds] = useState([]); // array de ids; soporta múltiples plantillas
  const [evNotes, setEvNotes] = useState('');
  const [evItems, setEvItems] = useState([]);
  const [evHistory, setEvHistory] = useState([]);

  const isReadOnly = currentUser?.rol === 'Coordinador' && !currentUser?.canUseChecklist;

  // Lock + PIN para re-editar la Evaluación después de guardada
  const [isEvLocked, setIsEvLocked] = useState(false);
  const [showPinDialog, setShowPinDialog] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinDisplay, setPinDisplay] = useState('');
  const [pinError, setPinError] = useState('');
  // ID del item al que se le hace focus (flash) cuando falla la validación al guardar
  const [flashItemId, setFlashItemId] = useState(null);
  const flashTimerRef = useRef(null);
  const [expandedNoteItemIds, setExpandedNoteItemIds] = useState(new Set());

  // Combinar el read-only del rol con el lock post-guardado
  const isEvReadOnly = isReadOnly || isEvLocked;
  const canUnlockEv = currentUser?.rol === 'Admin' && isEvLocked && !isReadOnly;

  // Lock de Operativa: si TODA la serie del evento terminó (último día + grace),
  // el check list queda BLOQUEADO PERMANENTEMENTE (no se puede desbloquear, ni
  // siquiera con PIN). Esto preserva la inmutabilidad de los check lists de
  // eventos ya finalizados, mientras permite editar durante el evento.
  // Se considera la serie completa (mismo groupId), no solo el slot abierto,
  // para que un evento multi-día no se bloquee apenas arranque el día 2.
  const isEventPast = useMemo(
    () => isEventSeriesInPast(events, evtId, pastEventEditGraceDays),
    [events, evtId, pastEventEditGraceDays]
  );
  const isOpLocked = isEventPast && opItems.length > 0;
  const isOpReadOnly = isReadOnly || isOpLocked;

  // Helper para el read-only de los items (rating, status, comentario) según la pestaña activa.
  // El lock de Evaluación (isEvLocked) sí bloquea la edición de items ya calificados,
  // pero NO bloquea la gestión de plantillas (agregar/quitar), para que el usuario pueda
  // cargar más check lists en un evento cuya primera plantilla ya fue completada.
  const activeReadOnly = activeTab === TAB_EVALUACION ? isEvReadOnly : isOpReadOnly;
  // Para la UI de plantillas (chips, dropdown, "Quitar todas"): el lock de Evaluación
  // NO aplica, solo el rol de Coordinador y el lock de Operativa por evento pasado.
  const activeTplsReadOnly = isReadOnly || (activeTab === TAB_OPERATIVA ? isOpLocked : false);

  const s = {
    label: { fontSize: '0.7rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em', display: 'block', marginBottom: '4px' },
    input: { width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1.5px solid #d1d9e6', background: '#ffffff', color: '#0f172a', fontSize: '0.83rem', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' },
    select: { width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #d1d9e6', background: '#ffffff', color: '#0f172a', fontSize: '0.83rem', cursor: 'pointer', fontFamily: 'inherit', minHeight: '44px', WebkitAppearance: 'menulist', appearance: 'menulist' },
  };

  // Carga y sincronización atómica de datos de checklist del evento
  const loadEventData = React.useCallback(async (id, { keepActiveTab = false, openModal = true, initialEventData = null } = {}) => {
    if (!id) return;
    if (openModal) {
      setEvtId(id);
      if (initialEventData) setEvtData(initialEventData);
      setIsOpen(true);
      setIsLoadingChecklist(true);
      setPublicLinks([]);
      setLastGeneratedUrl(null);
      setPublicLinksError(null);
    }
    try {
      const user = authService.getCurrentUser();
      setCurrentUser(user ? { ...user, rol: normalizeRole(user.role) } : null);

      // 1. Obtener plantillas, gracia y serie desde snapshot en memoria (0 ms, 0 bytes de red)
      let tpls = templates;
      let graceDays = pastEventEditGraceDays;
      let eventFound = initialEventData || evtData;
      let hasGraceFromCache = false;
      let hasEventsFromCache = false;

      const cached = getCachedStateSnapshot();
      if (cached) {
        if (Array.isArray(cached.checklistTemplates) && cached.checklistTemplates.length > 0) {
          tpls = cached.checklistTemplates;
          setTemplates(tpls);
        }
        if (cached.pastEventEditGraceDays !== undefined) {
          graceDays = Number(cached.pastEventEditGraceDays || 0);
          setPastEventEditGraceDays(graceDays);
          hasGraceFromCache = true;
        }
        if (Array.isArray(cached.events) && cached.events.length > 0) {
          setEvents(cached.events);
          hasEventsFromCache = true;
          const fromEvents = cached.events.find(x => String(x.id) === String(id) || String(x.Idocupacion || '') === String(id));
          if (fromEvents) {
            eventFound = { ...fromEvents, ...(eventFound || {}) };
          }
        }
      }

      // Cargar en paralelo solo los recursos atómicos faltantes (nunca GET /api/state)
      const [tplsRes, graceRes, reservationRes] = await Promise.all([
        (!Array.isArray(tpls) || tpls.length === 0)
          ? checklistService.getPlantillas().catch(() => null)
          : Promise.resolve(null),
        !hasGraceFromCache
          ? getSettingApi('pastEventEditGraceDays', 0).catch(() => null)
          : Promise.resolve(null),
        !hasEventsFromCache
          ? api.get('/api/events/' + encodeURIComponent(id) + '/reservation').catch(() => null)
          : Promise.resolve(null),
      ]);

      if (Array.isArray(tplsRes) && tplsRes.length > 0) {
        tpls = tplsRes;
        setTemplates(tpls);
      }
      if (graceRes !== null && graceRes !== undefined) {
        graceDays = Number(graceRes || 0);
        setPastEventEditGraceDays(graceDays);
      }
      if (Array.isArray(reservationRes?.expandedEvents) && reservationRes.expandedEvents.length > 0) {
        setEvents(reservationRes.expandedEvents);
        const fromSeries = reservationRes.expandedEvents.find(
          x => String(x.id) === String(id) || String(x.Idocupacion || '') === String(id)
        ) || reservationRes.expandedEvents[0];
        if (fromSeries) {
          eventFound = { ...fromSeries, ...(eventFound || {}) };
        }
      }

      // Si aún no tenemos datos del evento o falta título/institución, consultar endpoint puntual del evento (~5 KB)
      const hasTitle = eventFound && (eventFound.Institucion || eventFound.nombre_evento || eventFound.eventName || (eventFound.name && eventFound.name !== '(sin nombre)'));
      if (!hasTitle) {
        try {
          const evtRes = await api.get('/api/events/' + encodeURIComponent(id));
          if (evtRes && (evtRes.id || evtRes.Idocupacion || evtRes.Institucion)) {
            eventFound = { ...(eventFound || {}), ...evtRes };
          }
        } catch (_) {}
      }

      setEvtId(id);
      setEvtData(eventFound || null);

      // 2. Consulta DIRECTA y ATÓMICA del checklist de este evento exclusivamente (~3 KB)
      let raw = null;
      try {
        const atomicRes = await api.get('/api/events/' + encodeURIComponent(id) + '/checklist');
        if (atomicRes?.checklist) {
          raw = atomicRes.checklist;
        }
      } catch (_) {}

      if (!raw && eventFound?.checklist) {
        raw = eventFound.checklist;
      }

      // Migración si fuera formato antiguo
      if (raw && !raw[TAB_OPERATIVA] && !raw[TAB_EVALUACION] && Array.isArray(raw.items)) {
        const opItems = raw.items.filter(i => i.sectionType !== TAB_EVALUACION);
        const evItems = raw.items.filter(i => i.sectionType === TAB_EVALUACION);
        raw = {
          [TAB_OPERATIVA]: { templateId: raw.templateId, notes: raw.notes, items: opItems, history: [] },
          [TAB_EVALUACION]: { templateId: null, notes: '', items: evItems, history: [] },
        };
        try {
          await api.put('/api/events/' + encodeURIComponent(id) + '/checklist', { checklist: raw });
        } catch (_) {}
      }

      const op = raw?.[TAB_OPERATIVA] || {};
      const evTabData = raw?.[TAB_EVALUACION] || {};
      const opTplIds = Array.isArray(op.templateIds) ? op.templateIds.map(String)
                     : op.templateId ? [String(op.templateId)] : [];
      const evTplIds = Array.isArray(evTabData.templateIds) ? evTabData.templateIds.map(String)
                     : evTabData.templateId ? [String(evTabData.templateId)] : [];
      setOpTplIds(opTplIds);
      setOpNotes(op.notes || '');

      const mergeWithMultipleTemplates = (savedItems, templateIds, sectionTypeFilter) => {
        if (!Array.isArray(templateIds) || templateIds.length === 0) return savedItems;
        const allTplItems = [];
        for (const tId of templateIds) {
          const tpl = tpls.find(t => String(t.id) === String(tId));
          if (!tpl) continue;
          const sectionsForType = (tpl.sections || []).filter(
            s => (s.type || TAB_OPERATIVA) === sectionTypeFilter
          );
          for (const sec of sectionsForType) {
            for (const item of (sec.items || [])) {
              allTplItems.push({
                id: item.id,
                text: item.text,
                sectionName: sec.name,
                sectionType: sec.type || TAB_OPERATIVA,
                templateId: Number(tId),
                templateName: tpl.name,
                type: item.type || undefined,
                status: 'pendiente',
                rating: null,
                comment: '',
              });
            }
          }
        }
        const savedIds = new Set((savedItems || []).map(i => String(i.id ?? i.itemId)));
        const patched = (savedItems || []).map(item => {
          const itemIdStr = String(item.id ?? item.itemId);
          const match = allTplItems.find(x => String(x.id) === itemIdStr);
          if (!match) return item;
          return {
            ...item,
            id: item.id ?? item.itemId,
            itemId: item.itemId ?? item.id,
            text: item.text || match.text,
            sectionName: item.sectionName || match.sectionName,
            comment: item.comment || item.comentario || '',
            comentario: item.comentario || item.comment || '',
            templateId: match.templateId,
            templateName: match.templateName,
            type: match.type || item.type,
          };
        });
        const newItems = allTplItems.filter(i => !savedIds.has(String(i.id)));
        return [...patched, ...newItems];
      };

      const hasSavedEvRatings = Array.isArray(evTabData.items) && evTabData.items.some(
        it => it.rating !== null && it.rating !== undefined
      );
      const hasEvNotes = !!(evTabData.notes && String(evTabData.notes).trim().length > 0);
      const hasEvHistory = Array.isArray(evTabData.history) && evTabData.history.length > 0;
      const evHasData = hasSavedEvRatings || hasEvNotes || hasEvHistory;

      let validEvTplIds = evTplIds;
      if (!evHasData) {
        validEvTplIds = evTplIds.filter(tid => {
          const tpl = tpls.find(t => String(t.id) === String(tid));
          return tpl && tpl.active !== false;
        });
      }

      const hasSavedOpProgress = Array.isArray(op.items) && op.items.some(
        it => it.status && it.status !== 'pendiente'
      );
      const hasOpNotes = !!(op.notes && String(op.notes).trim().length > 0);
      const hasOpHistory = Array.isArray(op.history) && op.history.length > 0;
      const opHasData = hasSavedOpProgress || hasOpNotes || hasOpHistory;

      let validOpTplIds = opTplIds;
      if (!opHasData) {
        validOpTplIds = opTplIds.filter(tid => {
          const tpl = tpls.find(t => String(t.id) === String(tid));
          return tpl && tpl.active !== false;
        });
      }

      let resolvedOpItems = validOpTplIds.length
        ? mergeWithMultipleTemplates(op.items || [], validOpTplIds, TAB_OPERATIVA)
        : (opHasData ? (op.items || []) : []);
      let resolvedEvItems = validEvTplIds.length
        ? mergeWithMultipleTemplates(evTabData.items || [], validEvTplIds, TAB_EVALUACION)
        : (evHasData ? (evTabData.items || []) : []);

      if (validOpTplIds.length === 0 && !resolvedOpItems.length && tpls.length > 0) {
        const firstWithOp = tpls.find(t =>
          t.active !== false &&
          (t.sections || []).some(s => (s.type || TAB_OPERATIVA) === TAB_OPERATIVA)
        );
        if (firstWithOp) {
          const tid = String(firstWithOp.id);
          validOpTplIds = [tid];
          const opSections = (firstWithOp.sections || []).filter(s => (s.type || TAB_OPERATIVA) === TAB_OPERATIVA);
          resolvedOpItems = opSections.flatMap(s =>
            (s.items || []).map(item => ({
              id: item.id, text: item.text, sectionName: s.name,
              sectionType: s.type || TAB_OPERATIVA,
              templateId: Number(tid), templateName: firstWithOp.name,
              type: item.type || undefined,
              status: 'pendiente', rating: null, comment: ''
            }))
          );
        }
      }

      if (validEvTplIds.length === 0 && (!resolvedEvItems.length || !hasSavedEvRatings) && tpls.length > 0) {
        const firstWithEv = tpls.find(t =>
          t.active !== false &&
          (t.sections || []).some(s => (s.type || TAB_OPERATIVA) === TAB_EVALUACION)
        );
        if (firstWithEv) {
          const tid = String(firstWithEv.id);
          validEvTplIds = [tid];
          const evSections = (firstWithEv.sections || []).filter(s => (s.type || TAB_OPERATIVA) === TAB_EVALUACION);
          resolvedEvItems = evSections.flatMap(s =>
            (s.items || []).map(item => ({
              id: item.id, text: item.text, sectionName: s.name,
              sectionType: s.type || TAB_OPERATIVA,
              templateId: Number(tid), templateName: firstWithEv.name,
              type: item.type || undefined,
              status: 'pendiente', rating: null, comment: ''
            }))
          );
        }
      }

      setOpTplIds(validOpTplIds);
      setOpItems(resolvedOpItems);
      setOpHistory(op.history || []);
      setOpNotes(op.notes || '');

      setEvTplIds(validEvTplIds);
      setEvNotes(evTabData.notes || '');
      setEvItems(resolvedEvItems);
      setEvHistory(evTabData.history || []);

      if (!keepActiveTab) {
        setActiveTab(TAB_OPERATIVA);
      }

      if (openModal) {
        setPublicLinks([]);
        setLastGeneratedUrl(null);
        setPublicLinksError(null);
      }

      const hasSavedRatings = resolvedEvItems.length > 0
        && resolvedEvItems.some(it => it.rating !== null && it.rating !== undefined);
      setIsEvLocked(hasSavedRatings);
      setShowPinDialog(false);
      setPinInput('');
      setPinError('');

      if (openModal) {
        setIsOpen(true);
      }
    } catch (err) {
      console.error(err);
      toast('Error al abrir checklist');
    } finally {
      setIsLoadingChecklist(false);
    }
  }, [templates, pastEventEditGraceDays, evtData]);

  // ── Helpers para links públicos de evaluación ──────────────────────────
  const loadPublicLinks = React.useCallback(async (eventoId) => {
    if (!eventoId) { setPublicLinks([]); return; }
    setPublicLinksLoading(true);
    setPublicLinksError(null);
    try {
      const token = localStorage.getItem('token');
      const r = await fetch(`/api/events/${encodeURIComponent(eventoId)}/checklist-public-links`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'omit',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setPublicLinksError(data?.message || 'No se pudieron cargar los links públicos.');
        setPublicLinks([]);
        return;
      }
      const formatted = (Array.isArray(data.links) ? data.links : []).map(l => ({
        ...l,
        url: formatChecklistPublicUrl(l.url, l.token),
      }));
      setPublicLinks(formatted);
    } catch (_err) {
      setPublicLinksError('Error de red al cargar los links públicos.');
      setPublicLinks([]);
    } finally {
      setPublicLinksLoading(false);
    }
  }, []);

  useEffect(() => {
    const handler = (e) => {
      const id = e?.detail?.eventId;
      const initialEventData = e?.detail?.eventData || null;
      if (id) loadEventData(id, { keepActiveTab: false, openModal: true, initialEventData });
    };
    window.addEventListener(APP_EVENT_OPEN_EVENT_CHECKLIST, handler);
    return () => window.removeEventListener(APP_EVENT_OPEN_EVENT_CHECKLIST, handler);
  }, [loadEventData]);

  // Sincronización en vivo: cuando un cliente envía su evaluación vía link público
  useEffect(() => {
    const handleSubmitted = async (e) => {
      const data = e?.detail;
      if (isOpen && evtId && String(data?.eventoId) === String(evtId)) {
        toast(`🎉 ¡${data?.submitterNombre || 'El cliente'} acaba de enviar su evaluación!`);
        await loadEventData(evtId, { keepActiveTab: true, openModal: false });
        if (activeTab === TAB_EVALUACION) {
          loadPublicLinks(evtId);
        }
      }
    };
    window.addEventListener('checklist-public-submitted', handleSubmitted);
    return () => window.removeEventListener('checklist-public-submitted', handleSubmitted);
  }, [isOpen, evtId, activeTab, loadEventData, loadPublicLinks]);

  // Cargar links públicos cuando el modal está abierto y hay un evento cargado
  useEffect(() => {
    if (isOpen && evtId && activeTab === TAB_EVALUACION) {
      loadPublicLinks(evtId);
    }
  }, [isOpen, evtId, activeTab, loadPublicLinks]);

  const closeEvent = () => {
    setIsOpen(false);
    setIsLoadingChecklist(false);
    setIsEvLocked(false);
    setShowPinDialog(false);
    setPinInput('');
    setPinDisplay('');
    setPinError('');
    setFlashItemId(null);
    setExpandedNoteItemIds(new Set());
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  };

  const handleGeneratePublicLink = async () => {
    if (!evtId) return;
    setGeneratingLink(true);
    setPublicLinksError(null);
    try {
      const token = localStorage.getItem('token');
      // Pasamos los templateIds actuales de Evaluación para que el backend
      // pueda generar el link sin necesidad de que el usuario haya hecho
      // "Guardar Evaluación" todavía (autoselección del dropdown).
      const currentTplIds = (evTplIds || []).map(Number).filter(Number.isFinite);
      const r = await fetch(`/api/events/${encodeURIComponent(evtId)}/checklist-public-links`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'omit',
        body: JSON.stringify({ expiresInDays: 30, templateIds: currentTplIds }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        toast(data?.message || 'No se pudo generar el link público.');
        return;
      }
      setLastGeneratedUrl({
        url: formatChecklistPublicUrl(data.url, data.token),
        expiresAt: data.expiresAt,
        createdAt: data.createdAt,
      });
      await loadPublicLinks(evtId);
    } catch (_err) {
      toast('Error de red al generar el link.');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleRevokePublicLink = async (linkId) => {
    if (!linkId) return;
    if (!await modernConfirm('¿Revocar este link? El cliente ya no podrá enviar respuestas con él. Las respuestas ya recibidas se conservan.')) {
      return;
    }
    setRevokingId(linkId);
    try {
      const token = localStorage.getItem('token');
      const r = await fetch(`/api/checklist-public-links/${encodeURIComponent(linkId)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'omit',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        toast(data?.message || 'No se pudo revocar el link.');
        return;
      }
      toast('Link revocado.');
      await loadPublicLinks(evtId);
    } catch (_err) {
      toast('Error de red al revocar el link.');
    } finally {
      setRevokingId(null);
    }
  };

  const copyToClipboard = async (text, label = 'Link') => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      toast(`${label} copiado al portapapeles.`);
    } catch (_err) {
      toast('No se pudo copiar. Cópialo manualmente.');
    }
  };

  const buildWhatsappShareUrl = (url, eventName) => {
    const msg = `Hola${eventName ? `, te compartimos el link para tu evaluación del evento "${eventName}"` : ''}:\n\n${url}\n\nTus respuestas son confidenciales. ¡Gracias!`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const statusLabel = (s) => {
    if (s === 'active') return { label: 'Activo', bg: '#dcfce7', color: '#15803d' };
    if (s === 'submitted') return { label: 'Respondido', bg: '#dbeafe', color: '#1d4ed8' };
    if (s === 'revoked') return { label: 'Revocado', bg: '#fee2e2', color: '#b91c1c' };
    if (s === 'expired') return { label: 'Expirado', bg: '#f1f5f9', color: '#475569' };
    return { label: s, bg: '#f1f5f9', color: '#475569' };
  };

  // Handler del input del PIN: enmascara el valor con puntos (•) en la UI
  // para que el PIN nunca se vea, ni siquiera en iOS Safari.
  const handlePinChange = (e) => {
    const raw = e.target.value || '';
    const digits = raw.replace(/\D/g, ''); // solo dígitos
    setPinInput(digits);
    setPinDisplay('\u2022'.repeat(digits.length));
    setPinError('');
  };

  // Submit del PIN de Admin
  const handlePinSubmit = () => {
    if (currentUser?.rol !== 'Admin') {
      setPinError('Solo usuarios con rol Admin pueden desbloquear.');
      return;
    }
    if (pinInput === EVALUATION_UNLOCK_PIN) {
      setIsEvLocked(false);
      setShowPinDialog(false);
      setPinInput('');
      setPinDisplay('');
      setPinError('');
      toast.success('Evaluación desbloqueada para edición.');
    } else {
      setPinError('PIN incorrecto. Inténtalo de nuevo.');
    }
  };

  // Estado del confirm dialog para cambio de plantilla
  const [tplConfirm, setTplConfirm] = useState(null); // { tab, tid, prevId, currentItems }
  // Ejecuta el cambio real de plantilla
  // Reemplaza completamente la lista de plantillas del tab y re-mergea items
  const applyTplChange = (tab, newTplIds) => {
    const ids = Array.isArray(newTplIds) ? newTplIds.filter(Boolean).map(String) : [];
    if (tab === TAB_OPERATIVA) setOpTplIds(ids);
    else setEvTplIds(ids);
    if (ids.length === 0) {
      if (tab === TAB_OPERATIVA) setOpItems([]);
      else setEvItems([]);
      return;
    }
    const targetType = tab === TAB_OPERATIVA ? TAB_OPERATIVA : TAB_EVALUACION;
    const allItems = [];
    for (const tId of ids) {
      const tpl = templates.find(t => String(t.id) === String(tId));
      if (!tpl) continue;
      const sections = (tpl.sections || []).filter(s => (s.type || TAB_OPERATIVA) === targetType);
      for (const sec of sections) {
        for (const item of (sec.items || [])) {
          allItems.push({
            id: item.id, text: item.text, sectionName: sec.name,
            sectionType: sec.type || TAB_OPERATIVA,
            templateId: Number(tId), templateName: tpl.name,
            type: item.type || undefined,
            status: 'pendiente', rating: null, comment: ''
          });
        }
      }
    }
    if (tab === TAB_OPERATIVA) setOpItems(allItems);
    else setEvItems(allItems);
  };

  // Agrega una plantilla al tab (concatena items al estado actual)
  const addTplToTab = (tab, tplId) => {
    const tid = String(tplId);
    const currentIds = tab === TAB_OPERATIVA ? opTplIds : evTplIds;
    if (currentIds.includes(tid)) return; // ya está
    const currentItems = tab === TAB_OPERATIVA ? opItems : evItems;
    const newIds = [...currentIds, tid];
    if (currentItems.length === 0) {
      // No hay items, no hace falta confirm
      applyTplChange(tab, newIds);
      return;
    }
    setTplConfirm({ mode: 'add', tab, newIds, currentItems });
  };

  // Quita una plantilla del tab y re-mergea con las restantes (conserva items guardados)
  const removeTplFromTab = (tab, tplId) => {
    const tid = String(tplId);
    const currentIds = tab === TAB_OPERATIVA ? opTplIds : evTplIds;
    const newIds = currentIds.filter(id => id !== tid);
    // Re-merge: los items que NO están en las plantillas restantes se quitan
    const targetType = tab === TAB_OPERATIVA ? TAB_OPERATIVA : TAB_EVALUACION;
    const remainingItems = [];
    for (const tId of newIds) {
      const tpl = templates.find(t => String(t.id) === String(tId));
      if (!tpl) continue;
      const sections = (tpl.sections || []).filter(s => (s.type || TAB_OPERATIVA) === targetType);
      for (const sec of sections) {
        for (const item of (sec.items || [])) {
          remainingItems.push({ id: item.id, text: item.text, sectionName: sec.name, sectionType: sec.type || TAB_OPERATIVA, templateId: Number(tId), templateName: tpl.name, type: item.type || undefined });
        }
      }
    }
    const remainingIds = new Set(remainingItems.map(i => i.id));
    const currentItems = tab === TAB_OPERATIVA ? opItems : evItems;
    // Conserva items guardados (con datos) aunque la plantilla se haya quitado
    const keptItems = currentItems.filter(i => remainingIds.has(i.id) || !i.templateId);
    // Para los ids restantes, regenera la info del template
    const finalItems = keptItems.map(i => {
      const fromTpl = remainingItems.find(r => r.id === i.id);
      return fromTpl ? { ...i, templateId: fromTpl.templateId, templateName: fromTpl.templateName, sectionName: fromTpl.sectionName, type: fromTpl.type || i.type } : i;
    });
    if (tab === TAB_OPERATIVA) {
      setOpTplIds(newIds);
      setOpItems(finalItems);
    } else {
      setEvTplIds(newIds);
      setEvItems(finalItems);
    }
  };

  const clearTplFromTab = (tab) => {
    if (tab === TAB_OPERATIVA) {
      setOpTplIds([]);
      setOpItems([]);
    } else {
      setEvTplIds([]);
      setEvItems([]);
    }
  };

  const handleTpl = (tab) => (e) => {
    // Select del dropdown: el value es un id de plantilla a AGREGAR.
    const tid = e.target.value;
    if (!tid) return; // opción vacía, no hacer nada
    e.target.value = ''; // reset visual del select
    addTplToTab(tab, tid);
  };
  const confirmTplChange = () => {
    if (!tplConfirm) return;
    // Si es 'add' (agregar plantilla), preservamos los items actuales y hacemos
    // el merge con las plantillas acumuladas (currentIds + newId).
    if (tplConfirm.mode === 'add') {
      const tab = tplConfirm.tab;
      const newIds = tplConfirm.newIds;
      // Construir el set completo de items: items actuales (con sus datos guardados)
      // + items nuevos que no estén ya en los actuales.
      const currentItems = tab === TAB_OPERATIVA ? opItems : evItems;
      const targetType = tab === TAB_OPERATIVA ? TAB_OPERATIVA : TAB_EVALUACION;
      const tplItems = [];
      for (const tId of newIds) {
        const tpl = templates.find(t => String(t.id) === String(tId));
        if (!tpl) continue;
        const sections = (tpl.sections || []).filter(s => (s.type || TAB_OPERATIVA) === targetType);
        for (const sec of sections) {
          for (const item of (sec.items || [])) {
            tplItems.push({
              id: item.id, text: item.text, sectionName: sec.name,
              sectionType: sec.type || TAB_OPERATIVA,
              templateId: Number(tId), templateName: tpl.name,
              type: item.type || undefined, status: 'pendiente', rating: null, comment: ''
            });
          }
        }
      }
      const existingIds = new Set(currentItems.map(i => i.id));
      const merged = [...currentItems];
      for (const it of tplItems) {
        if (!existingIds.has(it.id)) merged.push(it);
        else {
          // Actualizar info de plantilla en items que ya existían
          const idx2 = merged.findIndex(m => m.id === it.id);
          if (idx2 >= 0) merged[idx2] = { ...merged[idx2], templateId: it.templateId, templateName: it.templateName, sectionName: it.sectionName };
        }
      }
      if (tab === TAB_OPERATIVA) {
        setOpTplIds(newIds);
        setOpItems(merged);
      } else {
        setEvTplIds(newIds);
        setEvItems(merged);
      }
    } else {
      // Modo legacy: reemplazar completamente
      applyTplChange(tplConfirm.tab, tplConfirm.tid);
    }
    setTplConfirm(null);
  };
  const cancelTplChange = () => {
    if (!tplConfirm) return;
    // En modo 'add', no hay que revertir nada (todavía no se aplicó el cambio)
    if (tplConfirm.mode === 'add') {
      setTplConfirm(null);
      return;
    }
    // Modo legacy: revertir el select al valor anterior
    if (tplConfirm.tab === TAB_OPERATIVA) setOpTplIds(tplConfirm.prevIds);
    else setEvTplIds(tplConfirm.prevIds);
    setTplConfirm(null);
  };

  const setRating = (tab) => (id, rating) => {
    const fn = tab === TAB_OPERATIVA ? setOpItems : setEvItems;
    fn(prev => prev.map(i => i.id === id ? { ...i, rating } : i));
  };

  const setSt = (tab) => (id, status) => {
    const fn = tab === TAB_OPERATIVA ? setOpItems : setEvItems;
    fn(prev => prev.map(i => i.id === id ? { ...i, status } : i));
  };

  const setCm = (tab) => (id, comment) => {
    const fn = tab === TAB_OPERATIVA ? setOpItems : setEvItems;
    fn(prev => prev.map(i => i.id === id ? { ...i, comment } : i));
  };

  const handleSave = (tab) => async () => {
    if (!evtId) { toast('No hay evento'); return; }

    if (tab === TAB_EVALUACION) {
      const unrated = evItems.filter(i =>
        i.type !== 'libre' && (i.rating === null || i.rating === undefined)
      );
      if (unrated.length > 0) {
        focusFirstUnrated();
        return;
      }
    }

    const setSaving = tab === TAB_OPERATIVA ? setSavingOp : setSavingEv;
    setSaving(true);
    try {
      const entry = buildHistoryEntry(currentUser);
      const tabData = tab === TAB_OPERATIVA
        ? { templateIds: opTplIds.map(id => Number(id)).filter(n => Number.isFinite(n)), templateId: opTplIds[0] ? Number(opTplIds[0]) : null, notes: opNotes, items: opItems, history: [...opHistory, entry] }
        : { templateIds: evTplIds.map(id => Number(id)).filter(n => Number.isFinite(n)), templateId: evTplIds[0] ? Number(evTplIds[0]) : null, notes: evNotes, items: evItems, history: [...evHistory, entry] };

      const otherTab = tab === TAB_OPERATIVA ? TAB_EVALUACION : TAB_OPERATIVA;
      const otherTabData = tab === TAB_OPERATIVA
        ? { templateIds: evTplIds.map(id => Number(id)).filter(n => Number.isFinite(n)), templateId: evTplIds[0] ? Number(evTplIds[0]) : null, notes: evNotes, items: evItems, history: evHistory }
        : { templateIds: opTplIds.map(id => Number(id)).filter(n => Number.isFinite(n)), templateId: opTplIds[0] ? Number(opTplIds[0]) : null, notes: opNotes, items: opItems, history: opHistory };

      const fullChecklist = {
        [tab]: tabData,
        [otherTab]: otherTabData
      };

      await api.put('/api/events/' + encodeURIComponent(evtId) + '/checklist', {
        checklist: fullChecklist
      });

      if (tab === TAB_OPERATIVA) setOpHistory(prev => [...prev, entry]);
      else setEvHistory(prev => [...prev, entry]);
      toast('Check list ' + (tab === TAB_OPERATIVA ? 'Operativa' : 'Evaluación') + ' guardado ✓');
      window.dispatchEvent(new Event('stateUpdated'));
      if (tab === TAB_EVALUACION) setIsEvLocked(true);
      closeEvent();
    } catch (err) {
      console.error(err);
      toast('Error al guardar checklist');
    } finally {
      setSaving(false);
    }
  };


  // Computed for active tab
  const activeItems = activeTab === TAB_OPERATIVA ? opItems : evItems;
  const activeTplIds = activeTab === TAB_OPERATIVA ? opTplIds : evTplIds;
  const activeNotes = activeTab === TAB_OPERATIVA ? opNotes : evNotes;
  const activeHistory = activeTab === TAB_OPERATIVA ? opHistory : evHistory;
  const activeSaving = activeTab === TAB_OPERATIVA ? savingOp : savingEv;

  // Detección de evaluación enviada por cliente vía link público
  const publicSubmissionEntry = useMemo(() => {
    return (evHistory || []).slice().reverse().find(h => h.source === 'public_link' || h.action === 'respuesta_publica');
  }, [evHistory]);

  const hasSubmittedEvaluation = useMemo(() => {
    return !!publicSubmissionEntry || (evItems || []).some(it => it.rating || it.comment || it.comentario);
  }, [publicSubmissionEntry, evItems]);

  // Open questions = evaluacion items with type 'libre'
  const isOpenQuestion = (item) => item.type === 'libre';
  const tableItems = activeTab === TAB_EVALUACION ? activeItems.filter(i => !isOpenQuestion(i)) : activeItems;
  const openQuestions = activeTab === TAB_EVALUACION ? activeItems.filter(i => isOpenQuestion(i)) : [];

  // Items sin calificar en Evaluación (para validación y resaltado)
  const unratedItems = activeTab === TAB_EVALUACION
    ? tableItems.filter(i => i.rating === null || i.rating === undefined)
    : [];
  const unratedIds = new Set(unratedItems.map(i => i.id));

  // Flash effect: cuando el usuario intenta guardar y faltan items, hacemos
  // scroll + highlight al PRIMER item sin calificar y mostramos un mensaje focalizado.
  const focusFirstUnrated = () => {
    if (unratedItems.length === 0) return;
    const first = unratedItems[0];
    // Scroll al row correspondiente dentro del wrapper scrollable
    const el = document.querySelector(`#eventChecklistBackdrop [data-ev-item-id="${first.id}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setFlashItemId(first.id);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashItemId(null), 4000);
    const truncate = (s, n) => (s && s.length > n ? s.slice(0, n) + '…' : s);
    const label = `${first.sectionName ? `[${first.sectionName}] ` : ''}${truncate(first.text || '(sin texto)', 60)}`;
    toast.error(`Falta evaluar este punto: ${label}`, { autoClose: 5000 });
  };

  const total = activeItems.length;
  const done = activeItems.filter(i => i.status === 'cumplido').length;
  const progress = total > 0 ? Math.round(((done + activeItems.filter(i => i.status === 'en_proceso' || i.status === 'no_aplica').length) / total) * 100) : 0;
  const sat = (total - activeItems.filter(i => i.status === 'no_aplica').length) > 0
    ? Math.round((done / (total - activeItems.filter(i => i.status === 'no_aplica').length)) * 100) : 0;

  const evalItems = tableItems;
  // N/A (rating === 'no_aplica') se excluye del numerador Y del denominador.
  const applicableItems = evalItems.filter(i => i.rating !== null && i.rating !== 'no_aplica');
  const notApplicableCount = evalItems.filter(i => i.rating === 'no_aplica').length;
  const unratedCount = evalItems.filter(i => i.rating === null).length;
  const satisfactionAvg = applicableItems.length > 0
    ? (applicableItems.reduce((sum, i) => sum + (RATING_LEVELS.find(r => r.value === i.rating)?.score || 0), 0) / applicableItems.length)
    : 0;
  const satisfactionPct = Math.round((satisfactionAvg / 10) * 100);

  const getEventTitle = () => {
    if (!evtData) return 'Evento';
    return String(
      evtData.Institucion ||
      evtData.nombre_evento ||
      evtData.eventName ||
      (evtData.name && evtData.name !== '(sin nombre)' ? evtData.name : '') ||
      evtData.client ||
      evtData.NombreCliente ||
      evtData.company ||
      evtData.titulo ||
      evtData.title ||
      evtData.EncargadoEvento ||
      evtData.name ||
      'Evento'
    ).trim() || 'Evento';
  };

  const getEventSalon = () => {
    if (!evtData) return '';
    return String(evtData.Salon || evtData.salon || evtData.nombre_salon || evtData.mainSalon || '').trim();
  };

  const getEventDateFormatted = () => {
    if (!evtData) return '';
    const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const fmt = (str) => {
      if (!str) return '';
      if (str instanceof Date) {
        const d = String(str.getDate()).padStart(2, '0');
        const m = months[str.getMonth()];
        const y = str.getFullYear();
        return `${d} ${m} ${y}`;
      }
      const clean = String(str).trim().slice(0, 10);
      const parts = clean.split('-');
      if (parts.length === 3 && parts[0].length === 4) {
        const d = parts[2].padStart(2, '0');
        const m = months[parseInt(parts[1], 10) - 1] || parts[1];
        const y = parts[0];
        return `${d} ${m} ${y}`;
      }
      const parsed = new Date(str);
      if (!isNaN(parsed.getTime())) {
        const d = String(parsed.getDate()).padStart(2, '0');
        const m = months[parsed.getMonth()];
        const y = parsed.getFullYear();
        return `${d} ${m} ${y}`;
      }
      return str;
    };
    const start = evtData.FechaEvento || evtData.eventDateStart || evtData.date || evtData.displayDate || evtData.eventDate || evtData.fecha;
    const end = evtData.FechaSalida || evtData.eventDateEnd || evtData.endDate;
    if (start && end && String(start).slice(0, 10) !== String(end).slice(0, 10)) {
      return `${fmt(start)} → ${fmt(end)}`;
    }
    return fmt(start || '');
  };

  const modalContent = <ChecklistModalContent activeHistory={activeHistory} activeItems={activeItems} activeNotes={activeNotes} activeReadOnly={activeReadOnly} activeTab={activeTab} activeTplIds={activeTplIds} activeTplsReadOnly={activeTplsReadOnly} applicableItems={applicableItems} buildWhatsappShareUrl={buildWhatsappShareUrl} canUnlockEv={canUnlockEv} checklistModalRef={checklistModalRef} closeEvent={closeEvent} copyToClipboard={copyToClipboard} done={done} evTplIds={evTplIds} evalItems={evalItems} evtData={evtData} evtId={evtId} expandedNoteItemIds={expandedNoteItemIds} flashItemId={flashItemId} generatingLink={generatingLink} getEventDateFormatted={getEventDateFormatted} getEventSalon={getEventSalon} getEventTitle={getEventTitle} handleGeneratePublicLink={handleGeneratePublicLink} handleRevokePublicLink={handleRevokePublicLink} handleSave={handleSave} handleTpl={handleTpl} hasSubmittedEvaluation={hasSubmittedEvaluation} isEvLocked={isEvLocked} isEvReadOnly={isEvReadOnly} isLoadingChecklist={isLoadingChecklist} isOpLocked={isOpLocked} isOpReadOnly={isOpReadOnly} isOpen={isOpen} isReadOnly={isReadOnly} lastGeneratedUrl={lastGeneratedUrl} loadPublicLinks={loadPublicLinks} notApplicableCount={notApplicableCount} openQuestions={openQuestions} progress={progress} publicLinks={publicLinks} publicLinksError={publicLinksError} publicLinksLoading={publicLinksLoading} publicSubmissionEntry={publicSubmissionEntry} removeTplFromTab={removeTplFromTab} revokingId={revokingId} sat={sat} satisfactionAvg={satisfactionAvg} satisfactionPct={satisfactionPct} savingEv={savingEv} savingOp={savingOp} setActiveTab={setActiveTab} setCm={setCm} setEvNotes={setEvNotes} setExpandedNoteItemIds={setExpandedNoteItemIds} setOpNotes={setOpNotes} setPinDisplay={setPinDisplay} setPinError={setPinError} setPinInput={setPinInput} setRating={setRating} setShowHistory={setShowHistory} setShowPinDialog={setShowPinDialog} setSt={setSt} showHistory={showHistory} statusLabel={statusLabel} tableItems={tableItems} templates={templates} unratedCount={unratedCount} unratedIds={unratedIds} />;

  // Diálogo de PIN para desbloquear la Evaluación — se renderiza en un portal
  // SEPARADO con z-index mayor al del modal del Check List (999999), para que
  // el cuadro de PIN quede visible POR ENCIMA del modal principal.

  return (
    <>
      {isOpen && ReactDOM.createPortal(modalContent, document.body)}
      <ChecklistSubModals cancelTplChange={cancelTplChange} confirmTplChange={confirmTplChange} currentUser={currentUser} handlePinSubmit={handlePinSubmit} pinError={pinError} pinInput={pinInput} setPinDisplay={setPinDisplay} setPinError={setPinError} setPinInput={setPinInput} setShowPinDialog={setShowPinDialog} showPinDialog={showPinDialog} tplConfirm={tplConfirm} />
    </>
  );
}
