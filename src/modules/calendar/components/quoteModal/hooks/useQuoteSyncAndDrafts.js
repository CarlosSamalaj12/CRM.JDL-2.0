import api from '../../../../../services/api';
import { clearDraft, loadDraft } from '../../../../../hooks/useAutoSave';
import { getCompaniesApi, getEventAdvancesApi, loadState as loadCrmState } from '../../../../../services/stateService';
import { quoteSnapshot, uid } from '../../quoteModal/quoteModalUtils';
import socketService from '../../../../../services/socketService';
import toast from 'react-hot-toast';
import { useCallback, useEffect, useRef, useState } from 'react';

export default function useQuoteSyncAndDrafts({ availableServiceDates, event, eventData, eventProp, hasUnsavedQuoteChanges, lastSavedQuoteRef, localSwal, onClose, quote, quoteRef, savedQuoteSnapshotRef, selectedItemIds, selectedServiceDate, serviceQty, setCatalogServices, setCompanies, setCompanySearchQuery, setCompanySearchSubmitted, setContractTemplates, setCrmUsers, setDiscountAuth, setFormasPago, setHighlightedRowIds, setQuickTemplates, setQuote, setSelectedCatalogService, setSelectedItemIds, setServiceQty, setServiceSearch, setShowCompanyResults, setShowVersionPanel }) {
  const lastEventIdRef = useRef(event?.id || event?.code || '');
  useEffect(() => {
    const curId = event?.id || event?.code || '';
    if (curId && curId !== lastEventIdRef.current) {
      lastEventIdRef.current = curId;
      setCompanySearchQuery(String(event?.quote?.companyName || event?.quote?.empresa || event?.empresa || '').trim());
      setCompanySearchSubmitted('');
      setShowCompanyResults(false);
    }
  }, [event?.id, event?.code, event?.quote?.companyName, event?.quote?.empresa, event?.empresa]);

  const loadState = useCallback(async () => {
    try {
      const data = await loadCrmState();
      setCompanies(data?.companies || []);
      setCatalogServices(data?.services || []);
      setQuickTemplates(data?.quoteServiceTemplates || data?.quickTemplates || []);
      setContractTemplates(Array.isArray(data?.contractTemplates) ? data.contractTemplates : []);
      setCrmUsers(Array.isArray(data?.users) ? data.users : []);
      const currentEvId = String(event?.id || eventData?.id || eventProp?.id || '');
      if (currentEvId) {
        getEventAdvancesApi(currentEvId).then(advRes => {
          if (advRes && Array.isArray(advRes.advances) && advRes.advances.length > 0) {
            setQuote(prev => ({
              ...prev,
              advances: advRes.advances,
              advanceLogs: Array.isArray(advRes.advanceLogs) && advRes.advanceLogs.length > 0 ? advRes.advanceLogs : prev.advanceLogs
            }));
          }
        }).catch(() => {});
      }
      setQuote(prev => {
        if (prev.code) return prev;
        const evs = data?.events || [];
        let maxCOT = 0;
        evs.forEach(ev => {
          if (ev.quote?.code) {
            const m = ev.quote.code.match(/^COT-(\d+)$/);
            if (m) maxCOT = Math.max(maxCOT, parseInt(m[1], 10));
          }
        });
        return { ...prev, code: `COT-${String(maxCOT + 1).padStart(3, '0')}` };
      });
    } catch (err) { console.error('Error:', err); }
  }, [setQuote]);

  useEffect(() => {
    loadState();
    document.body.classList.add('quoteModeOpen');
    api.get('/api/config/formas-pago')
      .then(data => setFormasPago(Array.isArray(data) ? data.filter(fp => fp.activo !== 0) : []))
      .catch(err => {
        console.warn('Error cargando formas de pago:', err);
        // Fallback: intentar una vez más después de 2 segundos
        setTimeout(() => {
          api.get('/api/config/formas-pago')
            .then(data => setFormasPago(Array.isArray(data) ? data.filter(fp => fp.activo !== 0) : []))
            .catch(() => {});
        }, 2000);
      });
    return () => {
      document.body.classList.remove('quoteModeOpen');
      const root = document.getElementById('root');
      if (root) root.removeAttribute('aria-hidden');
    };
}, []);

  const [pendingDraft, setPendingDraft] = useState(null);

  const formatDraftDate = (dateStr) => {
    if (!dateStr) return 'recientemente';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return 'recientemente';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} a las ${hh}:${mi}`;
  };

  // ─── Detectar borrador previo en localStorage de forma interactiva ───
  useEffect(() => {
    const draft = loadDraft(event);
    if (draft && Array.isArray(draft.items) && draft.items.length > 0) {
      const current = quoteRef.current || {};
      const currentItemCount = (current.items || []).length;
      const draftItemCount = (draft.items || []).length;

      // Si la cotización en memoria ya tiene al menos los mismos ítems, no molestar
      if (currentItemCount >= draftItemCount && currentItemCount > 0) {
        return;
      }

      setPendingDraft(draft);
    }
  }, [event]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    const current = quoteRef.current || {};
    const restored = {
      ...current,
      ...pendingDraft,
      companyId: pendingDraft.companyId || current.companyId,
      companyName: pendingDraft.companyName || current.companyName,
      contact: pendingDraft.contact || current.contact,
      email: pendingDraft.email || current.email,
      phone: pendingDraft.phone || current.phone,
      items: (pendingDraft.items || []).map(item => ({
        ...item,
        rowId: item.rowId || 'row_' + Math.random().toString(36).substr(2, 8)
      }))
    };
    setQuote(restored);
    if (restored.companyName && !current.companyName) {
      setCompanySearchQuery(restored.companyName);
    }
    toast.success(`Borrador recuperado (${(pendingDraft.items || []).length} servicios).`);
    setPendingDraft(null);
  };

  const handleDiscardDraft = () => {
    clearDraft(event);
    setPendingDraft(null);
    toast('Borrador descartado.');
  };

  useEffect(() => {
    const eventoId = event?.id || event?.code || '';
    if (!eventoId) return;

    (async () => {
      try {
        const res = await api.get(`/api/discount-auth/estado/${encodeURIComponent(eventoId)}`);
        setDiscountAuth(res);
      } catch (_) {}
    })();

    const handleDiscountResponse = (data) => {
      if (String(data.eventoId) === String(eventoId)) {
        setDiscountAuth(prev => prev ? {
          ...prev,
          estado: data.estado,
          tipoDescuento: data.tipoDescuento || prev.tipoDescuento,
          valorDescuento: data.valorDescuento ?? prev.valorDescuento,
          montoDescuento: data.montoDescuento ?? prev.montoDescuento,
          respuestaMotivo: data.motivo,
          fechaRespuesta: new Date().toISOString()
        } : {
          estado: data.estado,
          tipoDescuento: data.tipoDescuento,
          valorDescuento: data.valorDescuento,
          montoDescuento: data.montoDescuento,
          respuestaMotivo: data.motivo
        });
        if (data.estado === 'aprobado') {
          toast.success('Descuento autorizado');
        } else if (data.estado === 'rechazado') {
          toast.error(`Descuento rechazado${data.motivo ? ': ' + data.motivo : ''}`);
        }
      }
    };

    const handleStatusUpdated = (e) => {
      if (e.detail) {
        if (e.detail.estado === 'cancelado') {
          if (String(e.detail.eventoId) === String(eventoId)) setDiscountAuth(null);
        } else {
          handleDiscountResponse(e.detail);
        }
      }
    };

    const handleDiscountCanceled = (data) => {
      if (String(data.eventoId) === String(eventoId)) {
        setDiscountAuth(null);
      }
    };

    const unsub = socketService.on('discount-auth-response', handleDiscountResponse);
    const unsubCanceled = socketService.on('discount-auth-canceled', handleDiscountCanceled);
    window.addEventListener('discount-auth:status-updated', handleStatusUpdated);

    const unsubState = socketService.on('state-updated', async (payload = {}) => {
      try {
        const entityType = String(payload?.type || payload?.entity || '').toLowerCase();
        const currentEvId = String(event?.id || eventData?.id || eventProp?.id || '').trim();
        const currentBaseId = currentEvId.replace(/_(s|slot)\d+.*$/, '');

        // Evitar cuello de botella: NUNCA descargar /api/state completo (78+ MB) ante eventos de cotización/eventos.
        if (entityType === 'companies') {
          const companiesRes = await getCompaniesApi();
          if (Array.isArray(companiesRes?.companies)) {
            setCompanies(companiesRes.companies);
          }
          return;
        }

        if (entityType === 'advances' && currentEvId) {
          const payloadEvId = String(payload?.eventoId || payload?.eventId || payload?.baseId || payload?.id || '').trim();
          const payloadBaseId = payloadEvId.replace(/_(s|slot)\d+.*$/, '');
          if (!payloadBaseId || payloadBaseId === currentBaseId) {
            const advRes = await getEventAdvancesApi(currentEvId);
            if (advRes && Array.isArray(advRes.advances)) {
              setQuote(prev => ({
                ...prev,
                advances: advRes.advances,
                advanceLogs: Array.isArray(advRes.advanceLogs) && advRes.advanceLogs.length > 0
                  ? advRes.advanceLogs
                  : prev.advanceLogs
                // PROTECCIÓN CRÍTICA: NUNCA sobreescribir prev.items desde sockets en segundo plano
              }));
            }
          }
        }
      } catch (err) {
        console.warn('Real-time socket update sync error:', err);
      }
    });

    return () => {
      unsub();
      if (typeof unsubCanceled === 'function') unsubCanceled();
      window.removeEventListener('discount-auth:status-updated', handleStatusUpdated);
      if (typeof unsubState === 'function') unsubState();
    };
  }, [event?.id, event?.code, eventData?.id, eventProp?.id]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (!hasUnsavedQuoteChanges) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedQuoteChanges]);

  const handleRequestClose = async () => {
    if (!hasUnsavedQuoteChanges) {
      onClose();
      return;
    }

    const result = await localSwal({
      icon: 'warning',
      title: 'Cotizacion sin guardar',
      text: 'Hay cambios que no se han guardado. Si sales ahora, se perderan los cambios de esta cotizacion.',
      showCancelButton: true,
      confirmButtonText: 'Salir sin guardar',
      cancelButtonText: 'Continuar editando',
      confirmButtonColor: '#991b1b',
      cancelButtonColor: '#1267d8'
    });

    if (result.isConfirmed) {
      onClose();
    }
  };
  const addServiceItem = (serviceObj) => {
    if (!serviceObj) { localSwal('Error', 'Selecciona un servicio del catálogo', 'error'); return; }
    if (!quote.templateIds?.length) { localSwal('Info', 'Selecciona un contrato primero (Servihosp o Jardines)', 'info'); return; }
    const paxVal = Math.max(0, Number(quote.people || 0));
    const newItem = {
      rowId: uid(), serviceId: serviceObj.id, name: serviceObj.name,
      qty: Number(serviceQty) || 1,
      price: Number(serviceObj.price || 0),
      quantityMode: serviceObj.quantityMode || 'MANUAL',
      category: serviceObj.category || 'General',
      serviceDate: selectedServiceDate || availableServiceDates[0]
    };
    setQuote(prev => ({ ...prev, items: [...prev.items, newItem] }));
    setServiceSearch(''); setServiceQty(1);
    setSelectedCatalogService(null);
  };

  const removeServiceItem = (rowId) => setQuote(prev => ({ ...prev, items: prev.items.filter(i => i.rowId !== rowId) }));

  const handleSelectAllDayToggle = (date) => {
    const norm = (s) => String(s || '').trim().slice(0, 10);
    const dayItems = quote.items.filter(i => norm(i.serviceDate || i.date || i.eventDate) === date);
    if (dayItems.length === 0) return;
    const allDaySelected = dayItems.every(i => selectedItemIds.has(i.rowId));
    setSelectedItemIds(prev => {
      const next = new Set(prev);
      dayItems.forEach(i => {
        if (allDaySelected) next.delete(i.rowId);
        else next.add(i.rowId);
      });
      return next;
    });
  };

  const handleSelectRowToggle = (rowId) => {
    setSelectedItemIds(prev => { const n = new Set(prev); n.has(rowId) ? n.delete(rowId) : n.add(rowId); return n; });
  };

  const triggerRowFeedback = (rowIds, msg) => {
    const ids = Array.isArray(rowIds) ? rowIds : [rowIds];
    if (!ids.length) return;
    setHighlightedRowIds(new Set(ids));
    setTimeout(() => {
      const targetId = ids[0];
      if (targetId) {
        const el = document.getElementById(`quote-row-${targetId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }, 40);
    setTimeout(() => {
      setHighlightedRowIds(new Set());
    }, 1600);
    if (msg) {
      toast.success(msg, { id: 'quote-row-feedback', duration: 1500 });
    }
  };

  const handleDuplicateSelected = () => {
    if (!selectedItemIds.size) return;
    const duplicatedIds = [];
    setQuote(prev => {
      const next = [];
      const ns = new Set(selectedItemIds);
      for (const item of prev.items) {
        next.push(item);
        if (selectedItemIds.has(item.rowId)) {
          const id = uid();
          next.push({ ...item, rowId: id });
          ns.add(id);
          duplicatedIds.push(id);
        }
      }
      setTimeout(() => setSelectedItemIds(ns), 0);
      return { ...prev, items: next };
    });
    triggerRowFeedback(duplicatedIds, `${selectedItemIds.size} servicio(s) duplicado(s)`);
  };

  const handleMoveSelected = (dir) => {
    if (!selectedItemIds.size) return;
    setQuote(prev => {
      const norm = (s) => String(s || '').trim().slice(0, 10);
      const items = [...prev.items];
      
      // Agrupar ítems por su fecha de servicio para que subir/bajar reordene dentro del mismo día
      const datesOrder = [];
      const itemsByDate = new Map();
      for (const item of items) {
        const d = norm(item.serviceDate || item.date || item.eventDate);
        if (!itemsByDate.has(d)) {
          itemsByDate.set(d, []);
          datesOrder.push(d);
        }
        itemsByDate.get(d).push(item);
      }

      // Reordenar ítems seleccionados dentro de cada grupo de fecha
      for (const group of itemsByDate.values()) {
        if (dir === 'up') {
          for (let i = 1; i < group.length; i++) {
            if (selectedItemIds.has(group[i].rowId) && !selectedItemIds.has(group[i-1].rowId)) {
              [group[i-1], group[i]] = [group[i], group[i-1]];
            }
          }
        } else {
          for (let i = group.length - 2; i >= 0; i--) {
            if (selectedItemIds.has(group[i].rowId) && !selectedItemIds.has(group[i+1].rowId)) {
              [group[i], group[i+1]] = [group[i+1], group[i]];
            }
          }
        }
      }

      // Reconstruir array plano de items respetando los grupos
      const next = [];
      for (const d of datesOrder) {
        next.push(...itemsByDate.get(d));
      }
      return { ...prev, items: next };
    });
    triggerRowFeedback(Array.from(selectedItemIds), dir === 'up' ? 'Servicios subidos' : 'Servicios bajados');
  };

  const handleLoadVersion = (versionData) => {
    if (!versionData?.items) { localSwal('Error', 'Versión sin items', 'error'); return; }
    const restoredItems = versionData.items.map(item => ({
      ...item,
      rowId: uid(),
      serviceDate: item.serviceDate || quote.eventDate || availableServiceDates[0]
    }));
    const loadedVersionNum = Number(versionData.version || 1);
    const restoredQuote = {
      ...quote,
      ...versionData,
      items: restoredItems,
      versions: quote.versions,
      version: loadedVersionNum,
    };
    setQuote(restoredQuote);
    savedQuoteSnapshotRef.current = quoteSnapshot(restoredQuote);
    lastSavedQuoteRef.current = { ...versionData, versions: [] };
    setShowVersionPanel(false);
    localSwal('Éxito', `Versión ${loadedVersionNum} cargada`, 'success');
  };

  return { loadState, pendingDraft, formatDraftDate, handleRestoreDraft, handleDiscardDraft, handleRequestClose, addServiceItem, removeServiceItem, handleSelectAllDayToggle, handleSelectRowToggle, handleDuplicateSelected, handleMoveSelected, handleLoadVersion };
}
