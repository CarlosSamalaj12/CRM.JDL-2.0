import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import authService from '../../../services/authService';
import { getExchangeRateApi, resolveExchangeRateAtDateApi, getTipConfigApi } from '../../../services/stateService';
import { useAutoSave } from '../../../hooks/useAutoSave';
import LoadingSpinner from '../../../components/LoadingSpinner';
import { sanitizeHtml } from '../../../utils/htmlSanitizer';
import './quoteMobile.css';
import './QuoteModal.css';
import { uid, quoteSnapshot, todayISO, emptyCompanyDraft, emptyManagerDraft, emptyServiceDraft } from './quoteModal/quoteModalUtils';
import { buildPrintableQuoteData, showPrintFormatModal, showQuoteSavedModal } from './quoteModal/quotePrintModals';
import { QuoteAdvancesContent, QuotePreviewVoucherModal } from './quoteModal/QuoteAdvancesPanel';
import QuoteMobileView from './quoteModal/QuoteMobileView';
import QuoteDesktopView from './quoteModal/QuoteDesktopView';
import QuoteSubModals from './quoteModal/QuoteSubModals';
import useQuoteSyncAndDrafts from './quoteModal/hooks/useQuoteSyncAndDrafts';
import useQuoteCatalogAndBackup from './quoteModal/hooks/useQuoteCatalogAndBackup';
import useQuoteCompanyManagement from './quoteModal/hooks/useQuoteCompanyManagement';
import useQuoteAdvances from './quoteModal/hooks/useQuoteAdvances';
import useQuoteSaveAndPrint from './quoteModal/hooks/useQuoteSaveAndPrint';

