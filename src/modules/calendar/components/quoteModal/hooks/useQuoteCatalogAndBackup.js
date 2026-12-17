import { emptyServiceDraft, escapeHtml, todayISO, uid } from '../../quoteModal/quoteModalUtils';
import { loadState as loadCrmState, saveServiceApi } from '../../../../../services/stateService';
import { saveDraft } from '../../../../../hooks/useAutoSave';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { useCallback, useMemo } from 'react';

const bindSwalCloseButtons = (popup) => {
  if (!popup) return;
  popup.querySelectorAll('[data-swal-close="1"]').forEach((btn) => {
    btn.addEventListener('click', () => Swal.close());
  });
};

export default function useQuoteCatalogAndBackup({ availableServiceDates, catalogServices, event, localSwal, quickTemplates, quote, restoreJsonText, selectedCatalogService, serviceDraft, serviceSearch, setCatalogServices, setCompanySearchQuery, setQuote, setRestoreJsonText, setSelectedCatalogService, setServiceDraft, setServiceSearch, setShowCreateServiceModal, setShowJsonBackupModal }) {
  const buildJsonBackupPayload = useCallback((sourceQuote) => ({
    _format: 'crm-jdl-quote-backup',
    _version: 1,
    exportedAt: new Date().toISOString(),
    eventId: event?.id || null,
    code: sourceQuote?.code || '',
    quote: {
      ...sourceQuote,
      versions: undefined,
      advances: undefined,
      advanceLogs: undefined
    }
  }), [event?.id]);

  const downloadQuoteJsonBackup = useCallback((sourceQuote) => {
    try {
      const payload = buildJsonBackupPayload(sourceQuote);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeCode = String(sourceQuote?.code || event?.id || 'cotizacion').replace(/[^a-zA-Z0-9_-]+/g, '_');
      link.href = url;
      link.download = `respaldo-${safeCode}-${todayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (_) {
      return false;
    }
  }, [buildJsonBackupPayload, event?.id]);

  const copyQuoteJsonBackup = useCallback(async (sourceQuote) => {
    const payload = buildJsonBackupPayload(sourceQuote);
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
  }, [buildJsonBackupPayload]);

  const parsedJsonBackup = useMemo(() => {
    const raw = String(restoreJsonText || '').trim();
    if (!raw) return { candidate: null, error: '' };
    try {
      const parsed = JSON.parse(raw);
      const candidate = parsed && typeof parsed === 'object' && parsed.quote && typeof parsed.quote === 'object'
        ? parsed.quote
        : parsed;
      if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.items)) {
        return { candidate: null, error: 'El JSON no contiene una lista válida de servicios ("items").' };
      }
      const subtotalEst = candidate.items.reduce((acc, it) => acc + Math.max(0, Number(it?.qty || 0)) * Math.max(0, Number(it?.price || 0)), 0);
      return {
        candidate,
        error: '',
        summary: {
          itemCount: candidate.items.length,
          companyName: candidate.companyName || candidate.billTo || 'Sin empresa',
          currency: String(candidate.currency || 'GTQ').toUpperCase() === 'USD' ? 'USD' : 'GTQ',
          subtotalEst,
          sourceCode: parsed?.code || candidate.code || ''
        }
      };
    } catch (_) {
      return { candidate: null, error: 'Formato JSON inválido. Verifica que hayas pegado todo el texto desde "{" hasta "}".' };
    }
  }, [restoreJsonText]);

  const handleApplyJsonBackup = useCallback(() => {
    const candidate = parsedJsonBackup?.candidate;
    if (!candidate) return;
    const defaultDate = availableServiceDates[0] || todayISO();
    const mapTplId = (tid) => {
      if (tid === 'contrato_corp' || tid === 'contrato_social') return 'ctpl_jardines';
      if (tid === 'contrato_hosp') return 'ctpl_servihosp';
      return tid;
    };
    const nextTemplateIds = Array.isArray(candidate.templateIds) && candidate.templateIds.length > 0
      ? Array.from(new Set(candidate.templateIds.map(mapTplId)))
      : (candidate.templateId ? [mapTplId(candidate.templateId)] : undefined);

    const restoredItems = candidate.items.map(it => {
      const rawDate = String(it?.serviceDate || '').trim().slice(0, 10);
      const serviceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : defaultDate;
      return {
        ...it,
        rowId: uid(),
        qty: Math.max(1, Number(it?.qty || 1)),
        price: Math.max(0, Number(it?.price || 0)),
        serviceDate
      };
    });

    setQuote(prev => {
      const next = {
        ...prev,
        companyId: candidate.companyId ?? prev.companyId ?? '',
        companyName: candidate.companyName ?? prev.companyName ?? '',
        managerId: candidate.managerId ?? prev.managerId ?? '',
        managerName: candidate.managerName ?? prev.managerName ?? '',
        contact: candidate.contact ?? prev.contact ?? '',
        email: candidate.email ?? prev.email ?? '',
        phone: candidate.phone ?? prev.phone ?? '',
        nit: candidate.nit ?? prev.nit ?? '',
        billTo: candidate.billTo ?? prev.billTo ?? '',
        address: candidate.address ?? prev.address ?? '',
        eventType: candidate.eventType ?? prev.eventType ?? '',
        schedule: candidate.schedule ?? prev.schedule ?? '',
        people: candidate.people ?? prev.people ?? '',
        folio: candidate.folio ?? prev.folio ?? '',
        dueDate: candidate.dueDate ?? prev.dueDate ?? '',
        discountType: String(candidate.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT',
        discountValue: Math.max(0, Number(candidate.discountValue ?? prev.discountValue ?? 0)),
        tipType: String(candidate.tipType || '').trim().toUpperCase() === 'AMOUNT' ? 'AMOUNT' : 'PERCENT',
        tipValue: Math.max(0, Number(candidate.tipValue ?? prev.tipValue ?? 0)),
        currency: String(candidate.currency || prev.currency || 'GTQ').toUpperCase() === 'USD' ? 'USD' : 'GTQ',
        exchangeRate: candidate.exchangeRate ?? prev.exchangeRate,
        exchangeRateDate: candidate.exchangeRateDate ?? prev.exchangeRateDate,
        internalNotes: candidate.internalNotes ?? prev.internalNotes ?? '',
        notes: candidate.notes ?? prev.notes ?? '',
        paymentType: candidate.paymentType ?? prev.paymentType ?? '',
        paymentTypes: Array.isArray(candidate.paymentTypes)
          ? candidate.paymentTypes
          : (candidate.paymentType ? String(candidate.paymentType).split(', ').filter(Boolean) : prev.paymentTypes),
        templateId: candidate.templateId ? mapTplId(candidate.templateId) : prev.templateId,
        templateIds: nextTemplateIds ?? prev.templateIds,
        menuMontajeEntries: Array.isArray(candidate.menuMontajeEntries) ? candidate.menuMontajeEntries : prev.menuMontajeEntries,
        items: restoredItems
      };
      saveDraft(event, next);
      return next;
    });

    if (candidate.companyName) {
      setCompanySearchQuery(String(candidate.companyName));
    }
    setRestoreJsonText('');
    setShowJsonBackupModal(false);
    toast.success(`Respaldo restaurado (${restoredItems.length} servicio${restoredItems.length === 1 ? '' : 's'}). Presiona Guardar para confirmar en el servidor.`);
  }, [parsedJsonBackup, availableServiceDates, event]);

  const handleJsonFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRestoreJsonText(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const filteredServices = useMemo(() => {
    const term = serviceSearch.trim().toLowerCase();
    if (!term || (selectedCatalogService && selectedCatalogService.name === serviceSearch)) return [];
    return catalogServices.filter(s => s.active !== false && (s.name?.toLowerCase().includes(term) || s.category?.toLowerCase().includes(term))).slice(0, 10);
  }, [serviceSearch, catalogServices, selectedCatalogService]);
  const serviceCategories = useMemo(() => [...new Set(catalogServices.map(service => String(service.category || '').trim()).filter(Boolean))].sort(), [catalogServices]);
  const serviceSubcategories = useMemo(() => {
    const scoped = serviceDraft.category
      ? catalogServices.filter(service => String(service.category || '') === String(serviceDraft.category))
      : catalogServices;
    return [...new Set(scoped.map(service => String(service.subcategory || '').trim()).filter(Boolean))].sort();
  }, [catalogServices, serviceDraft.category]);

  const resetServiceDraft = () => setServiceDraft(emptyServiceDraft);

  const handleEditServiceDraft = (service) => {
    setServiceDraft({
      id: service.id || '',
      name: service.name || '',
      price: service.price ?? '',
      category: service.category || '',
      subcategory: service.subcategory || '',
      quantityMode: service.quantityMode || 'MANUAL',
      description: service.description || '',
      active: service.active !== false
    });
  };

  const handleSaveServiceDraft = async () => {
    if (!serviceDraft.name.trim()) { localSwal('Error', 'Ingresa nombre del servicio', 'error'); return; }
    try {
      const currentState = await loadCrmState();
      const currentServices = currentState?.services || [];
      const nameTrimmed2 = serviceDraft.name.trim().toLowerCase();
      const nameExists2 = currentServices.some(s =>
        String(s.name || '').trim().toLowerCase() === nameTrimmed2 &&
        String(s.id || '') !== String(serviceDraft.id)
      );
      if (nameExists2) { localSwal('Error', 'Ya existe un servicio con ese nombre', 'error'); return; }
      const savedService = {
        id: serviceDraft.id || `svc_${Date.now()}`,
        name: serviceDraft.name.trim(),
        price: Number(serviceDraft.price) || 0,
        category: serviceDraft.category || 'General',
        subcategory: serviceDraft.subcategory || '',
        description: serviceDraft.description || '',
        active: serviceDraft.active !== false,
        quantityMode: serviceDraft.quantityMode || 'MANUAL'
      };
      const exists = currentServices.some(service => String(service.id || '') === String(savedService.id));
      const resService = await saveServiceApi(savedService);
      const finalService = { ...savedService, ...resService };
      const nextServices = exists
        ? currentServices.map(service => String(service.id || '') === String(savedService.id) ? finalService : service)
        : [...currentServices, finalService];
      setCatalogServices(nextServices);
      
      // Seleccionar automáticamente el servicio creado o editado
      setSelectedCatalogService(finalService);
      setServiceSearch(finalService.name);
      
      resetServiceDraft();
      setShowCreateServiceModal(false);
      localSwal('Éxito', exists ? 'Servicio actualizado' : 'Servicio creado y seleccionado automáticamente', 'success');
    } catch { localSwal('Error', 'No se pudo guardar el servicio', 'error'); }
  };

  const handleToggleServiceActive = async () => {
    if (!serviceDraft.id) return;
    const nextDraft = { ...serviceDraft, active: !serviceDraft.active };
    setServiceDraft(nextDraft);
    try {
      await saveServiceApi(nextDraft);
      const currentState = await loadCrmState();
      const currentServices = currentState?.services || [];
      const nextServices = currentServices.map(service => String(service.id || '') === String(serviceDraft.id)
        ? { ...service, active: nextDraft.active }
        : service);
      setCatalogServices(nextServices);
    } catch {
      localSwal('Error', 'No se pudo actualizar el estado del servicio', 'error');
    }
  };

  const handleApplyTemplate = () => {
    if (!quote.templateId) {
      localSwal({
        icon: null,
        title: '',
        html: `
          <div class="qtemplate-modal-wrapper is-warning">
            <div class="qtemplate-accent-bar is-amber"></div>
            <button type="button" class="qtemplate-close-btn" aria-label="Cerrar modal" data-swal-close="1">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
            <div class="qtemplate-content-body">
              <div class="qtemplate-header">
                <div class="qtemplate-icon-wrapper">
                  <div class="qtemplate-icon-box is-amber">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="12" y1="8" x2="12" y2="12"></line>
                      <line x1="12" y1="16" x2="12.01" y2="16"></line>
                    </svg>
                  </div>
                </div>
                <div class="qtemplate-header-text">
                  <div class="qtemplate-status-pill is-amber">Atención requerida</div>
                  <h3 class="qtemplate-title">Selecciona una plantilla</h3>
                </div>
              </div>
              <p class="qtemplate-desc">
                Por favor, elige una plantilla rápida del menú desplegable antes de hacer clic en <strong>Aplicar plantilla</strong>.
              </p>
              <div class="qtemplate-actions">
                <button type="button" class="qtemplate-btn-confirm is-amber" data-swal-close="1">
                  <span>Entendido</span>
                </button>
              </div>
            </div>
          </div>
        `,
        showConfirmButton: false,
        customClass: { popup: 'qtemplate-applied-popup' },
        didOpen: bindSwalCloseButtons
      });
      return;
    }

    const template = quickTemplates.find(t => String(t.id) === quote.templateId);
    if (!template?.items?.length) {
      localSwal({
        icon: null,
        title: '',
        html: `
          <div class="qtemplate-modal-wrapper is-warning">
            <div class="qtemplate-accent-bar is-amber"></div>
            <button type="button" class="qtemplate-close-btn" aria-label="Cerrar modal" data-swal-close="1">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
            <div class="qtemplate-content-body">
              <div class="qtemplate-header">
                <div class="qtemplate-icon-wrapper">
                  <div class="qtemplate-icon-box is-amber">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="12" y1="8" x2="12" y2="12"></line>
                      <line x1="12" y1="16" x2="12.01" y2="16"></line>
                    </svg>
                  </div>
                </div>
                <div class="qtemplate-header-text">
                  <div class="qtemplate-status-pill is-amber">Plantilla Vacía</div>
                  <h3 class="qtemplate-title">Sin servicios asignados</h3>
                </div>
              </div>
              <p class="qtemplate-desc">
                La plantilla seleccionada (<strong>${escapeHtml(template?.name || 'Plantilla')}</strong>) no contiene servicios configurados para cargar al carrito.
              </p>
              <div class="qtemplate-actions">
                <button type="button" class="qtemplate-btn-confirm is-amber" data-swal-close="1">
                  <span>Entendido</span>
                </button>
              </div>
            </div>
          </div>
        `,
        showConfirmButton: false,
        customClass: { popup: 'qtemplate-applied-popup' },
        didOpen: bindSwalCloseButtons
      });
      return;
    }

    const templateItems = template.items.map(item => {
      const svcId = String(item.serviceId || item.id || '').trim();
      const svcName = (item.name || '').trim().toLowerCase();
      const svc = (svcId && catalogServices.find(s => String(s.id).trim() === svcId)) ||
                  (svcName && catalogServices.find(s => (s.name || '').trim().toLowerCase() === svcName));
      return {
        rowId: uid(),
        serviceId: svc ? String(svc.id) : (item.serviceId || item.id || 'manual'),
        name: svc ? svc.name : (item.name || 'Item de plantilla'),
        qty: Number(item.qty) || 1,
        price: svc && (svc.price !== null && svc.price !== undefined) ? Number(svc.price) : Number(item.price || 0),
        quantityMode: svc ? (svc.quantityMode || 'MANUAL') : (item.quantityMode || 'MANUAL'),
        category: svc ? (svc.category || '') : (item.category || ''),
        serviceDate: item.serviceDate || availableServiceDates[0]
      };
    });

    setQuote(prev => ({ ...prev, items: [...prev.items, ...templateItems] }));

    const templateTotal = templateItems.reduce((acc, it) => acc + ((Number(it.qty) || 1) * (Number(it.price) || 0)), 0);

    const itemsPreviewHtml = templateItems.length > 0 ? `
      <div class="qtemplate-preview-container">
        <div class="qtemplate-preview-header">
          <span>Servicios agregados (${templateItems.length})</span>
          <span>Cant. / Tarifa</span>
        </div>
        <div class="qtemplate-preview-list">
          ${templateItems.slice(0, 4).map(it => `
            <div class="qtemplate-preview-row">
              <div class="qtemplate-preview-item-info">
                <span class="qtemplate-preview-dot"></span>
                <span class="qtemplate-preview-name" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</span>
              </div>
              <div class="qtemplate-preview-meta">
                <span class="qtemplate-preview-qty">${it.qty}x</span>
                <span class="qtemplate-preview-price">Q ${(Number(it.price) || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
          `).join('')}
          ${templateItems.length > 4 ? `
            <div class="qtemplate-preview-more">+${templateItems.length - 4} servicios adicionales incluidos</div>
          ` : ''}
        </div>
      </div>
    ` : '';

    localSwal({
      icon: null,
      title: '',
      html: `
        <div class="qtemplate-modal-wrapper">
          <div class="qtemplate-accent-bar"></div>
          <button type="button" class="qtemplate-close-btn" aria-label="Cerrar modal" data-swal-close="1">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
          <div class="qtemplate-content-body">
            <div class="qtemplate-header">
              <div class="qtemplate-icon-wrapper">
                <div class="qtemplate-icon-box">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>
                    <path d="M19 19v3"/>
                    <path d="M20.5 20.5h-3"/>
                    <path d="M5 2v3"/>
                    <path d="M3.5 3.5h3"/>
                  </svg>
                </div>
                <div class="qtemplate-icon-badge">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </div>
              </div>
              <div class="qtemplate-header-text">
                <div class="qtemplate-status-pill">
                  <span class="qtemplate-status-dot"></span>
                  Carrito Operativo Actualizado
                </div>
                <h3 class="qtemplate-title">Plantilla aplicada con éxito</h3>
              </div>
            </div>

            <div class="qtemplate-summary-card">
              <div class="qtemplate-summary-header">
                <span class="qtemplate-summary-label">Detalles de importación</span>
                <span class="qtemplate-summary-sub">Cotización activa</span>
              </div>
              <div class="qtemplate-chips-row">
                <div class="qtemplate-chip is-template">
                  <span class="qtemplate-chip-muted">Plantilla:</span>
                  <span class="qtemplate-chip-val">
                    <span class="qtemplate-chip-indicator"></span>
                    ${escapeHtml(template.name || 'Plantilla')}
                  </span>
                </div>
                <div class="qtemplate-chip is-count">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                    <line x1="12" y1="22.08" x2="12" y2="12"/>
                  </svg>
                  <span>${templateItems.length} servicios cargados</span>
                </div>
                <span class="qtemplate-badge-ready">Listo</span>
              </div>
              ${itemsPreviewHtml}
            </div>

            <p class="qtemplate-desc">
              Los servicios y tarifas de la plantilla han sido agregados correctamente al carrito operativo de la cotización.
            </p>

            <div class="qtemplate-sync-footer">
              <span class="qtemplate-sync-text">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                Tarifas y subtotales sincronizados
              </span>
              ${templateTotal > 0 ? `
                <span class="qtemplate-sync-total">+ Q ${templateTotal.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              ` : ''}
            </div>

            <div class="qtemplate-actions">
              <button type="button" class="qtemplate-btn-confirm" data-swal-close="1">
                <span>Continuar cotizando</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12"/>
                  <polyline points="12 5 19 12 12 19"/>
                </svg>
              </button>
            </div>

            <div class="qtemplate-timer-wrap">
              <div class="qtemplate-timer-info">
                <span class="qtemplate-timer-label">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <polyline points="12 6 12 12 16 14"/>
                  </svg>
                  Cierre automático
                </span>
                <span class="qtemplate-timer-sec">4s</span>
              </div>
              <div class="qtemplate-timer-track">
                <div class="qtemplate-timer-bar"></div>
              </div>
            </div>
          </div>
        </div>
      `,
      showConfirmButton: false,
      timer: 4000,
      timerProgressBar: false,
      customClass: { popup: 'qtemplate-applied-popup' },
      didOpen: bindSwalCloseButtons
    });
  };

  return { downloadQuoteJsonBackup, copyQuoteJsonBackup, parsedJsonBackup, handleApplyJsonBackup, handleJsonFileChange, filteredServices, serviceCategories, serviceSubcategories, resetServiceDraft, handleEditServiceDraft, handleSaveServiceDraft, handleToggleServiceActive, handleApplyTemplate };
}