export default function QuoteModal({ event: eventProp, eventData, slots = [], onClose, onSave, openAdvancesOnMount, inlineMode }) {
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const event = useMemo(() => ({
    ...(eventProp || {}),
    ...(eventData || {}),
    slots: (slots && slots.length > 0) ? slots : (eventData?.slots || eventProp?.slots || [])
  }), [eventProp, eventData, slots]);
  const localSwal = (...args) => {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    return new Promise((resolve) => {
      setTimeout(() => {
        let title, description, state, opts;
        if (args.length === 1 && typeof args[0] === 'object') {
          const opt = args[0];
          title = opt.title !== undefined ? opt.title : '';
          description = opt.text || opt.html || '';
          state = (opt.icon === null || opt.icon === false)
            ? undefined
            : ['success', 'error', 'warning', 'info', 'question'].includes(opt.icon)
              ? opt.icon
              : (opt.icon ? 'info' : undefined);
          opts = {
            confirmButtonText: 'Entendido',
            confirmButtonColor: '#0f4c81',
            ...opt,
            title: title || opt.title,
            text: description || opt.text,
            icon: state,
            customClass: {
              popup: opt.customClass?.popup ? `qav-swal-popup ${opt.customClass.popup}` : 'qav-swal-popup',
              title: opt.customClass?.title || 'qav-swal-title',
              htmlContainer: opt.customClass?.htmlContainer || 'qav-swal-text',
              confirmButton: opt.customClass?.confirmButton || 'qav-swal-confirm-btn',
              cancelButton: opt.customClass?.cancelButton || 'qav-swal-cancel-btn',
              ...(opt.customClass || {})
            }
          };
        } else {
          title = args[0] || '';
          description = args[1] || '';
          state = args[2] === 'success' ? 'success' : args[2] === 'error' ? 'error' : args[2] === 'warning' ? 'warning' : 'info';
          opts = {
            title,
            text: description,
            icon: state,
            confirmButtonText: 'Entendido',
            confirmButtonColor: '#0f4c81',
            customClass: {
              popup: 'qav-swal-popup',
              title: 'qav-swal-title',
              htmlContainer: 'qav-swal-text',
              confirmButton: 'qav-swal-confirm-btn',
              cancelButton: 'qav-swal-cancel-btn'
            }
          };
        }
        if (opts.showCancelButton || opts.showDenyButton || opts.input) {
          const target = document.getElementById('companyCreateBackdrop')
            || document.getElementById('serviceCreateBackdrop')
            || document.getElementById('versionPanelBackdrop')
            || document.getElementById('quoteAdvanceBackdrop')
            || document.getElementById('menuMontajePosBackdrop')
            || document.getElementById('menuMontajeSelectableBackdrop')
            || document.getElementById('qp-root')
            || document.body;
          Swal.fire({ ...opts, target }).then(resolve);
        } else {
          const target = document.getElementById('companyCreateBackdrop')
            || document.getElementById('serviceCreateBackdrop')
            || document.getElementById('versionPanelBackdrop')
            || document.getElementById('quoteAdvanceBackdrop')
            || document.getElementById('menuMontajePosBackdrop')
            || document.getElementById('menuMontajeSelectableBackdrop')
            || document.getElementById('qp-root')
            || document.body;
          const shell = document.getElementById('appShell');
          const root = document.getElementById('root');
          const prevShellAria = shell ? shell.getAttribute('aria-hidden') : null;
          const prevRootAria = root ? root.getAttribute('aria-hidden') : null;
          if (shell) shell.removeAttribute('aria-hidden');
          if (root) root.removeAttribute('aria-hidden');
          Swal.fire({ ...opts, target }).then((result) => {
            if (shell && prevShellAria !== null) shell.setAttribute('aria-hidden', prevShellAria);
            if (root && prevRootAria !== null) root.setAttribute('aria-hidden', prevRootAria);
            resolve(result);
          });
        }
      }, 0);
    });
  };

  const showOverlayAlert = (icon, title, html) => {
    const iconColors = { warning: '#f59e0b', error: '#ef4444', success: '#22c55e', info: '#3b82f6' };
    const svgPaths = {
      warning: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
      error: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
      success: '<circle cx="12" cy="12" r="10"/><polyline points="9,12 11,14 15,10"/>',
      info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    };
    const bgColors = { warning: '#fef3c7', error: '#fef2f2', success: '#f0fdf4', info: '#eff6ff' };
    const safeIcon = Object.hasOwn(svgPaths, icon) ? icon : 'info';

    const wrapper = document.createElement('div');
    const overlay = document.createElement('div');
    overlay.setAttribute('data-overlay', '');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.4);font-family:Inter,sans-serif;';

    const card = document.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:12px;padding:24px 28px;max-width:420px;width:90%;box-shadow:0 20px 60px rgba(0,0,0,0.3);text-align:center;';

    const iconBox = document.createElement('div');
    iconBox.style.cssText = `width:48px;height:48px;border-radius:50%;background:${bgColors[safeIcon]};display:flex;align-items:center;justify-content:center;margin:0 auto 12px;`;
    iconBox.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${iconColors[safeIcon]}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${svgPaths[safeIcon]}</svg>`;

    const heading = document.createElement('h2');
    heading.style.cssText = 'font-size:1.1rem;font-weight:700;color:#0f172a;margin:0 0 4px;';
    heading.textContent = String(title ?? '');

    const body = document.createElement('div');
    body.style.cssText = 'font-size:0.85rem;color:#475569;margin:0 0 16px;';
    body.innerHTML = sanitizeHtml(html);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Entendido';
    btn.style.cssText = 'padding:10px 28px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:0.85rem;font-weight:600;cursor:pointer;';
    btn.addEventListener('click', () => wrapper.remove());

    card.append(iconBox, heading, body, btn);
    overlay.appendChild(card);
    wrapper.appendChild(overlay);
    document.documentElement.appendChild(wrapper);
  };

  const [companies, setCompanies] = useState([]);
  const [catalogServices, setCatalogServices] = useState([]);
  const [quickTemplates, setQuickTemplates] = useState([]);
  const [contractTemplates, setContractTemplates] = useState([]);
  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedCatalogService, setSelectedCatalogService] = useState(null);
  const [selectedServiceDate, setSelectedServiceDate] = useState('');
  const [companySearchQuery, setCompanySearchQuery] = useState(() => String(event?.quote?.companyName || event?.quote?.empresa || event?.empresa || '').trim());
  const [companySearchSubmitted, setCompanySearchSubmitted] = useState('');
  const [showCompanyResults, setShowCompanyResults] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState(new Set());
  const [highlightedRowIds, setHighlightedRowIds] = useState(new Set());
  const [showDocPanel, setShowDocPanel] = useState(false);
  const [showVersionPanel, setShowVersionPanel] = useState(false);
  const [showCreateServiceModal, setShowCreateServiceModal] = useState(false);
  const [showCreateCompanyModal, setShowCreateCompanyModal] = useState(false);
  const [showQuickManagerModal, setShowQuickManagerModal] = useState(false);
  const [quickManagerDraft, setQuickManagerDraft] = useState({ name: '', phone: '', email: '', address: '' });
  const [savingQuickManager, setSavingQuickManager] = useState(false);
  const [companyDraftId, setCompanyDraftId] = useState('');
  const [companyDraft, setCompanyDraft] = useState(emptyCompanyDraft);
  const [companyDraftActive, setCompanyDraftActive] = useState(true);
  const [companyManagersDraft, setCompanyManagersDraft] = useState([]);
  const [managerDraft, setManagerDraft] = useState(emptyManagerDraft);
  const [editingManagerId, setEditingManagerId] = useState('');
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [showJsonBackupModal, setShowJsonBackupModal] = useState(false);
  const [restoreJsonText, setRestoreJsonText] = useState('');
  const restoreFileInputRef = useRef(null);
  const [mobileTab, setMobileTab] = useState('carrito');
  const [isMobileView, setIsMobileView] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);
  const [serviceModalTab, setServiceModalTab] = useState('nuevo');
  const [registeredServiceSearch, setRegisteredServiceSearch] = useState('');
  const [exchangeRateValue, setExchangeRateValue] = useState(() => Number(event?.quote?.exchangeRate || 7.75));
  const [exchangeRateDate, setExchangeRateDate] = useState(() => event?.quote?.exchangeRateDate || null);

  useEffect(() => {
    if (event?.quote?.exchangeRate) {
      setExchangeRateValue(Number(event.quote.exchangeRate));
      if (event.quote.exchangeRateDate) {
        setExchangeRateDate(event.quote.exchangeRateDate);
        return;
      }
    }
    const evDate = event?.date || event?.slotStartDate || (event?.quote?.docDate) || null;
    if (evDate) {
      resolveExchangeRateAtDateApi(evDate).then(res => {
        if (res?.rate) {
          setExchangeRateValue(res.rate);
          setExchangeRateDate(res.effectiveDate || null);
        }
      }).catch(() => {});
    } else {
      getExchangeRateApi().then(rate => {
        if (Number.isFinite(rate) && rate > 0) setExchangeRateValue(rate);
      }).catch(() => {});
    }
  }, [event?.date, event?.slotStartDate, event?.quote?.exchangeRate, event?.quote?.exchangeRateDate]);

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [tipConfig, setTipConfig] = useState({ defaultPercent: 10, enabled: true });
  useEffect(() => {
    getTipConfigApi().then(cfg => {
      if (cfg && Number.isFinite(Number(cfg.defaultPercent))) {
        setTipConfig(cfg);
      }
    }).catch(() => {});
  }, []);

  const handleStepItemQty = (rowId, delta) => {
    setQuote(p => ({
      ...p,
      items: p.items.map(i => {
        if (i.rowId !== rowId) return i;
        const cur = Math.max(1, Number(i.qty || 1));
        const next = Math.max(1, cur + delta);
        return { ...i, qty: next };
      })
    }));
  };
  const [serviceDraft, setServiceDraft] = useState(emptyServiceDraft);

  const [showAdvancesModal, setShowAdvancesModal] = useState(false);
  const [advanceEditingId, setAdvanceEditingId] = useState('');
  const [advanceEvidenceFile, setAdvanceEvidenceFile] = useState(null);
  const [advanceEvidenceInputKey, setAdvanceEvidenceInputKey] = useState(0);
  const [formasPago, setFormasPago] = useState([]);
  const [crmUsers, setCrmUsers] = useState([]);
  const [previewVoucher, setPreviewVoucher] = useState(null);
  const [showTraceabilityLogs, setShowTraceabilityLogs] = useState(false);
  const [showAdvanceForm, setShowAdvanceForm] = useState(true);
  const [newAdvance, setNewAdvance] = useState(() => {
    const u = authService.getCurrentUser() || {};
    return {
      amount: '',
      date: todayISO(),
      paymentType: 'Transferencia Bancaria',
      voucherNumber: '',
      description: '',
      evidenceName: '',
      evidenceDataUrl: '',
      userId: u.id || '',
      userName: u.fullName || u.name || 'Usuario'
    };
  });

  const [quote, setQuote] = useState({
    companyId: event?.quote?.companyId || '',
    companyName: event?.quote?.companyName || '',
    managerId: event?.quote?.managerId || '',
    managerName: event?.quote?.managerName || '',
    contact: event?.quote?.contact || '',
    email: event?.quote?.email || '',
    phone: event?.quote?.phone || '',
    nit: event?.quote?.nit || '',
    billTo: event?.quote?.billTo || '',
    address: event?.quote?.address || '',
    eventType: event?.quote?.eventType || '',
    venue: event?.salon || event?.quote?.venue || '',
    schedule: event?.quote?.schedule || '',
    code: event?.quote?.code || '',
    docDate: event?.quote?.docDate || new Date().toISOString().split('T')[0],
    people: event?.quote?.people || event?.pax || '',
    eventDate: event?.quote?.eventDate || event?.date || '',
    endDate: event?.quote?.endDate || event?.endDate || event?.date || '',
    dueDate: event?.quote?.dueDate || '',
    discountType: String(event?.quote?.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT',
    discountValue: event?.quote?.discountValue || 0,
    tipType: event?.quote?.tipType || 'PERCENT',
    tipValue: event?.quote?.tipValue !== undefined && event?.quote?.tipValue !== null ? event.quote.tipValue : 0,
    items: (event?.quote?.items || []).map(item => ({
      ...item,
      rowId: item.rowId || uid()
    })),
    advances: event?.quote?.advances || [],
    templateId: event?.quote?.templateId || '',
    templateIds: (() => {
      const ids = Array.isArray(event?.quote?.templateIds) && event?.quote?.templateIds.length > 0
        ? event.quote.templateIds
        : (event?.quote?.templateId ? [event.quote.templateId] : []);
      return ids.map(id => {
        if (id === "contrato_corp" || id === "contrato_social") return "ctpl_jardines";
        if (id === "contrato_hosp") return "ctpl_servihosp";
        return id;
      });
    })(),
    currency: event?.quote?.currency || 'GTQ',
    internalNotes: event?.quote?.internalNotes || '',
    version: event?.quote?.version || 1,
    versions: event?.quote?.versions || [],
    paymentType: event?.quote?.paymentType || '',
    paymentTypes: event?.quote?.paymentTypes || (event?.quote?.paymentType ? event.quote.paymentType.split(', ').filter(Boolean) : []),
    folio: event?.quote?.folio || '',
    menuMontajeEntries: event?.quote?.menuMontajeEntries || [],
    menuMontajeVersion: event?.quote?.menuMontajeVersion || 1,
    menuMontajeVersions: event?.quote?.menuMontajeVersions || [],
    advanceLogs: event?.quote?.advanceLogs || []
  });
  const savedQuoteSnapshotRef = useRef(quoteSnapshot(quote));
  // Mantiene siempre el `quote` mas reciente para que el loadDraft (que programa
  // un setTimeout en el montaje) lea el state actual y no el del primer render.
  // Asi no sobrescribe lo que el usuario ya haya seleccionado.
  const quoteRef = useRef(quote);
  useEffect(() => { quoteRef.current = quote; }, [quote]);

  useAutoSave(event, quote);

  const lastSavedQuoteRef = useRef(event?.quote && typeof event.quote === 'object' ? { ...event.quote } : null);
  const institutionFieldRef = useRef(null);
  const [serviceQty, setServiceQty] = useState(1);
  const [discountAuth, setDiscountAuth] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);



  // Load discount auth status and listen for responses

  const availableServiceDates = useMemo(() => {
    const datesSet = new Set();

    const addRange = (startStr, endStr) => {
      if (!startStr) return;
      const s = new Date(startStr + 'T00:00:00');
      const e = new Date((endStr || startStr) + 'T00:00:00');
      if (isNaN(s.getTime()) || isNaN(e.getTime())) return;
      const curr = new Date(s);
      let count = 0;
      while (curr <= e && count < 100) {
        datesSet.add(curr.toISOString().split('T')[0]);
        curr.setDate(curr.getDate() + 1);
        count++;
      }
    };

    // 1. Priorizar slots actuales de la reserva
    const currentSlots = (slots && slots.length > 0) ? slots : (eventData?.slots || eventProp?.slots || event?.slots || []);
    if (Array.isArray(currentSlots) && currentSlots.length > 0) {
      currentSlots.forEach(slot => {
        const start = slot.dateStart || slot.date;
        const end = slot.dateEnd || slot.dateStart || slot.date;
        if (start) addRange(start, end);
      });
    }

    // 2. Agregar rango de fechas de eventData / eventProp / event
    const mainDate = eventData?.date || eventProp?.date || event?.date;
    const mainEndDate = eventData?.endDate || eventProp?.endDate || event?.endDate || mainDate;
    if (mainDate) {
      addRange(mainDate, mainEndDate);
    }

    // 3. Fallback a quote.eventDate SOLO si no hay ninguna fecha de reserva
    if (datesSet.size === 0 && quote.eventDate) {
      addRange(quote.eventDate, quote.endDate || quote.eventDate);
    }

    // Convert Set to sorted Array
    const sortedDates = Array.from(datesSet).sort((a, b) => a.localeCompare(b));

    return sortedDates.length ? sortedDates : [mainDate || quote.eventDate || new Date().toISOString().split('T')[0]];
  }, [eventData?.date, eventData?.endDate, eventData?.slots, eventProp?.date, eventProp?.endDate, eventProp?.slots, event?.date, event?.endDate, event?.slots, slots, quote.eventDate, quote.endDate]);


  useEffect(() => {
    if (availableServiceDates.length > 0 && !availableServiceDates.includes(selectedServiceDate))
      setSelectedServiceDate(availableServiceDates[0]);
  }, [availableServiceDates, selectedServiceDate]);

  // Todas las fechas a mostrar en el carrito: las fechas válidas del evento +
  // cualquier fecha que tengan los ítems agregados (para que NUNCA queden ocultos).
  const allCartDates = useMemo(() => {
    const datesSet = new Set(availableServiceDates);
    const norm = (s) => String(s || '').trim().slice(0, 10);
    const fallbackDate = availableServiceDates[0] || norm(quote.eventDate);
    (quote.items || []).forEach(it => {
      const d = norm(it?.serviceDate || it?.date || it?.eventDate) || fallbackDate;
      if (d && d.length === 10) datesSet.add(d);
    });
    return Array.from(datesSet).sort((a, b) => a.localeCompare(b));
  }, [availableServiceDates, quote.items, quote.eventDate]);

  // ── Respaldo y Restauración JSON de Emergencia ──


  const totals = useMemo(() => {
    const curUser = authService.getCurrentUser();
    const canSelfAuthorize =
      curUser?.canAuthorizeDiscount === true ||
      String(curUser?.role || curUser?.rol || '').trim().toLowerCase() === 'admin';
    const hasDiscountVal = Number(quote.discountValue || 0) > 0;

    const quoteNormType = String(quote.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
    const authNormType = String(discountAuth?.tipoDescuento || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';

    // Descuento autorizado si el usuario tiene permiso directo O si existe autorización aprobada en DB
    const isDiscountApproved = canSelfAuthorize || (
      discountAuth?.estado === 'aprobado' &&
      quoteNormType === authNormType &&
      Number(quote.discountValue || 0) <= Number(discountAuth?.valorDescuento ?? quote.discountValue)
    );

    const subtotal = quote.items.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0);
    const rawDiscountAmount = quoteNormType === 'PERCENT'
      ? Math.max(0, Math.min(subtotal, subtotal * Math.min(100, Number(quote.discountValue) || 0) / 100))
      : Math.max(0, Math.min(subtotal, Number(quote.discountValue) || 0));

    // Si NO está aprobado, el descuento efectivo en totales y documentos es 0 (precio regular)
    const discountAmount = isDiscountApproved ? rawDiscountAmount : 0;
    const proposedDiscountAmount = (!isDiscountApproved && hasDiscountVal) ? rawDiscountAmount : 0;
    const netSubtotal = Math.max(0, subtotal - discountAmount);

    const rawTipValue = Math.max(0, Number(quote.tipValue || 0));
    const tipValue = Number.isFinite(rawTipValue) ? rawTipValue : 0;
    const tipAmount = quote.tipType === 'PERCENT'
      ? Math.max(0, Math.round((netSubtotal * tipValue / 100) * 100) / 100)
      : Math.max(0, Math.round(tipValue * 100) / 100);

    const total = Math.max(0, netSubtotal + tipAmount);

    let discountPendingNotice = '';
    if (!isDiscountApproved && hasDiscountVal) {
      if (discountAuth?.estado === 'pendiente') {
        discountPendingNotice = 'Descuento comercial en proceso de revisión administrativa. Montos calculados a tarifa estándar.';
      } else if (discountAuth?.estado === 'rechazado') {
        discountPendingNotice = `Descuento comercial rechazado por administración${discountAuth.respuestaMotivo ? `: ${discountAuth.respuestaMotivo}` : ''}. Montos calculados a tarifa estándar.`;
      } else {
        discountPendingNotice = 'Descuento comercial pendiente de autorización administrativa. Montos calculados a tarifa estándar.';
      }
    }

    return {
      subtotal,
      discountAmount,
      rawDiscountAmount,
      proposedDiscountAmount,
      isDiscountApproved,
      discountPendingNotice,
      netSubtotal,
      tipType: quote.tipType || 'PERCENT',
      tipValue,
      tipAmount,
      total,
      companyTotal: netSubtotal
    };
  }, [quote.items, quote.discountType, quote.discountValue, quote.tipType, quote.tipValue, discountAuth]);
  const menuMontajeSummary = useMemo(() => {
    const entries = Array.isArray(quote.menuMontajeEntries)
      ? quote.menuMontajeEntries.filter(entry => String(entry?.date || '').trim() || String(entry?.salon || '').trim())
      : [];
    const salons = [...new Set(entries.map(entry => String(entry?.salon || '').trim()).filter(Boolean))];
    const dates = [...new Set(entries.map(entry => String(entry?.date || '').trim()).filter(Boolean))];
    return {
      entries,
      count: entries.length,
      salonsLabel: salons.length ? salons.join(', ') : 'Sin salon',
      datesLabel: dates.length ? dates.join(', ') : (quote.eventDate || '-'),
      version: Number(quote.menuMontajeVersion || 1)
    };
  }, [quote.menuMontajeEntries, quote.menuMontajeVersion, quote.eventDate]);

  const abonosTotal = useMemo(() => quote.advances.reduce((sum, a) => sum + Number(a.amount || 0), 0), [quote.advances]);
  const rawSaldo = totals.total - abonosTotal;
  const saldoPendiente = Math.max(0, rawSaldo);
  const saldoAFavor = Math.max(0, abonosTotal - totals.total);
  const hasUnsavedQuoteChanges = useMemo(() => quoteSnapshot(quote) !== savedQuoteSnapshotRef.current, [quote]);


  // Construye una versión "imprimible" del quote: filtra los items
  // "huérfanos" (cuyo serviceDate ya no está en las fechas visibles del
  // carrito) para que el PDF/contrato refleje exactamente lo que el
  // usuario ve en pantalla. También pasa `printValidDates` para que el
  // menú del POS se filtre igual.

  const buildPrintableQuote = useCallback(
    (sourceQuote, totalsObj) => buildPrintableQuoteData(sourceQuote, totalsObj, availableServiceDates),
    [availableServiceDates]
  );
  const promptPrintFormatModal = () => showPrintFormatModal({ localSwal });
  const promptQuoteSavedModal = (finalQuote) => showQuoteSavedModal({ localSwal, finalQuote });

  const { pendingDraft, formatDraftDate, handleRestoreDraft, handleDiscardDraft, handleRequestClose, addServiceItem, removeServiceItem, handleSelectAllDayToggle, handleSelectRowToggle, handleDuplicateSelected, handleMoveSelected, handleLoadVersion } = useQuoteSyncAndDrafts({ availableServiceDates, event, eventData, eventProp, hasUnsavedQuoteChanges, lastSavedQuoteRef, localSwal, onClose, quote, quoteRef, savedQuoteSnapshotRef, selectedItemIds, selectedServiceDate, serviceQty, setCatalogServices, setCompanies, setCompanySearchQuery, setCompanySearchSubmitted, setContractTemplates, setCrmUsers, setDiscountAuth, setFormasPago, setHighlightedRowIds, setQuickTemplates, setQuote, setSelectedCatalogService, setSelectedItemIds, setServiceQty, setServiceSearch, setShowCompanyResults, setShowVersionPanel });
  const { downloadQuoteJsonBackup, copyQuoteJsonBackup, parsedJsonBackup, handleApplyJsonBackup, handleJsonFileChange, filteredServices, serviceCategories, serviceSubcategories, resetServiceDraft, handleEditServiceDraft, handleSaveServiceDraft, handleToggleServiceActive, handleApplyTemplate } = useQuoteCatalogAndBackup({ availableServiceDates, catalogServices, event, localSwal, quickTemplates, quote, restoreJsonText, selectedCatalogService, serviceDraft, serviceSearch, setCatalogServices, setCompanySearchQuery, setQuote, setRestoreJsonText, setSelectedCatalogService, setServiceDraft, setServiceSearch, setShowCreateServiceModal, setShowJsonBackupModal });
  const { filteredCompanies, selectedQuoteCompany, applyCompanyManager, handleCompanySelect, executeCompanySearch, handleCompanySearchKeyDown, handleClearCompanySearch, handleUnlinkCompany, openCreateCompanyModal, openEditCompanyModal, handleSaveQuickManager, resetCreateCompanyModal, handleAddOrUpdateManagerDraft, handleEditManagerDraft, handleRemoveManagerDraft, handleCreateCompany } = useQuoteCompanyManagement({ companies, companyDraft, companyDraftActive, companyDraftId, companyManagersDraft, companySearchQuery, companySearchSubmitted, creatingCompany, editingManagerId, localSwal, managerDraft, quickManagerDraft, quote, setCompanies, setCompanyDraft, setCompanyDraftActive, setCompanyDraftId, setCompanyManagersDraft, setCompanySearchQuery, setCompanySearchSubmitted, setCreatingCompany, setEditingManagerId, setManagerDraft, setQuickManagerDraft, setQuote, setSavingQuickManager, setShowCompanyResults, setShowCreateCompanyModal, setShowQuickManagerModal });
  const { advanceRows, advanceLogRows, resetAdvanceForm, handleOpenAdvances, handleStartEditAdvance, handleSaveAdvanceEntry, handleDeleteAdvanceEntry, handleExportStatementPdf } = useQuoteAdvances({ advanceEditingId, advanceEvidenceFile, buildPrintableQuote, event, eventData, eventProp, localSwal, newAdvance, onSave, quote, setAdvanceEditingId, setAdvanceEvidenceFile, setAdvanceEvidenceInputKey, setNewAdvance, setQuote, setShowAdvanceForm, setShowAdvancesModal, totals });
  const { handleSaveQuote, handleReimprimir } = useQuoteSaveAndPrint({ buildPrintableQuote, copyQuoteJsonBackup, downloadQuoteJsonBackup, event, exchangeRateDate, exchangeRateValue, hasUnsavedQuoteChanges, institutionFieldRef, lastSavedQuoteRef, localSwal, onClose, onSave, promptPrintFormatModal, promptQuoteSavedModal, quote, savedQuoteSnapshotRef, selectedQuoteCompany, setQuote, setSaving, setShowDocPanel, showOverlayAlert, totals });

  useEffect(() => {
    if (openAdvancesOnMount) {
      const timer = setTimeout(() => handleOpenAdvances(), 100);
      return () => { clearTimeout(timer); };
    }
  }, []);

  const handleSelectAllToggle = () => {
    const allSelected = quote.items.length > 0 && quote.items.every(i => selectedItemIds.has(i.rowId));
    setSelectedItemIds(allSelected ? new Set() : new Set(quote.items.map(i => i.rowId)));
  };






  const handleOpenMenuMontaje = () => {
    const eventId = event?.id || eventProp?.id || eventData?.id;
    const isSaved = eventId && !String(eventId).startsWith('evt_');
    if (isSaved) {
      window.open(`/informe/pos/${eventId}`, '_blank');
    } else {
      localSwal({
        icon: 'warning',
        title: 'Reserva no guardada',
        text: 'Por favor, guarde la reserva antes de configurar el Menú y Montaje en el nuevo sistema.',
      });
    }
  };




  return inlineMode ? (
    <div style={{ position: 'relative', width: '100%' }}>
      {saving && <LoadingSpinner mensaje="Guardando cotización..." />}
      <QuoteAdvancesContent isInline={true} abonosTotal={abonosTotal} advanceEditingId={advanceEditingId} advanceEvidenceFile={advanceEvidenceFile} advanceEvidenceInputKey={advanceEvidenceInputKey} advanceLogRows={advanceLogRows} advanceRows={advanceRows} crmUsers={crmUsers} event={event} eventData={eventData} formasPago={formasPago} handleDeleteAdvanceEntry={handleDeleteAdvanceEntry} handleExportStatementPdf={handleExportStatementPdf} handleSaveAdvanceEntry={handleSaveAdvanceEntry} handleStartEditAdvance={handleStartEditAdvance} newAdvance={newAdvance} onClose={onClose} quote={quote} resetAdvanceForm={resetAdvanceForm} saldoAFavor={saldoAFavor} saldoPendiente={saldoPendiente} setAdvanceEvidenceFile={setAdvanceEvidenceFile} setAdvanceEvidenceInputKey={setAdvanceEvidenceInputKey} setNewAdvance={setNewAdvance} setPreviewVoucher={setPreviewVoucher} setShowAdvanceForm={setShowAdvanceForm} setShowAdvancesModal={setShowAdvancesModal} setShowTraceabilityLogs={setShowTraceabilityLogs} showAdvanceForm={showAdvanceForm} showTraceabilityLogs={showTraceabilityLogs} />
      <QuotePreviewVoucherModal previewVoucher={previewVoucher} quote={quote} setPreviewVoucher={setPreviewVoucher} />
    </div>
  ) : (
    <>
      {saving && <LoadingSpinner mensaje="Guardando cotización..." />}
      {isMobileView ? (
        <QuoteMobileView abonosTotal={abonosTotal} addServiceItem={addServiceItem} allCartDates={allCartDates} applyCompanyManager={applyCompanyManager} authLoading={authLoading} availableServiceDates={availableServiceDates} companySearchQuery={companySearchQuery} companySearchSubmitted={companySearchSubmitted} contractTemplates={contractTemplates} discountAuth={discountAuth} event={event} executeCompanySearch={executeCompanySearch} filteredCompanies={filteredCompanies} filteredServices={filteredServices} formatDraftDate={formatDraftDate} handleApplyTemplate={handleApplyTemplate} handleClearCompanySearch={handleClearCompanySearch} handleCompanySearchKeyDown={handleCompanySearchKeyDown} handleCompanySelect={handleCompanySelect} handleDiscardDraft={handleDiscardDraft} handleLoadVersion={handleLoadVersion} handleOpenAdvances={handleOpenAdvances} handleReimprimir={handleReimprimir} handleRequestClose={handleRequestClose} handleRestoreDraft={handleRestoreDraft} handleSaveQuote={handleSaveQuote} handleStepItemQty={handleStepItemQty} handleUnlinkCompany={handleUnlinkCompany} mobileTab={mobileTab} navigate={navigate} openCreateCompanyModal={openCreateCompanyModal} openEditCompanyModal={openEditCompanyModal} pendingDraft={pendingDraft} quickTemplates={quickTemplates} quote={quote} removeServiceItem={removeServiceItem} saldoPendiente={saldoPendiente} saving={saving} selectedCatalogService={selectedCatalogService} selectedQuoteCompany={selectedQuoteCompany} selectedServiceDate={selectedServiceDate} serviceQty={serviceQty} serviceSearch={serviceSearch} setAuthLoading={setAuthLoading} setCompanySearchQuery={setCompanySearchQuery} setDiscountAuth={setDiscountAuth} setMobileTab={setMobileTab} setQuickManagerDraft={setQuickManagerDraft} setQuote={setQuote} setSelectedCatalogService={setSelectedCatalogService} setSelectedServiceDate={setSelectedServiceDate} setServiceQty={setServiceQty} setServiceSearch={setServiceSearch} setShowCompanyResults={setShowCompanyResults} setShowCreateServiceModal={setShowCreateServiceModal} setShowDocPanel={setShowDocPanel} setShowJsonBackupModal={setShowJsonBackupModal} setShowQuickManagerModal={setShowQuickManagerModal} showCompanyResults={showCompanyResults} showDocPanel={showDocPanel} tipConfig={tipConfig} totals={totals} />
      ) : (
        <QuoteDesktopView abonosTotal={abonosTotal} addServiceItem={addServiceItem} allCartDates={allCartDates} applyCompanyManager={applyCompanyManager} authLoading={authLoading} availableServiceDates={availableServiceDates} companySearchQuery={companySearchQuery} companySearchSubmitted={companySearchSubmitted} contractTemplates={contractTemplates} discountAuth={discountAuth} event={event} exchangeRateDate={exchangeRateDate} exchangeRateValue={exchangeRateValue} executeCompanySearch={executeCompanySearch} filteredCompanies={filteredCompanies} filteredServices={filteredServices} formasPago={formasPago} formatDraftDate={formatDraftDate} handleApplyTemplate={handleApplyTemplate} handleClearCompanySearch={handleClearCompanySearch} handleCompanySearchKeyDown={handleCompanySearchKeyDown} handleCompanySelect={handleCompanySelect} handleDiscardDraft={handleDiscardDraft} handleDuplicateSelected={handleDuplicateSelected} handleLoadVersion={handleLoadVersion} handleMoveSelected={handleMoveSelected} handleOpenAdvances={handleOpenAdvances} handleReimprimir={handleReimprimir} handleRequestClose={handleRequestClose} handleRestoreDraft={handleRestoreDraft} handleSaveQuote={handleSaveQuote} handleSelectAllDayToggle={handleSelectAllDayToggle} handleSelectRowToggle={handleSelectRowToggle} handleUnlinkCompany={handleUnlinkCompany} highlightedRowIds={highlightedRowIds} institutionFieldRef={institutionFieldRef} menuMontajeSummary={menuMontajeSummary} mobileTab={mobileTab} navigate={navigate} openCreateCompanyModal={openCreateCompanyModal} openEditCompanyModal={openEditCompanyModal} pendingDraft={pendingDraft} quickTemplates={quickTemplates} quote={quote} removeServiceItem={removeServiceItem} saldoAFavor={saldoAFavor} saldoPendiente={saldoPendiente} saving={saving} selectedCatalogService={selectedCatalogService} selectedItemIds={selectedItemIds} selectedQuoteCompany={selectedQuoteCompany} selectedServiceDate={selectedServiceDate} serviceQty={serviceQty} serviceSearch={serviceSearch} setAuthLoading={setAuthLoading} setCompanySearchQuery={setCompanySearchQuery} setDiscountAuth={setDiscountAuth} setMobileTab={setMobileTab} setQuickManagerDraft={setQuickManagerDraft} setQuote={setQuote} setSelectedCatalogService={setSelectedCatalogService} setSelectedItemIds={setSelectedItemIds} setSelectedServiceDate={setSelectedServiceDate} setServiceQty={setServiceQty} setServiceSearch={setServiceSearch} setShowCompanyResults={setShowCompanyResults} setShowCreateServiceModal={setShowCreateServiceModal} setShowDocPanel={setShowDocPanel} setShowJsonBackupModal={setShowJsonBackupModal} setShowQuickManagerModal={setShowQuickManagerModal} showCompanyResults={showCompanyResults} showDocPanel={showDocPanel} tipConfig={tipConfig} totals={totals} />
      )}
      <QuoteSubModals abonosTotal={abonosTotal} advanceEditingId={advanceEditingId} advanceEvidenceFile={advanceEvidenceFile} advanceEvidenceInputKey={advanceEvidenceInputKey} advanceLogRows={advanceLogRows} advanceRows={advanceRows} catalogServices={catalogServices} companies={companies} companyDraft={companyDraft} companyDraftActive={companyDraftActive} companyDraftId={companyDraftId} companyManagersDraft={companyManagersDraft} copyQuoteJsonBackup={copyQuoteJsonBackup} creatingCompany={creatingCompany} crmUsers={crmUsers} downloadQuoteJsonBackup={downloadQuoteJsonBackup} editingManagerId={editingManagerId} event={event} eventData={eventData} formasPago={formasPago} handleAddOrUpdateManagerDraft={handleAddOrUpdateManagerDraft} handleApplyJsonBackup={handleApplyJsonBackup} handleCreateCompany={handleCreateCompany} handleDeleteAdvanceEntry={handleDeleteAdvanceEntry} handleEditManagerDraft={handleEditManagerDraft} handleEditServiceDraft={handleEditServiceDraft} handleExportStatementPdf={handleExportStatementPdf} handleJsonFileChange={handleJsonFileChange} handleRemoveManagerDraft={handleRemoveManagerDraft} handleSaveAdvanceEntry={handleSaveAdvanceEntry} handleSaveQuickManager={handleSaveQuickManager} handleSaveServiceDraft={handleSaveServiceDraft} handleStartEditAdvance={handleStartEditAdvance} handleToggleServiceActive={handleToggleServiceActive} isMobileView={isMobileView} managerDraft={managerDraft} newAdvance={newAdvance} onClose={onClose} parsedJsonBackup={parsedJsonBackup} previewVoucher={previewVoucher} quickManagerDraft={quickManagerDraft} quote={quote} registeredServiceSearch={registeredServiceSearch} resetAdvanceForm={resetAdvanceForm} resetCreateCompanyModal={resetCreateCompanyModal} resetServiceDraft={resetServiceDraft} restoreFileInputRef={restoreFileInputRef} restoreJsonText={restoreJsonText} saldoAFavor={saldoAFavor} saldoPendiente={saldoPendiente} savingQuickManager={savingQuickManager} selectedQuoteCompany={selectedQuoteCompany} serviceCategories={serviceCategories} serviceDraft={serviceDraft} serviceModalTab={serviceModalTab} serviceSubcategories={serviceSubcategories} setAdvanceEvidenceFile={setAdvanceEvidenceFile} setAdvanceEvidenceInputKey={setAdvanceEvidenceInputKey} setCompanyDraft={setCompanyDraft} setCompanyDraftActive={setCompanyDraftActive} setManagerDraft={setManagerDraft} setNewAdvance={setNewAdvance} setPreviewVoucher={setPreviewVoucher} setQuickManagerDraft={setQuickManagerDraft} setRegisteredServiceSearch={setRegisteredServiceSearch} setRestoreJsonText={setRestoreJsonText} setServiceDraft={setServiceDraft} setServiceModalTab={setServiceModalTab} setShowAdvanceForm={setShowAdvanceForm} setShowAdvancesModal={setShowAdvancesModal} setShowCreateServiceModal={setShowCreateServiceModal} setShowJsonBackupModal={setShowJsonBackupModal} setShowQuickManagerModal={setShowQuickManagerModal} setShowTraceabilityLogs={setShowTraceabilityLogs} showAdvanceForm={showAdvanceForm} showAdvancesModal={showAdvancesModal} showCreateCompanyModal={showCreateCompanyModal} showCreateServiceModal={showCreateServiceModal} showJsonBackupModal={showJsonBackupModal} showQuickManagerModal={showQuickManagerModal} showTraceabilityLogs={showTraceabilityLogs} />
    </>
  );
}

