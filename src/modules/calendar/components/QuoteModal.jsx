import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import Swal from 'sweetalert2';
import {
  Copy,
  ArrowUp,
  ArrowDown,
  X,
  Check,
  Building2,
  FileText,
  Search,
  Plus,
  Sparkles,
  Lock,
  Clock,
  CheckCircle2,
  XCircle,
  Calendar,
  AlertTriangle,
  Trash2,
  CreditCard,
  Printer,
  Save,
  ShoppingCart,
  Pencil,
  Info,
  UserPlus,
  PlusCircle,
  Coins,
  Wallet,
  UploadCloud,
  CheckCircle,
  AlertCircle,
  Eye,
  RotateCcw,
  RefreshCw,
  FileDown,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon
} from 'lucide-react';
import authService from '../../../services/authService';
import {
  loadState as loadCrmState,
  saveCompanyApi,
  saveQuickManagerApi,
  saveServiceApi,
  getExchangeRateApi,
  resolveExchangeRateAtDateApi,
  getTipConfigApi,
  getEventAdvancesApi,
  addEventAdvanceApi,
  updateEventAdvanceApi,
  deleteEventAdvanceApi
} from '../../../services/stateService';
import { generateQuotePrintDocument } from '../../../utils/printUtils';
import api, { withAuthTokenUrl } from '../../../services/api';
import socketService from '../../../services/socketService';
import { useAutoSave, saveDraft, loadDraft, clearDraft } from '../../../hooks/useAutoSave';
import LoadingSpinner from '../../../components/LoadingSpinner';
import { compressEvidenceFile } from '../../../utils/imageUtils';
import './quoteMobile.css';


const uid = () => `row_${Math.random().toString(36).substr(2, 8)}`;
const moneyGT = (amount, currency = 'GTQ') => {
  const val = Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'USD' ? `$ ${val}` : `Q ${val}`;
};
const quoteSnapshot = (quote) => JSON.stringify(quote || {});
const todayISO = () => new Date().toISOString().split('T')[0];
const calculateDueDate = (eventDateStr) => {
  if (!eventDateStr) return '';
  const d = new Date(eventDateStr + 'T00:00:00');
  d.setDate(d.getDate() - 30);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const normalizeAdvancePaymentType = (rawType) => {
  const value = String(rawType || '').trim().toLowerCase();
  if (value === 'credito') return 'Credito';
  if (value === 'deposito' || value === 'depósito') return 'Deposito';
  if (value === 'efectivo') return 'Efectivo';
  if (value === 'tarjeta') return 'Tarjeta';
  if (value === 'transferencia') return 'Transferencia';
  if (value === 'cheque') return 'Cheque';
  return rawType || 'Efectivo';
};
const normalizeAdvance = (rawAdvance, index = 0) => {
  const amount = Number(rawAdvance?.amount || 0);
  return {
    id: String(rawAdvance?.id || `adv_${index + 1}`).trim() || `adv_${index + 1}`,
    amount: Number.isFinite(amount) ? Math.max(0, amount) : 0,
    paymentType: normalizeAdvancePaymentType(rawAdvance?.paymentType || rawAdvance?.method),
    date: String(rawAdvance?.date || '').trim(),
    voucherNumber: String(rawAdvance?.voucherNumber || rawAdvance?.boleta || '').trim(),
    description: String(rawAdvance?.description || rawAdvance?.notes || '').trim(),
    evidenceName: String(rawAdvance?.evidenceName || rawAdvance?.evidence?.name || '').trim(),
    evidenceType: String(rawAdvance?.evidenceType || rawAdvance?.evidence?.type || '').trim(),
    evidenceDataUrl: String(rawAdvance?.evidenceDataUrl || rawAdvance?.evidence?.dataUrl || '').trim(),
    createdAt: String(rawAdvance?.createdAt || '').trim(),
    createdByUserId: String(rawAdvance?.createdByUserId || '').trim(),
    createdByName: String(rawAdvance?.createdByName || '').trim()
  };
};
const formatAdvanceDetail = (advanceLike) => {
  const paymentType = String(advanceLike?.paymentType || 'Anticipo').trim() || 'Anticipo';
  const voucher = String(advanceLike?.voucherNumber || '').trim();
  const description = String(advanceLike?.description || '').trim();
  return [paymentType, voucher ? `Boleta ${voucher}` : '', description].filter(Boolean).join(' | ');
};
const readFileAsDataUrl = (file) => new Promise((resolve) => {
  if (!file) return resolve('');
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ''));
  reader.onerror = () => resolve('');
  reader.readAsDataURL(file);
});
const emptyCompanyDraft = {
  name: '',
  owner: '',
  email: '',
  nit: '',
  businessName: '',
  eventType: 'Social',
  address: '',
  phone: '',
  notes: ''
};
const emptyManagerDraft = { id: '', name: '', phone: '', email: '', address: '' };
const emptyServiceDraft = {
  id: '',
  name: '',
  price: '',
  category: '',
  subcategory: '',
  quantityMode: 'MANUAL',
  description: '',
  active: true
};

function QuoteDiscountAuthControl({
  quote,
  setQuote,
  discountAuth,
  setDiscountAuth,
  totals,
  event,
  curUser,
  authLoading,
  setAuthLoading,
  isMobile = false
}) {
  const isAuthorizer = curUser?.canAuthorizeDiscount === true || String(curUser?.role || curUser?.rol || '').trim().toLowerCase() === 'admin';
  const hasDiscount = Number(quote.discountValue || 0) > 0;
  if (!hasDiscount && !discountAuth) return null;
  if (isAuthorizer && !discountAuth) return null;

  const isPending = discountAuth?.estado === 'pendiente';
  const isApproved = totals.isDiscountApproved;
  const isRejected = discountAuth?.estado === 'rechazado';

  const normDiscType = (t) => String(t || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
  const quoteNormType = normDiscType(quote.discountType);
  const pendingType = normDiscType(discountAuth?.tipoDescuento);
  const pendingVal = Number(discountAuth?.valorDescuento || 0);
  const isPendingModified = isPending && (
    quoteNormType !== pendingType || Number(quote.discountValue || 0) !== pendingVal
  );

  const approvedVal = Number(discountAuth?.valorDescuento || 0);
  const approvedType = normDiscType(discountAuth?.tipoDescuento);
  const isApprovedExceeded = discountAuth?.estado === 'aprobado' && !isApproved && hasDiscount && (
    quoteNormType !== approvedType || Number(quote.discountValue || 0) > approvedVal
  );

  const needsRequest = !isPending && !isApproved && (hasDiscount || isRejected);

  const handleSolicitar = async (isUpdate = false) => {
    setAuthLoading(true);
    try {
      const user = authService.getCurrentUser() || curUser;
      const solicitanteId = user?.id || '';
      if (!solicitanteId) {
        toast.error('No se pudo identificar tu usuario. Por favor recarga la página o inicia sesión.');
        return;
      }
      const eventoId = event?.id || event?.code || '';
      if (!eventoId) { toast.error('ID de evento no disponible'); return; }
      const proposedMonto = totals.rawDiscountAmount || totals.proposedDiscountAmount || 0;
      await api.post('/api/discount-auth/solicitar', {
        eventoId, cotizacionId: quote.code || null,
        tipoDescuento: quote.discountType, valorDescuento: Number(quote.discountValue),
        montoDescuento: proposedMonto, solicitanteId,
        eventoNombre: event?.name || '', eventoCliente: quote.companyName || '',
        eventoFecha: event?.date || quote.eventDate || '', eventoSalon: event?.salon || quote.venue || '',
        eventoTotal: totals.total,
      });
      setDiscountAuth({
        estado: 'pendiente',
        tipoDescuento: quote.discountType,
        valorDescuento: Number(quote.discountValue),
        montoDescuento: proposedMonto,
        editado: isUpdate
      });
      toast.success(isUpdate ? 'Solicitud actualizada y reenviada a administración' : 'Solicitud de autorización enviada');
    } catch (err) {
      toast.error('Error al solicitar: ' + (err.message || ''));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelar = async () => {
    if (!window.confirm('¿Deseas cancelar la solicitud de descuento pendiente con administración?')) return;
    setAuthLoading(true);
    try {
      const user = authService.getCurrentUser() || curUser;
      const solicitanteId = user?.id || '';
      const eventoId = event?.id || event?.code || '';
      if (!eventoId) return;
      await api.post('/api/discount-auth/cancelar', { eventoId, solicitanteId });
      setDiscountAuth(null);
      setQuote(prev => ({ ...prev, discountValue: 0 }));
      toast.success('Solicitud de descuento cancelada');
    } catch (err) {
      toast.error('Error al cancelar solicitud: ' + (err.message || ''));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div style={{ marginTop: isMobile ? 6 : 8, paddingTop: isMobile ? 6 : 8, borderTop: '1px solid #e2e8f0' }}>
      {isPendingModified ? (
        <div>
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '7px 9px', marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: '#92400e', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={13} strokeWidth={2.2} color="#d97706" />
              <span>Monto de descuento modificado</span>
            </div>
            <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 3 }}>
              Solicitud actual: <strong>{pendingType === 'PERCENT' ? `${pendingVal}%` : `Q ${pendingVal.toLocaleString('es-GT', { minimumFractionDigits: 2 })}`}</strong>
              {' → '}
              Nuevo valor: <strong>{quote.discountType === 'PERCENT' ? `${quote.discountValue}%` : `Q ${Number(quote.discountValue || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}`}</strong>
            </div>
          </div>
          <button
            type="button"
            disabled={authLoading}
            onClick={() => handleSolicitar(true)}
            style={{ width: '100%', padding: '7px 0', fontSize: 11, fontWeight: 700, border: '1px solid #0284c7', borderRadius: 6, background: '#f0f9ff', color: '#0369a1', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 4 }}
          >
            <RefreshCw size={12} strokeWidth={2.2} />
            <span>{authLoading ? 'Actualizando...' : 'Actualizar y Reenviar Solicitud'}</span>
          </button>
          <button
            type="button"
            disabled={authLoading}
            onClick={handleCancelar}
            style={{ width: '100%', padding: '4px 0', fontSize: 10.5, fontWeight: 600, border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', textDecoration: 'underline' }}
          >
            Cancelar solicitud de descuento
          </button>
        </div>
      ) : isPending ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 0', borderRadius: 6, background: '#fef3c7', color: '#92400e', fontSize: 11, fontWeight: 700 }}>
            <Clock size={12} strokeWidth={2.2} />
            <span>Autorización pendiente ({pendingType === 'PERCENT' ? `${pendingVal}%` : `Q ${pendingVal.toLocaleString('es-GT', { minimumFractionDigits: 2 })}`})</span>
          </div>
          <button
            type="button"
            disabled={authLoading}
            onClick={handleCancelar}
            style={{ background: 'transparent', border: 'none', color: '#dc2626', fontSize: 10.5, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline', padding: '2px 0' }}
          >
            Cancelar solicitud pendiente
          </button>
        </div>
      ) : isApprovedExceeded ? (
        <div>
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '7px 9px', marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: '#991b1b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={13} strokeWidth={2.2} color="#dc2626" />
              <span>Supera el descuento autorizado</span>
            </div>
            <div style={{ fontSize: 10.5, color: '#b91c1c', marginTop: 3 }}>
              Autorizado: <strong>{approvedType === 'PERCENT' ? `${approvedVal}%` : `Q ${approvedVal.toLocaleString('es-GT', { minimumFractionDigits: 2 })}`}</strong>
              {' · '}
              Ingresado: <strong>{quote.discountType === 'PERCENT' ? `${quote.discountValue}%` : `Q ${Number(quote.discountValue || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}`}</strong>
            </div>
          </div>
          <button
            type="button"
            disabled={authLoading}
            onClick={() => handleSolicitar(true)}
            style={{ width: '100%', padding: '7px 0', fontSize: 11, fontWeight: 700, border: '1px solid #f59e0b', borderRadius: 6, background: '#fffbeb', color: '#92400e', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Lock size={12} strokeWidth={2.2} />
            <span>{authLoading ? 'Enviando...' : 'Solicitar nueva autorización por incremento'}</span>
          </button>
        </div>
      ) : isApproved ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 0', borderRadius: 6, background: '#d1fae5', color: '#065f46', fontSize: 11, fontWeight: 700 }}>
          <CheckCircle2 size={13} strokeWidth={2.2} />
          <span>Descuento autorizado {discountAuth?.tipoDescuento === 'PERCENT' ? `(hasta ${approvedVal}%)` : `(hasta Q ${approvedVal.toLocaleString('es-GT', { minimumFractionDigits: 2 })})`}</span>
        </div>
      ) : isRejected && !needsRequest ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 0', borderRadius: 6, background: '#fee2e2', color: '#991b1b', fontSize: 11, fontWeight: 700 }}>
            <XCircle size={13} strokeWidth={2.2} />
            <span>Descuento rechazado{discountAuth?.respuestaMotivo ? `: ${discountAuth.respuestaMotivo}` : ''}</span>
          </div>
          <button
            type="button"
            disabled={authLoading}
            onClick={() => handleSolicitar(false)}
            style={{ width: '100%', padding: '6px 0', fontSize: 11, fontWeight: 700, border: '1px solid #f59e0b', borderRadius: 6, background: '#fffbeb', color: '#92400e', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Lock size={12} strokeWidth={2.2} />
            <span>{authLoading ? 'Enviando...' : 'Re-solicitar con nuevo monto'}</span>
          </button>
        </div>
      ) : needsRequest ? (
        <button
          type="button"
          disabled={authLoading}
          onClick={() => handleSolicitar(false)}
          style={{ width: '100%', padding: '7px 0', fontSize: 11, fontWeight: 700, border: '1px solid #f59e0b', borderRadius: 6, background: '#fffbeb', color: '#92400e', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
        >
          <Lock size={12} strokeWidth={2.2} />
          <span>{authLoading ? 'Enviando...' : (isRejected ? 'Re-solicitar con nuevo monto' : 'Solicitar autorización')}</span>
        </button>
      ) : null}
    </div>
  );
}

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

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
    const el = document.createElement('div');
    el.innerHTML = `<div data-overlay style="position:fixed;inset:0;z-index:10000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.4);font-family:Inter,sans-serif;">
      <div style="background:#fff;border-radius:12px;padding:24px 28px;max-width:420px;width:90%;box-shadow:0 20px 60px rgba(0,0,0,0.3);text-align:center;">
        <div style="width:48px;height:48px;border-radius:50%;background:${bgColors[icon]};display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${iconColors[icon]}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${svgPaths[icon]}</svg>
        </div>
        <h2 style="font-size:1.1rem;font-weight:700;color:#0f172a;margin:0 0 4px;">${title}</h2>
        <div style="font-size:0.85rem;color:#475569;margin:0 0 16px;">${html}</div>
        <button onclick="this.parentElement.parentElement.remove()" style="padding:10px 28px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:0.85rem;font-weight:600;cursor:pointer;">Entendido</button>
      </div>
    </div>`;
    document.documentElement.appendChild(el);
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

  // Sincroniza companySearchQuery SOLO cuando el ID/código del evento cambia externamente (sin pisar cuando el usuario borra o busca)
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
  // ─── Auto-save draft to localStorage ───
  useAutoSave(event, quote);

  const lastSavedQuoteRef = useRef(event?.quote && typeof event.quote === 'object' ? { ...event.quote } : null);
  const institutionFieldRef = useRef(null);

  const [serviceQty, setServiceQty] = useState(1);

  const [discountAuth, setDiscountAuth] = useState(null); // { estado, id, ... } or null
  const [authLoading, setAuthLoading] = useState(false);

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
    if (openAdvancesOnMount) {
      const timer = setTimeout(() => handleOpenAdvances(), 100);
      return () => { clearTimeout(timer); };
    }
  }, []);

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

  // Load discount auth status and listen for responses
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

    const unsubState = socketService.on('state-updated', async () => {
      try {
        const freshData = await loadCrmState({ cacheBust: true });
        if (Array.isArray(freshData?.companies)) {
          setCompanies(freshData.companies);
        }
        const currentEvId = String(event?.id || eventData?.id || eventProp?.id || '').trim();
        if (currentEvId) {
          const freshEvent = (freshData?.events || []).find(e => (currentEvId && String(e.id || '').trim() === currentEvId) || (e.id_grupo && currentEvId && String(e.id_grupo).trim() === currentEvId));
          if (freshEvent?.quote?.advances) {
            setQuote(prev => ({
              ...prev,
              advances: freshEvent.quote.advances || prev.advances,
              advanceLogs: freshEvent.quote.advanceLogs || prev.advanceLogs
              // PROTECCIÓN CRÍTICA: NUNCA sobreescribir prev.items desde sockets en segundo plano
            }));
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

  const filteredCompanies = useMemo(() => {
    const term = companySearchSubmitted.trim().toLowerCase();
    if (!term) return [];
    return companies.filter(c => c.name?.toLowerCase().includes(term) || c.nit?.toLowerCase().includes(term)).slice(0, 8);
  }, [companySearchSubmitted, companies]);
  const selectedQuoteCompany = useMemo(() => {
    if (quote.companyId) {
      const byId = companies.find(c => String(c.id || '').trim() === String(quote.companyId).trim());
      if (byId) {
        // Protección contra colisión de IDs heredados (ej. ID 10/100/1000 que pertenecía a otro cliente):
        // Si el evento ya tiene un quote.companyName explícito y difiere del nombre de la empresa del ID,
        // no forzar la empresa del ID colisionado sino buscar por nombre o devolver null.
        if (quote.companyName && String(byId.name || '').trim().toLowerCase() !== String(quote.companyName).trim().toLowerCase()) {
          const byName = companies.find(c => String(c.name || '').trim().toLowerCase() === String(quote.companyName).trim().toLowerCase());
          if (byName) return byName;
          return null;
        }
        return byId;
      }
    }
    if (quote.companyName) {
      const nameNorm = quote.companyName.trim().toLowerCase();
      const byName = companies.find(c => String(c.name || '').trim().toLowerCase() === nameNorm);
      if (byName) return byName;
    }
    return null;
  }, [companies, quote.companyId, quote.companyName]);

  const applyCompanyManager = (company, managerId) => {
    if (!company) return;
    const managers = Array.isArray(company.managers) ? company.managers : [];
    const targetId = String(managerId || '').trim();
    let manager = null;
    if (targetId && targetId !== '__current_custom__') {
      manager = managers.find(m => String(m.id || '').trim() === targetId)
        || managers.find(m => String(m.name || '').trim().toLowerCase() === targetId.toLowerCase())
        || null;
    }
    if (!manager && (!targetId || targetId === '__current_custom__') && (quote.managerId || quote.contact)) {
      manager = managers.find(m => String(m.id || '').trim() === String(quote.managerId || '').trim())
        || managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
        || null;
    }
    if (!manager && managers.length > 0) {
      manager = managers[0] || null;
    }

    setQuote(prev => ({
      ...prev,
      companyId: company.id || prev.companyId,
      companyName: company.name || prev.companyName,
      contact: manager?.name || company.owner || prev.contact || '',
      email: manager?.email || company.email || prev.email || '',
      phone: manager?.phone || company.phone || prev.phone || '',
      nit: company.nit || prev.nit || '',
      billTo: company.businessName || company.billTo || company.name || prev.billTo || '',
      address: company.address || prev.address || '',
      eventType: company.eventType || prev.eventType || 'Social',
      managerId: manager?.id || (manager ? manager.name : (company.owner ? `mgr_${company.owner}` : '')),
      managerName: manager?.name || company.owner || (prev.managerName || ''),
      dueDate: prev.eventDate ? calculateDueDate(prev.eventDate) : prev.dueDate
    }));
  };

  const handleCompanySelect = (c) => {
    let targetMgrId = '';
    if (Array.isArray(c.managers) && c.managers.length > 0) {
      const matchByName = c.managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase());
      targetMgrId = matchByName?.id || c.managers[0]?.id || '';
    }
    applyCompanyManager(c, targetMgrId);
    setCompanySearchQuery(c.name);
    setCompanySearchSubmitted('');
    setShowCompanyResults(false);
  };

  const executeCompanySearch = (customTerm) => {
    const term = typeof customTerm === 'string' ? customTerm.trim() : companySearchQuery.trim();
    if (term) {
      setCompanySearchSubmitted(term);
      setShowCompanyResults(true);
    } else {
      setCompanySearchSubmitted('');
      setShowCompanyResults(false);
    }
  };

  const handleCompanySearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      executeCompanySearch();
    }
  };

  const handleClearCompanySearch = () => {
    setCompanySearchQuery('');
    setCompanySearchSubmitted('');
    setShowCompanyResults(false);
  };

  const handleUnlinkCompany = () => {
    setQuote(prev => ({
      ...prev,
      companyId: '',
      companyName: '',
      managerId: '',
      managerName: ''
    }));
    setCompanySearchQuery('');
    setCompanySearchSubmitted('');
    setShowCompanyResults(false);
  };

  // Abre el modal para crear una NUEVA empresa (siempre con ID único nuevo)
  const openCreateCompanyModal = () => {
    resetCreateCompanyModal();
    setCompanyDraftId(''); // ID vacío garantiza generar nuevo ID único y no sobreescribir ninguna empresa existente
    const initialManagers = (quote.contact || quote.managerName) ? [{
      id: `mgr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: quote.contact || quote.managerName || '',
      phone: quote.phone || '',
      email: quote.email || '',
      address: quote.address || ''
    }] : [];
    const seedName = companySearchSubmitted.trim() || companySearchQuery.trim() || quote.companyName || '';
    setCompanyDraft({
      ...emptyCompanyDraft,
      name: seedName,
      businessName: seedName,
      owner: quote.contact || quote.managerName || '',
      email: quote.email || '',
      phone: quote.phone || '',
      nit: quote.nit || '',
      address: quote.address || '',
      eventType: quote.eventType || 'Social'
    });
    setCompanyManagersDraft(initialManagers);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
    setCompanyDraftActive(true);
    setShowCreateCompanyModal(true);
  };

  // Abre el modal para EDITAR explícitamente la empresa actual seleccionada
  const openEditCompanyModal = (targetComp = null) => {
    const existing = targetComp || selectedQuoteCompany;
    if (!existing) return;
    setCompanyDraftId(existing.id || '');
    setCompanyDraft({
      name: existing.name || '',
      owner: existing.owner || '',
      email: existing.email || '',
      nit: existing.nit || '',
      businessName: existing.businessName || existing.billTo || existing.name || '',
      eventType: existing.eventType || 'Social',
      address: existing.address || '',
      phone: existing.phone || '',
      notes: existing.notes || ''
    });
    setCompanyDraftActive(existing.active !== false);
    setCompanyManagersDraft(Array.isArray(existing.managers) ? existing.managers.map(m => ({ ...m })) : []);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
    setShowCreateCompanyModal(true);
  };

  // Agrega un encargado rápidamente a la empresa actualmente seleccionada
  const handleSaveQuickManager = async () => {
    const targetComp = selectedQuoteCompany;
    if (!targetComp) {
      toast.error('Primero selecciona o crea una empresa.');
      return;
    }
    const name = quickManagerDraft.name.trim();
    if (!name) {
      toast.error('El nombre del encargado es obligatorio.');
      return;
    }
    setSavingQuickManager(true);
    try {
      const newManager = {
        id: `mgr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        phone: quickManagerDraft.phone.trim(),
        email: quickManagerDraft.email.trim(),
        address: quickManagerDraft.address.trim()
      };
      const savedManager = await saveQuickManagerApi(targetComp.id, newManager);
      const existingManagers = Array.isArray(targetComp.managers) ? targetComp.managers : [];
      const updatedComp = {
        ...targetComp,
        owner: targetComp.owner || name,
        managers: [...existingManagers.filter(m => String(m.id) !== String(savedManager.id)), savedManager]
      };
      setCompanies(prev => prev.map(c => String(c.id).trim() === String(targetComp.id).trim() ? updatedComp : c));
      applyCompanyManager(updatedComp, savedManager.id);
      setShowQuickManagerModal(false);
      setQuickManagerDraft({ name: '', phone: '', email: '', address: '' });
      toast.success(`Encargado "${name}" agregado a ${updatedComp.name}`);
    } catch (err) {
      console.error('Error guardando encargado rápido:', err);
      toast.error('Error al guardar el encargado.');
    } finally {
      setSavingQuickManager(false);
    }
  };

  const resetCreateCompanyModal = () => {
    setShowCreateCompanyModal(false);
    setCompanyDraftId('');
    setCompanyDraft(emptyCompanyDraft);
    setCompanyDraftActive(true);
    setCompanyManagersDraft([]);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
  };

  const handleCompanyDraftSelect = (companyId) => {
    setCompanyDraftId(companyId);
    const selected = companies.find(c => String(c.id || '') === String(companyId || ''));
    if (!selected) {
      setCompanyDraft(emptyCompanyDraft);
      setCompanyManagersDraft([]);
      setManagerDraft(emptyManagerDraft);
      setEditingManagerId('');
      setCompanyDraftActive(true);
      return;
    }
    setCompanyDraft({
      name: selected.name || '',
      owner: selected.owner || '',
      email: selected.email || '',
      nit: selected.nit || '',
      businessName: selected.businessName || selected.billTo || selected.name || '',
      eventType: selected.eventType || 'Social',
      address: selected.address || '',
      phone: selected.phone || '',
      notes: selected.notes || ''
    });
    setCompanyManagersDraft(Array.isArray(selected.managers) ? selected.managers : []);
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
    setCompanyDraftActive(true);
  };

  const handleAddOrUpdateManagerDraft = () => {
    const clean = {
      id: editingManagerId || `mgr_${Date.now()}`,
      name: managerDraft.name.trim(),
      phone: managerDraft.phone.trim(),
      email: managerDraft.email.trim(),
      address: managerDraft.address.trim()
    };
    if (!clean.name) {
      localSwal({ icon: 'warning', title: 'Falta encargado', text: 'Escriba el nombre del encargado.' });
      return;
    }
    setCompanyManagersDraft(prev => editingManagerId
      ? prev.map(item => String(item.id || '') === String(editingManagerId) ? clean : item)
      : [...prev, clean]);
    if (!companyDraft.owner) setCompanyDraft(prev => ({ ...prev, owner: clean.name }));
    setManagerDraft(emptyManagerDraft);
    setEditingManagerId('');
  };

  const handleEditManagerDraft = (manager) => {
    setEditingManagerId(String(manager.id || ''));
    setManagerDraft({
      id: manager.id || '',
      name: manager.name || '',
      phone: manager.phone || '',
      email: manager.email || '',
      address: manager.address || ''
    });
  };

  const handleRemoveManagerDraft = (managerId) => {
    setCompanyManagersDraft(prev => prev.filter(item => String(item.id || '') !== String(managerId || '')));
    if (String(editingManagerId) === String(managerId || '')) {
      setEditingManagerId('');
      setManagerDraft(emptyManagerDraft);
    }
  };

  const handleCreateCompany = async () => {
    if (creatingCompany) return;
    const clean = Object.fromEntries(Object.entries(companyDraft).map(([key, value]) => [key, String(value || '').trim()]));
    if (!clean.name) {
      localSwal({ icon: 'warning', title: 'Falta empresa', text: 'Escriba el nombre de la empresa.' });
      return;
    }

    // Recopilar managers del borrador con fallbacks automáticos
    let effectiveManagers = [...companyManagersDraft];

    // Fallback 1: Si hay algo escrito en los inputs de encargado borrador pero no hizo clic en "+ Encargado"
    if (managerDraft.name && managerDraft.name.trim()) {
      effectiveManagers.push({
        id: editingManagerId || `mgr_${Date.now()}`,
        name: managerDraft.name.trim(),
        phone: managerDraft.phone.trim(),
        email: managerDraft.email.trim(),
        address: managerDraft.address.trim()
      });
    }

    // Fallback 2: Si no hay encargados en la lista pero escribió "Encargado de la Organización" / "Encargado Principal"
    if (!effectiveManagers.length && clean.owner) {
      effectiveManagers.push({
        id: `mgr_${Date.now()}`,
        name: clean.owner,
        phone: clean.phone || '',
        email: clean.email || '',
        address: clean.address || ''
      });
    }

    if (!effectiveManagers.length) {
      localSwal({ icon: 'warning', title: 'Falta encargado', text: 'Escriba el nombre del encargado o contacto principal.' });
      return;
    }

    setCreatingCompany(true);
    try {
      const currentCompanies = Array.isArray(companies) ? companies : [];

      // 1. Coincidencia estricta por ID SOLO si existe companyDraftId explícito (edición)
      let existingIndex = -1;
      if (companyDraftId) {
        existingIndex = currentCompanies.findIndex(item => String(item.id || '').trim() === String(companyDraftId).trim());
      }
      // 2. Si no hay companyDraftId (creación), buscar si ya existe una empresa con ese MISMO NOMBRE exacto
      if (existingIndex < 0 && !companyDraftId) {
        const nameLower = clean.name.toLowerCase();
        existingIndex = currentCompanies.findIndex(item => String(item.name || '').trim().toLowerCase() === nameLower);
      }

      const baseCompany = existingIndex >= 0 ? currentCompanies[existingIndex] : null;
      // Generar SIEMPRE ID único nuevo si es empresa nueva para prevenir colisiones
      const targetCompanyId = baseCompany?.id || companyDraftId || `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const savedManagers = effectiveManagers.map((manager, index) => ({
        id: String(manager.id || `mgr_${Date.now()}_${index}`).trim(),
        name: String(manager.name || '').trim(),
        phone: String(manager.phone || '').trim(),
        email: String(manager.email || '').trim(),
        address: String(manager.address || '').trim()
      })).filter(manager => manager.name);

      const savedCompany = {
        ...(baseCompany || {}),
        id: targetCompanyId,
        name: clean.name,
        owner: clean.owner || savedManagers[0]?.name || '',
        email: clean.email,
        nit: clean.nit || 'CF',
        businessName: clean.businessName || clean.name,
        billTo: clean.businessName || clean.name,
        eventType: clean.eventType || 'Social',
        address: clean.address,
        phone: clean.phone,
        notes: clean.notes,
        managers: savedManagers,
        active: companyDraftActive
      };

      // Guardado atómico <1KB (Inmune a error 413)
      const persistedCompany = await saveCompanyApi(savedCompany);

      // Conservar el encargado que se estaba editando o el que ya estaba en la cotización
      const preferredManagerId = editingManagerId || quote.managerId;
      const matchedManager = savedManagers.find(m => String(m.id || '').trim() === String(preferredManagerId || '').trim())
        || savedManagers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
        || savedManagers[0]
        || null;

      const nextCompanies = existingIndex >= 0
        ? currentCompanies.map((item, idx) => idx === existingIndex ? persistedCompany : item)
        : [...currentCompanies, persistedCompany];

      setCompanies(nextCompanies);
      applyCompanyManager(persistedCompany, matchedManager?.id || matchedManager?.name || '');
      setCompanySearchQuery(persistedCompany.name);
      setCompanySearchSubmitted('');
      setShowCompanyResults(false);
      resetCreateCompanyModal();
      localSwal({
        icon: 'success',
        title: existingIndex >= 0 ? 'Empresa actualizada' : 'Empresa agregada',
        text: 'La empresa y su encargado quedaron asociados a esta cotización.',
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Error creando/actualizando empresa:', err);
      localSwal({ icon: 'error', title: 'Error', text: err.message || 'No se pudo guardar la empresa.' });
    } finally {
      setCreatingCompany(false);
    }
  };

  const totals = useMemo(() => {
    const curUser = authService.getCurrentUser();
    const canSelfAuthorize = curUser?.canAuthorizeDiscount === true || String(curUser?.role || curUser?.rol || '').trim().toLowerCase() === 'admin';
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
  const advanceRows = useMemo(() => (quote.advances || [])
    .map((item, index) => normalizeAdvance(item, index))
    .sort((a, b) => {
      const dateCompare = String(a.date || '').localeCompare(String(b.date || ''));
      if (dateCompare !== 0) return dateCompare;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    }), [quote.advances]);
  const advanceLogRows = useMemo(() => {
    const storedLogs = Array.isArray(quote.advanceLogs) ? quote.advanceLogs : [];
    if (storedLogs.length) {
      return storedLogs.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    }
    return advanceRows
      .slice()
      .sort((a, b) => {
        const createdCompare = String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        if (createdCompare !== 0) return createdCompare;
        return String(b.date || '').localeCompare(String(a.date || ''));
      })
      .map((advance) => ({
        id: `${advance.id}-fallback-log`,
        at: advance.createdAt || advance.date || '',
        actorName: advance.createdByName || 'Sistema',
        tone: 'added',
        label: 'Agregado',
        change: [
          `Abono registrado: ${advance.date || 'sin fecha'}`,
          formatAdvanceDetail(advance),
          moneyGT(advance.amount || 0, quote.currency)
        ].filter(Boolean).join(' | ')
      }));
  }, [quote.advanceLogs, advanceRows]);
  const hasUnsavedQuoteChanges = useMemo(() => quoteSnapshot(quote) !== savedQuoteSnapshotRef.current, [quote]);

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

  // Construye una versión "imprimible" del quote: filtra los items
  // "huérfanos" (cuyo serviceDate ya no está en las fechas visibles del
  // carrito) para que el PDF/contrato refleje exactamente lo que el
  // usuario ve en pantalla. También pasa `printValidDates` para que el
  // menú del POS se filtre igual.
  const buildPrintableQuote = useCallback((sourceQuote, totalsObj) => {
    // Incluir TODOS los ítems de la cotización en el documento impreso.
    // El filtro por fecha es solo para la navegación UI (pestañas por día),
    // no debe aplicarse al PDF — de lo contrario se omiten servicios.
    const cleanItems = Array.isArray(sourceQuote?.items) ? sourceQuote.items : [];
    return {
      ...sourceQuote,
      items: cleanItems,
      subtotal: totalsObj?.subtotal ?? sourceQuote.subtotal,
      discountAmount: totalsObj?.discountAmount ?? 0,
      isDiscountApproved: totalsObj?.isDiscountApproved ?? false,
      discountPendingNotice: totalsObj?.discountPendingNotice || '',
      proposedDiscountAmount: totalsObj?.proposedDiscountAmount || 0,
      tipType: sourceQuote.tipType || 'PERCENT',
      tipValue: sourceQuote.tipValue || 0,
      tipAmount: totalsObj?.tipAmount ?? sourceQuote.tipAmount ?? 0,
      netSubtotal: totalsObj?.netSubtotal ?? ((totalsObj?.subtotal || 0) - (totalsObj?.discountAmount || 0)),
      total: totalsObj?.total ?? sourceQuote.total,
      printValidDates: availableServiceDates
    };
  }, [availableServiceDates]);


  const handleSelectAllToggle = () => {
    const allSelected = quote.items.length > 0 && quote.items.every(i => selectedItemIds.has(i.rowId));
    setSelectedItemIds(allSelected ? new Set() : new Set(quote.items.map(i => i.rowId)));
  };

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

  const promptPrintFormatModal = () => {
    return new Promise((resolve) => {
      let chosen = null;
      localSwal({
        icon: null,
        title: '',
        html: `
          <div class="qformat-dialog-wrapper">
            <div class="qformat-header">
              <div class="qformat-header-icon-box">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M6 9V2h12v7"/>
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                  <rect x="6" y="14" width="12" height="8"/>
                </svg>
              </div>
              <h3 class="qformat-title">Selecciona el formato</h3>
              <p class="qformat-subtitle">Elige el tipo de documento PDF que deseas exportar o imprimir</p>
            </div>

            <div class="qformat-cards-grid">
              <div class="qformat-card is-standard" data-format="standard" role="button" tabindex="0">
                <div class="qformat-card-icon-box is-blue">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <line x1="16" y1="13" x2="8" y2="13"/>
                    <line x1="16" y1="17" x2="8" y2="17"/>
                    <line x1="10" y1="9" x2="8" y2="9"/>
                  </svg>
                </div>
                <div class="qformat-card-content">
                  <div class="qformat-card-top-row">
                    <span class="qformat-card-title">Cotización</span>
                    <span class="qformat-pill is-blue">Comercial</span>
                  </div>
                  <div class="qformat-card-desc">Cotización + Contrato</div>
                </div>
                <div class="qformat-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>

              <div class="qformat-card is-completa" data-format="completa" role="button" tabindex="0">
                <div class="qformat-card-icon-box is-emerald">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
                    <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
                    <path d="m9 14 2 2 4-4"/>
                  </svg>
                </div>
                <div class="qformat-card-content">
                  <div class="qformat-card-top-row">
                    <span class="qformat-card-title">Contrato</span>
                    <span class="qformat-pill is-emerald">Operativo</span>
                  </div>
                  <div class="qformat-card-desc">Cotización + Menú Montaje + Contrato</div>
                </div>
                <div class="qformat-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>

              <div class="qformat-card is-sin-precios" data-format="sin_precios" role="button" tabindex="0">
                <div class="qformat-card-icon-box is-purple">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    <circle cx="12" cy="16" r="1.5"/>
                  </svg>
                </div>
                <div class="qformat-card-content">
                  <div class="qformat-card-top-row">
                    <span class="qformat-card-title">Sin Precios / Informe</span>
                    <span class="qformat-pill is-purple">Cocina / Staff</span>
                  </div>
                  <div class="qformat-card-desc">Cotización (Q0) + Menú Montaje</div>
                </div>
                <div class="qformat-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        `,
        showCancelButton: true,
        showConfirmButton: false,
        cancelButtonText: 'Cancelar',
        width: '520px',
        customClass: {
          popup: 'qformat-swal-popup',
          cancelButton: 'qformat-cancel-btn'
        },
        didOpen: (popup) => {
          const cards = popup.querySelectorAll('.qformat-card');
          cards.forEach(card => {
            const selectCard = () => {
              chosen = card.getAttribute('data-format');
              Swal.close();
            };
            card.addEventListener('click', selectCard);
            card.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectCard();
              }
            });
          });
        }
      }).then(() => {
        resolve(chosen);
      });
    });
  };

  const promptQuoteSavedModal = (finalQuote) => {
    return new Promise((resolve) => {
      let chosen = null;
      localSwal({
        icon: null,
        title: '',
        html: `
          <div class="qsave-dialog-wrapper">
            <div class="qsave-header">
              <div class="qsave-badge-container">
                <div class="qsave-badge-icon">
                  <svg class="qsave-check-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <polyline class="qsave-check-path" points="20 6 9 17 4 12"/>
                  </svg>
                </div>
              </div>
              <div class="qsave-status-pill">
                <span class="qsave-status-dot"></span>
                Guardado exitoso
              </div>
              <h3 class="qsave-title">¡Cotización guardada!</h3>
              <div class="qsave-code-chip">
                <span class="qsave-code-label">Código</span>
                <span class="qsave-code-val">${finalQuote.code || 'COT'}</span>
              </div>
              <p class="qsave-subtitle">¿Qué deseas hacer ahora?</p>
            </div>

            <div class="qsave-cards-grid">
              <div class="qsave-card is-print" data-action="print" role="button" tabindex="0">
                <div class="qsave-card-icon-box is-blue">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 9V2h12v7"/>
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                    <rect x="6" y="14" width="12" height="8"/>
                  </svg>
                </div>
                <div class="qsave-card-content">
                  <div class="qsave-card-top-row">
                    <span class="qsave-card-title">Imprimir / PDF</span>
                    <span class="qsave-pill is-blue">Documento</span>
                  </div>
                  <div class="qsave-card-desc">Generar o imprimir cotización, contrato o formato sin precios</div>
                </div>
                <div class="qsave-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>

              <div class="qsave-card is-whatsapp" data-action="whatsapp" role="button" tabindex="0">
                <div class="qsave-card-icon-box is-emerald">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                  </svg>
                </div>
                <div class="qsave-card-content">
                  <div class="qsave-card-top-row">
                    <span class="qsave-card-title">WhatsApp</span>
                    <span class="qsave-pill is-emerald">Chat Directo</span>
                  </div>
                  <div class="qsave-card-desc">Enviar resumen de cotización pre-cargado al cliente</div>
                </div>
                <div class="qsave-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        `,
        showCancelButton: true,
        showConfirmButton: false,
        cancelButtonText: 'Cerrar',
        width: '520px',
        customClass: {
          popup: 'qsave-swal-popup',
          cancelButton: 'qsave-cancel-btn'
        },
        didOpen: (popup) => {
          const cards = popup.querySelectorAll('.qsave-card');
          cards.forEach(card => {
            const selectCard = () => {
              chosen = card.getAttribute('data-action');
              Swal.close();
            };
            card.addEventListener('click', selectCard);
            card.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectCard();
              }
            });
          });
        }
      }).then(() => {
        resolve(chosen);
      });
    });
  };

  const handleSaveQuote = async () => {
    if (!quote.companyId) {
      showOverlayAlert('warning', 'Falta la empresa', 'Para guardar la cotización es necesario seleccionar una empresa.<br><br><strong>Por favor, busca y selecciona una institución del listado.</strong>');
      setShowDocPanel(true);
      // Scroll automático al campo de Institución
      setTimeout(() => {
        if (institutionFieldRef.current) {
          institutionFieldRef.current.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center',
            inline: 'nearest'
          });
          // Resaltar el campo brevemente
          institutionFieldRef.current.style.transition = 'box-shadow 0.3s';
          institutionFieldRef.current.style.boxShadow = '0 0 0 3px rgba(239, 68, 68, 0.3)';
          setTimeout(() => {
            if (institutionFieldRef.current) {
              institutionFieldRef.current.style.boxShadow = '';
            }
          }, 2000);
        }
      }, 300);
      return;
    }
    if (!quote.templateIds?.length) {
      showOverlayAlert('warning', 'Falta empresa', 'Selecciona un contrato (Servihosp o Jardines) en la barra superior antes de guardar la cotización.');
      return;
    }
    const missing = [];
    if (!quote.contact) missing.push('Contacto (Encargado de la empresa)');
    // Encargado (managerId) solo es obligatorio si la empresa tiene managers
    // registrados. Si no los tiene, el usuario captura el nombre directamente
    // en el campo "Contacto" y basta con eso.
    const companyHasManagers = Array.isArray(selectedQuoteCompany?.managers) && selectedQuoteCompany.managers.length > 0;
    if (companyHasManagers && !quote.managerId) missing.push('Encargado de la empresa');
    if (!quote.email) missing.push('Email');
    if (!quote.phone) missing.push('Teléfono');
    if (!quote.nit) missing.push('NIT');
    if (!quote.billTo) missing.push('Facturar a');
    if (!quote.address) missing.push('Dirección');
    if (!quote.venue) missing.push('Salón / Venue');
    if (!quote.schedule) missing.push('Horario');
    if (!quote.folio) missing.push('No. Folio');
    if (!quote.people) missing.push('No. personas');
    if (!quote.eventDate) missing.push('Fecha del evento');
    if (!quote.paymentType && (!quote.paymentTypes || quote.paymentTypes.length === 0)) missing.push('Forma de pago');
    if (missing.length > 0) {
      setShowDocPanel(true);
      const list = missing.map(f => `• ${f}`).join('<br>');
      showOverlayAlert('warning', 'Campos obligatorios', `Completa los siguientes campos de <strong>Datos de empresa</strong>:<br><br>${list}`);
      return;
    }
    if (!quote.items.length) {
      showOverlayAlert('warning', 'Carrito vacío', 'Agrega al menos un servicio al carrito antes de guardar.');
      return;
    }

    try {
      setSaving(true);
      const existingVersions = Array.isArray(quote.versions) ? quote.versions : [];
      const newVersions = existingVersions.map(v => ({ ...v, versions: undefined }));
      let newVersionNum = Number(quote.version || 1);

      const currentQuoteSnapshot = quoteSnapshot(quote);
      const hasChanges = currentQuoteSnapshot !== savedQuoteSnapshotRef.current;

      if (lastSavedQuoteRef.current && hasChanges) {
        const prevSnapshot = {
          ...lastSavedQuoteRef.current,
          versions: undefined,
          savedAt: lastSavedQuoteRef.current.quotedAt || new Date().toISOString(),
        };
        if (!newVersions.some(v => Number(v.version) === Number(prevSnapshot.version))) {
          newVersions.push(prevSnapshot);
        }
        newVersionNum = Math.max(0, ...newVersions.map(v => Number(v.version || 0)), newVersionNum) + 1;
      }

      const isUsd = String(quote.currency || '').toUpperCase() === 'USD';
      const effectiveRate = isUsd ? (Number(quote.exchangeRate || exchangeRateValue) || 7.75) : 1;
      const effectiveRateDate = isUsd ? (quote.exchangeRateDate || exchangeRateDate || null) : null;
      const totalGtq = isUsd ? Math.round(Number(totals.total || 0) * effectiveRate * 100) / 100 : Number(totals.total || 0);
      const subtotalGtq = isUsd ? Math.round(Number(totals.subtotal || 0) * effectiveRate * 100) / 100 : Number(totals.subtotal || 0);
      const discountAmountGtq = isUsd ? Math.round(Number(totals.discountAmount || 0) * effectiveRate * 100) / 100 : Number(totals.discountAmount || 0);
      const tipAmountGtq = isUsd ? Math.round(Number(totals.tipAmount || 0) * effectiveRate * 100) / 100 : Number(totals.tipAmount || 0);
      const companyTotalGtq = isUsd ? Math.round(Number(totals.companyTotal || 0) * effectiveRate * 100) / 100 : Number(totals.companyTotal || 0);

      const currentSnapshot = {
        ...quote,
        versions: undefined,
        version: newVersionNum,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        isDiscountApproved: totals.isDiscountApproved,
        discountPendingNotice: totals.discountPendingNotice,
        proposedDiscountAmount: totals.proposedDiscountAmount,
        tipType: quote.tipType,
        tipValue: quote.tipValue,
        tipAmount: totals.tipAmount,
        tipAmountGtq,
        companyTotal: totals.companyTotal,
        companyTotalGtq,
        total: totals.total,
        totalGtq,
        subtotalGtq,
        discountAmountGtq,
        exchangeRate: isUsd ? effectiveRate : undefined,
        exchangeRateDate: isUsd ? (effectiveRateDate || undefined) : undefined,
        savedAt: new Date().toISOString(),
      };
      if (!newVersions.some(v => Number(v.version) === newVersionNum)) {
        newVersions.push(currentSnapshot);
      }
      newVersions.sort((a, b) => Number(a.version || 0) - Number(b.version || 0));

      const finalQuote = {
        ...quote,
        versions: newVersions,
        version: newVersionNum,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        isDiscountApproved: totals.isDiscountApproved,
        discountPendingNotice: totals.discountPendingNotice,
        proposedDiscountAmount: totals.proposedDiscountAmount,
        tipType: quote.tipType,
        tipValue: quote.tipValue,
        tipAmount: totals.tipAmount,
        tipAmountGtq,
        companyTotal: totals.companyTotal,
        companyTotalGtq,
        total: totals.total,
        totalGtq,
        subtotalGtq,
        discountAmountGtq,
        exchangeRate: isUsd ? effectiveRate : undefined,
        exchangeRateDate: isUsd ? (effectiveRateDate || undefined) : undefined,
        quotedAt: new Date().toISOString(),
        templateIds: (() => {
          const ids = Array.isArray(quote.templateIds) && quote.templateIds.length > 0
            ? quote.templateIds
            : (quote.templateId ? [quote.templateId] : []);
          const mapped = ids.map(id => {
            if (id === "contrato_corp" || id === "contrato_social") return "ctpl_jardines";
            if (id === "contrato_hosp") return "ctpl_servihosp";
            return id;
          });
          return Array.from(new Set(mapped));
        })(),
      };

      saveDraft(event, quote);

      if (typeof onSave === 'function') {
        await onSave(finalQuote, { keepOpen: true });
      }
      setQuote(finalQuote);
      savedQuoteSnapshotRef.current = quoteSnapshot(finalQuote);
      lastSavedQuoteRef.current = { ...finalQuote, versions: undefined };
      clearDraft(event);

      setSaving(false);

      const action = await promptQuoteSavedModal(finalQuote);

      if (action === 'print') {
        const user = authService.getCurrentUser();
        const pf = await promptPrintFormatModal();
        if (pf) {
          const printWin = window.open("/loading.html", "_blank", "width=1000,height=800,scrollbars=yes");
          const printUrl = await generateQuotePrintDocument(buildPrintableQuote(finalQuote, totals), user, pf, event);
          if (printUrl && printWin) {
            printWin.location.href = printUrl;
          } else {
            if (printWin) printWin.close();
            localSwal({ icon: 'error', title: 'Error', text: 'No se pudo generar el documento.' });
          }
        }
      } else if (action === 'whatsapp') {
        const user = authService.getCurrentUser();
        const showGuidedAlert = async () => {
          const waResult = await localSwal({
            icon: null,
            title: '',
            html: `
              <div class="qwa-dialog-wrapper">
                <div class="qwa-header">
                  <div class="qwa-header-icon-box">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                    </svg>
                  </div>
                  <h3 class="qwa-title">Enviar por WhatsApp</h3>
                  <p class="qwa-subtitle">WhatsApp no permite adjuntar archivos directamente desde enlaces web. Sigue estos 3 pasos:</p>
                </div>

                <div class="qwa-steps-list">
                  <div class="qwa-step-card is-step1">
                    <div class="qwa-step-number">1</div>
                    <div class="qwa-step-text">Presiona <strong>"1. Generar PDF"</strong> para abrir y guardar la cotización en tu equipo.</div>
                  </div>
                  <div class="qwa-step-card is-step2">
                    <div class="qwa-step-number">2</div>
                    <div class="qwa-step-text">Presiona <strong>"2. Abrir WhatsApp"</strong> para iniciar el chat con el mensaje pre-cargado.</div>
                  </div>
                  <div class="qwa-step-card is-step3">
                    <div class="qwa-step-number">3</div>
                    <div class="qwa-step-text"><strong>Arrastra o adjunta</strong> el archivo PDF guardado en el chat.</div>
                  </div>
                </div>
              </div>
            `,
            showConfirmButton: true,
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: '1. Generar PDF',
            denyButtonText: '2. Abrir WhatsApp',
            cancelButtonText: 'Listo',
            customClass: {
              popup: 'qwa-swal-popup',
              confirmButton: 'qwa-btn-pdf',
              denyButton: 'qwa-btn-wa',
              cancelButton: 'qwa-btn-dismiss'
            },
            allowOutsideClick: false,
          });

          if (waResult.isConfirmed) {
            const printWin = window.open("/loading.html", "_blank", "width=1000,height=800,scrollbars=yes");
            const printUrl = await generateQuotePrintDocument(buildPrintableQuote(finalQuote, totals), user, "standard", event);
            if (printUrl && printWin) {
              printWin.location.href = printUrl;
            } else {
              if (printWin) printWin.close();
              localSwal({ icon: 'error', title: 'Error', text: 'No se pudo generar el documento.' });
            }
            // Mostrar la guía nuevamente para continuar con el paso 2
            await showGuidedAlert();
          } else if (waResult.isDenied) {
            const cleanPhone = (finalQuote.phone || '').replace(/\D/g, '');
            const formattedPhone = cleanPhone.length === 8 ? `502${cleanPhone}` : cleanPhone;
            const message = `*Jardines del Lago - Cotización ${finalQuote.code}*\n\n` +
              `¡Hola! Te compartimos los detalles de la cotización realizada:\n\n` +
              `• *Cliente:* ${finalQuote.contact || ''}\n` +
              (finalQuote.companyName ? `• *Institución:* ${finalQuote.companyName}\n` : '') +
              `• *Evento:* ${finalQuote.eventType || ''}\n` +
              `• *Fecha del evento:* ${finalQuote.eventDate || ''}\n` +
              `• *Total:* ${moneyGT(finalQuote.total || 0, quote.currency)}\n\n` +
              `Te he enviado el documento adjunto. Quedamos a las órdenes para cualquier duda o comentario.`;
            const whatsappUrl = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(message)}`;
            window.open(whatsappUrl, '_blank');
            // Mostrar la guía nuevamente
            await showGuidedAlert();
          }
        };

        await showGuidedAlert();
      }

      onClose();

    } catch (err) {
      console.error('Error al guardar cotización:', err);
      setSaving(false);
      saveDraft(event, quote);

      const errorMsg = err?.responseBody?.detail || err?.responseBody?.message || err?.message || 'Error de conexión con el servidor.';

      const errorResult = await localSwal({
        icon: 'error',
        title: 'Error al guardar cotización',
        html: `
          <div style="text-align: left; font-size: 13px; line-height: 1.5; color: #334155;">
            <p style="margin-bottom: 6px;"><strong>Detalle del error:</strong></p>
            <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px; color: #991b1b; font-family: monospace; font-size: 12px; word-break: break-word; margin-bottom: 12px;">
              ${escapeHtml(errorMsg)}
            </div>
            <p style="color: #047857; font-weight: 700; margin-bottom: 4px;">Tus datos están protegidos:</p>
            <p style="margin: 0 0 10px; color: #475569; font-size: 12px;">
              El cotizador permanece abierto y se guardó un borrador automático en este navegador. Si deseas llevar un respaldo adicional, puedes descargar el archivo <strong>.json</strong> y luego recargarlo desde el botón <strong>Respaldo JSON</strong>.
            </p>
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              <button type="button" id="qav-btn-download-json" style="flex: 1 1 160px; padding: 8px 12px; border-radius: 8px; border: 1px solid #059669; background: #ecfdf5; color: #065f46; font-size: 12px; font-weight: 700; cursor: pointer;">
                Descargar respaldo (.json)
              </button>
              <button type="button" id="qav-btn-copy-json" style="flex: 1 1 140px; padding: 8px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; font-size: 12px; font-weight: 700; cursor: pointer;">
                Copiar JSON
              </button>
            </div>
          </div>
        `,
        showDenyButton: false,
        showCancelButton: true,
        confirmButtonText: 'Reintentar guardar',
        cancelButtonText: 'Continuar editando',
        confirmButtonColor: '#2563eb',
        cancelButtonColor: '#64748b',
        allowOutsideClick: false,
        didOpen: (popup) => {
          const dlBtn = popup?.querySelector('#qav-btn-download-json');
          const cpBtn = popup?.querySelector('#qav-btn-copy-json');
          if (dlBtn) {
            dlBtn.addEventListener('click', () => {
              const ok = downloadQuoteJsonBackup(quote);
              if (ok) {
                dlBtn.textContent = 'Archivo .json descargado';
                dlBtn.style.background = '#059669';
                dlBtn.style.color = '#ffffff';
                toast.success('Respaldo .json descargado. Puedes importarlo desde el botón "JSON".');
              } else {
                toast.error('No se pudo generar el archivo .json.');
              }
            });
          }
          if (cpBtn) {
            cpBtn.addEventListener('click', async () => {
              try {
                await copyQuoteJsonBackup(quote);
                cpBtn.textContent = 'JSON copiado';
                cpBtn.style.borderColor = '#2563eb';
                cpBtn.style.color = '#1d4ed8';
                toast.success('JSON copiado al portapapeles.');
              } catch (_) {
                toast.error('No se pudo copiar automáticamente.');
              }
            });
          }
        }
      });

      if (errorResult.isConfirmed) {
        handleSaveQuote();
      }
    }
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
            <button type="button" class="qtemplate-close-btn" aria-label="Cerrar modal" onclick="Swal.close()">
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
                <button type="button" class="qtemplate-btn-confirm is-amber" onclick="Swal.close()">
                  <span>Entendido</span>
                </button>
              </div>
            </div>
          </div>
        `,
        showConfirmButton: false,
        customClass: { popup: 'qtemplate-applied-popup' }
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
            <button type="button" class="qtemplate-close-btn" aria-label="Cerrar modal" onclick="Swal.close()">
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
                <button type="button" class="qtemplate-btn-confirm is-amber" onclick="Swal.close()">
                  <span>Entendido</span>
                </button>
              </div>
            </div>
          </div>
        `,
        showConfirmButton: false,
        customClass: { popup: 'qtemplate-applied-popup' }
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
          <button type="button" class="qtemplate-close-btn" aria-label="Cerrar modal" onclick="Swal.close()">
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
              <button type="button" class="qtemplate-btn-confirm" onclick="Swal.close()">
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
      customClass: { popup: 'qtemplate-applied-popup' }
    });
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

  const getCurrentActor = () => {
    const user = authService.getCurrentUser?.() || {};
    return {
      id: String(user.id || user.userId || '').trim(),
      name: String(user.fullName || user.name || user.username || 'Sistema').trim()
    };
  };

  const buildAdvanceLog = (tone, label, change, actor = getCurrentActor()) => ({
    id: `advlog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    actorName: actor.name || 'Sistema',
    actorId: actor.id || '',
    tone,
    label,
    change
  });

  const resetAdvanceForm = () => {
    const u = authService.getCurrentUser() || {};
    setAdvanceEditingId('');
    setAdvanceEvidenceFile(null);
    setAdvanceEvidenceInputKey(key => key + 1);
    setNewAdvance({
      amount: '',
      date: quote.docDate || todayISO(),
      paymentType: 'Transferencia Bancaria',
      voucherNumber: '',
      description: '',
      evidenceName: '',
      evidenceDataUrl: '',
      userId: u.id || '',
      userName: u.fullName || u.name || 'Usuario'
    });
  };

  const handleOpenAdvances = async (eventArg) => {
    eventArg?.preventDefault?.();
    eventArg?.stopPropagation?.();
    resetAdvanceForm();
    setShowAdvancesModal(true);
    window.setTimeout(() => document.getElementById('quoteAdvanceAmount')?.focus(), 40);

    const currentEvId = String(event?.id || eventData?.id || eventProp?.id || '');
    if (currentEvId) {
      try {
        const advRes = await getEventAdvancesApi(currentEvId);
        if (advRes && Array.isArray(advRes.advances)) {
          setQuote(prev => ({
            ...prev,
            advances: advRes.advances,
            advanceLogs: Array.isArray(advRes.advanceLogs) && advRes.advanceLogs.length > 0 ? advRes.advanceLogs : prev.advanceLogs
          }));
        }
      } catch (err) {
        console.warn('Error fetching fresh event advances:', err);
      }
    }
  };

  const handleStartEditAdvance = (advanceId) => {
    const item = advanceRows.find(advance => String(advance.id) === String(advanceId));
    if (!item) return;
    setShowAdvanceForm(true);
    setAdvanceEditingId(item.id);
    setAdvanceEvidenceFile(null);
    setAdvanceEvidenceInputKey(key => key + 1);
    setNewAdvance({
      amount: item.amount ? String(Number(item.amount).toFixed(2)) : '',
      date: item.date || quote.docDate || todayISO(),
      paymentType: item.paymentType || 'Transferencia Bancaria',
      voucherNumber: item.voucherNumber || '',
      description: item.description || '',
      evidenceName: item.evidenceName || '',
      evidenceDataUrl: item.evidenceDataUrl || '',
      userId: item.createdByUserId || item.userId || '',
      userName: item.createdByName || item.userName || ''
    });
    const formEl = document.getElementById('qavFormContainer');
    if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSaveAdvanceEntry = async () => {
    const amountRaw = String(newAdvance.amount || '').trim();
    const amount = Math.max(0, Number(amountRaw || 0));
    const paymentType = String(newAdvance.paymentType || 'Transferencia Bancaria').trim();
    const date = String(newAdvance.date || '').trim();
    const voucherNumber = String(newAdvance.voucherNumber || '').trim();
    const description = String(newAdvance.description || '').trim();
    const u = authService.getCurrentUser() || {};
    const actorId = String(newAdvance.userId || u.id || 'system').trim();
    const actorName = String(newAdvance.userName || u.fullName || u.name || 'Usuario').trim();

    if (!amountRaw || Number.isNaN(Number(amountRaw)) || amount <= 0) {
      toast.error('Anticipo: el monto es obligatorio y debe ser mayor a 0.', { position: 'top-center' });
      document.getElementById('quoteAdvanceAmount')?.focus();
      return;
    }
    if (!paymentType) {
      toast.error('Anticipo: la forma de pago es obligatoria.', { position: 'top-center' });
      return;
    }
    if (!date) {
      toast.error('Anticipo: la fecha es obligatoria.', { position: 'top-center' });
      return;
    }
    if (!description) {
      toast.error('Anticipo: la descripción o concepto es obligatorio.', { position: 'top-center' });
      return;
    }
    if (paymentType !== 'Efectivo' && paymentType !== 'Efectivo en Caja' && !voucherNumber) {
      toast.error('Anticipo: el No. de boleta o referencia es obligatorio para este tipo de pago.', { position: 'top-center' });
      return;
    }

    let evidenceDataUrl = '';
    let evidenceName = '';
    let evidenceType = '';
    if (advanceEvidenceFile) {
      const maxBytes = 10 * 1024 * 1024;
      if (Number(advanceEvidenceFile.size || 0) > maxBytes) {
        localSwal('Error', 'Evidencia: el archivo supera 10 MB.', 'error');
        return;
      }
      const processed = await compressEvidenceFile(advanceEvidenceFile);
      evidenceDataUrl = processed.dataUrl;
      if (!evidenceDataUrl) {
        localSwal('Error', 'No se pudo leer el archivo de evidencia.', 'error');
        return;
      }
      evidenceName = String(processed.name || 'evidencia').trim();
      evidenceType = String(processed.type || '').trim();
    }

    const targetEventId = String(event?.id || eventData?.id || eventProp?.id || '');

    try {
      let savedAdvance = null;
      if (advanceEditingId) {
        if (targetEventId) {
          await updateEventAdvanceApi(targetEventId, advanceEditingId, {
            amount,
            date,
            paymentType,
            voucherNumber,
            description,
            evidenceDataUrl,
            evidenceName,
            evidenceType,
            actorId,
            actorName
          });
        }
      } else {
        if (targetEventId) {
          const res = await addEventAdvanceApi(targetEventId, {
            amount,
            date,
            paymentType,
            voucherNumber,
            description,
            evidenceDataUrl,
            evidenceName,
            evidenceType,
            createdByUserId: actorId,
            createdByName: actorName,
            createdAt: new Date().toISOString()
          });
          savedAdvance = res?.advance || null;
        }
      }

      const currentAdvances = Array.isArray(quote.advances) ? [...quote.advances] : [];
      let updatedAdvances;
      let updatedLogs = Array.isArray(quote.advanceLogs) ? [...quote.advanceLogs] : [];

      if (advanceEditingId) {
        updatedAdvances = currentAdvances.map(item => {
          if (String(item?.id || '') !== String(advanceEditingId)) return item;
          return {
            ...item,
            amount,
            paymentType,
            date,
            voucherNumber,
            description,
            evidenceDataUrl: evidenceDataUrl || item.evidenceDataUrl || '',
            evidenceName: evidenceName || item.evidenceName || '',
            evidenceType: evidenceType || item.evidenceType || '',
            editedByUserId: actorId,
            editedByName: actorName,
            editedAt: new Date().toISOString()
          };
        });
        updatedLogs.unshift({
          id: `log_${Date.now()}`,
          at: new Date().toISOString(),
          tone: 'edited',
          label: 'Editado',
          actorId,
          actorName,
          change: `Actualizado abono de Q ${amount.toFixed(2)} (${paymentType}${voucherNumber ? ` #${voucherNumber}` : ''}) - Por: ${actorName} - ${description}`
        });
      } else {
        const newId = savedAdvance?.id || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const advanceEntry = {
          id: newId,
          amount,
          paymentType,
          date,
          voucherNumber,
          description,
          evidenceDataUrl: evidenceDataUrl || (savedAdvance?.evidenceDataUrl || ''),
          evidenceName,
          evidenceType,
          createdAt: new Date().toISOString(),
          createdByUserId: actorId,
          createdByName: actorName
        };
        updatedAdvances = [advanceEntry, ...currentAdvances];
        updatedLogs.unshift({
          id: `log_${Date.now()}`,
          at: new Date().toISOString(),
          tone: 'added',
          label: 'Agregado',
          actorId,
          actorName,
          change: `Registrado abono de Q ${amount.toFixed(2)} (${paymentType}${voucherNumber ? ` #${voucherNumber}` : ''}) - Aplicado por: ${actorName} - ${description}`
        });
      }

      const updatedQuote = {
        ...quote,
        advances: updatedAdvances,
        advanceLogs: updatedLogs
      };

      setQuote(updatedQuote);

      if (typeof onSave === 'function') {
        try {
          await onSave(updatedQuote, { keepOpen: true });
        } catch (_) {}
      }

      const wasEditing = Boolean(advanceEditingId);
      resetAdvanceForm();
      toast.success(wasEditing ? '✓ Anticipo actualizado correctamente.' : '✓ Anticipo registrado exitosamente.', {
        position: 'top-center',
        duration: 3500
      });
    } catch (err) {
      console.error('Error al guardar anticipo:', err);
      toast.error('No se pudo registrar el anticipo: ' + (err?.message || 'Error de conexión'), { position: 'top-center' });
    }
  };

  const handleDeleteAdvanceEntry = async (advanceId) => {
    const item = advanceRows.find(advance => String(advance.id) === String(advanceId));
    if (!item) return;
    const result = await localSwal({
      icon: 'warning',
      title: '¿Eliminar este anticipo?',
      text: `Se eliminará el abono de Q ${Number(item.amount || 0).toFixed(2)} (${item.paymentType || ''}) y se recalculará el saldo del evento.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b'
    });
    if (!result.isConfirmed) return;

    const u = authService.getCurrentUser() || {};
    const actorId = u.id || 'system';
    const actorName = u.fullName || u.name || 'Usuario';
    const targetEventId = String(event?.id || eventData?.id || eventProp?.id || '');

    try {
      if (targetEventId) {
        await deleteEventAdvanceApi(targetEventId, advanceId, {
          actorId,
          actorName,
          reason: 'Eliminado por usuario desde Gestión de Anticipos'
        });
      }

      const updatedAdvances = (quote.advances || []).filter(a => String(a.id || '') !== String(advanceId));
      const updatedLogs = [
        {
          id: `log_${Date.now()}`,
          at: new Date().toISOString(),
          tone: 'deleted',
          label: 'Eliminado',
          actorId,
          actorName,
          change: `Eliminado abono de Q ${Number(item.amount || 0).toFixed(2)} (${item.paymentType || ''}) - Por: ${actorName}`
        },
        ...(quote.advanceLogs || [])
      ];

      const updatedQuote = {
        ...quote,
        advances: updatedAdvances,
        advanceLogs: updatedLogs
      };

      setQuote(updatedQuote);

      if (typeof onSave === 'function') {
        try {
          await onSave(updatedQuote, { keepOpen: true });
        } catch (_) {}
      }

      if (String(advanceEditingId) === String(advanceId)) resetAdvanceForm();
      toast.success('✓ Anticipo eliminado exitosamente.', {
        position: 'top-center',
        duration: 3500
      });
    } catch (err) {
      console.error('Error al eliminar anticipo:', err);
      toast.error('No se pudo eliminar el anticipo: ' + (err?.message || 'Error de conexión'), { position: 'top-center' });
    }
  };

  const handleExportStatementPdf = async () => {
    try {
      const printWin = window.open('', '_blank');
      const finalQuote = buildPrintableQuote(quote, totals);
      const currentUser = authService.getCurrentUser() || {};
      const printUrl = await generateQuotePrintDocument(finalQuote, currentUser, 'completa', event);
      if (printUrl && printWin) {
        printWin.location.href = printUrl;
      } else if (printWin) {
        printWin.close();
      }
    } catch (err) {
      console.error('Error al exportar documento:', err);
      localSwal('Error', 'No se pudo generar el documento PDF: ' + (err?.message || 'Error de conexión'), 'error');
    }
  };

  const handleReimprimir = async () => {
    if (!quote.items?.length) {
      localSwal({ icon: 'warning', title: 'Cotización vacía', text: 'Agrega servicios antes de imprimir.' });
      return;
    }

    if (hasUnsavedQuoteChanges) {
      const { isConfirmed } = await localSwal({
        icon: 'warning',
        title: 'Guardar cotización primero',
        text: 'La cotización contiene cambios que no han sido guardados en la base de datos. Para poder generar el PDF, imprimir o compartir, es necesario guardarla previamente.\n\n¿Deseas guardarla ahora en la base de datos?',
        showConfirmButton: true,
        showCancelButton: true,
        confirmButtonText: '💾 Guardar e imprimir',
        cancelButtonText: '❌ Cancelar',
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#6e7881'
      });

      if (isConfirmed) {
        const snapshotBefore = savedQuoteSnapshotRef.current;
        await handleSaveQuote();
        if (savedQuoteSnapshotRef.current === snapshotBefore) return;
        return;
      }
      return;
    }

    const user = authService.getCurrentUser();
    const printOption = await promptPrintFormatModal();
    if (!printOption) return;

    // Abrir la ventana síncronamente antes de la generación asíncrona para que iOS lo acepte
    const printWin = window.open("/loading.html", "_blank", "width=1000,height=800,scrollbars=yes");

    const printUrl = await generateQuotePrintDocument(
      buildPrintableQuote(quote, totals),
      user,
      printOption,
      event
    );

    if (printUrl && printWin) {
      printWin.location.href = printUrl;
    } else {
      if (printWin) printWin.close();
      localSwal({ icon: 'error', title: 'Error', text: 'No se pudo generar el documento.' });
    }
  };

  // ─── Estilos de campos reutilizables ───
  const fieldLabel = { display: 'block', fontSize: 10, fontWeight: 700, color: '#475569', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '.3px' };
  const fieldInput = { width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '6px 9px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#0f172a', outline: 'none' };
  const fieldSelect = { width: '100%', padding: '6px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px' };
  const card = { background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '14px 16px' };

  const renderPaymentTypePill = (paymentType) => {
    const pt = String(paymentType || '').toLowerCase();
    if (pt.includes('transferencia')) {
      return (
        <span className="qav-payment-pill is-transfer">
          <CreditCard size={11} />
          <span>{paymentType || 'Transferencia'}</span>
        </span>
      );
    }
    if (pt.includes('efectivo')) {
      return (
        <span className="qav-payment-pill is-cash">
          <Coins size={11} />
          <span>{paymentType || 'Efectivo en Caja'}</span>
        </span>
      );
    }
    if (pt.includes('depósito') || pt.includes('deposito')) {
      return (
        <span className="qav-payment-pill is-deposit">
          <Building2 size={11} />
          <span>{paymentType || 'Depósito'}</span>
        </span>
      );
    }
    if (pt.includes('tarjeta')) {
      return (
        <span className="qav-payment-pill is-card">
          <CreditCard size={11} />
          <span>{paymentType || 'Tarjeta'}</span>
        </span>
      );
    }
    return (
      <span className="qav-payment-pill is-check">
        <FileText size={11} />
        <span>{paymentType || 'Cheque / Otro'}</span>
      </span>
    );
  };

  const renderPreviewVoucherModal = () => {
    if (!previewVoucher) return null;
    return createPortal(
      <div
        onClick={() => setPreviewVoucher(null)}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(6px)',
          zIndex: 10000002,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            maxWidth: '680px',
            width: '100%',
            overflow: 'hidden',
            boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div
            style={{
              background: '#0f172a',
              color: '#ffffff',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800 }}>
                Comprobante / Boleta de Pago
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                No. {previewVoucher.voucherNumber || 'S/N'} • {moneyGT(previewVoucher.amount || 0, quote.currency)} ({previewVoucher.paymentType})
              </div>
            </div>
            <button
              type="button"
              className="qav-lightbox-close-btn"
              onClick={() => setPreviewVoucher(null)}
              title="Cerrar comprobante (Esc)"
            >
              <X size={15} strokeWidth={2.5} />
              <span>Cerrar</span>
            </button>
          </div>

          <div
            style={{
              padding: '16px',
              maxHeight: '75vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              background: '#f8fafc'
            }}
          >
            {previewVoucher.evidenceDataUrl ? (
              previewVoucher.evidenceType?.includes('pdf') || String(previewVoucher.evidenceDataUrl).includes('application/pdf') || String(previewVoucher.evidenceName || '').endsWith('.pdf') ? (
                <iframe
                  src={withAuthTokenUrl(previewVoucher.evidenceDataUrl)}
                  style={{ width: '100%', height: '480px', border: 'none', borderRadius: '8px' }}
                  title="PDF Comprobante"
                />
              ) : (
                <img
                  src={withAuthTokenUrl(previewVoucher.evidenceDataUrl)}
                  alt="Boleta de pago"
                  style={{ maxWidth: '100%', maxHeight: '550px', borderRadius: '8px', objectFit: 'contain', border: '1px solid #cbd5e1' }}
                />
              )
            ) : (
              <div style={{ padding: '30px', color: '#94a3b8' }}>No hay imagen adjunta para este abono.</div>
            )}
          </div>

          <div
            style={{
              padding: '12px 18px',
              background: '#ffffff',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11px',
              color: '#64748b'
            }}
          >
            <span>Concepto: {previewVoucher.description || 'Sin notas'}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {previewVoucher.evidenceDataUrl && (
                <a
                  href={withAuthTokenUrl(previewVoucher.evidenceDataUrl)}
                  download={previewVoucher.evidenceName || `comprobante_${previewVoucher.id || 'pago'}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    background: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '6px 14px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <FileDown size={13} />
                  Descargar
                </a>
              )}
              <button
                type="button"
                className="qav-lightbox-close-btn is-bottom"
                onClick={() => setPreviewVoucher(null)}
                title="Cerrar comprobante (Esc)"
              >
                <X size={15} strokeWidth={2.5} />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderExecutiveAdvancesContent = ({ isInline = false } = {}) => {
    const totalAbonado = abonosTotal;
    const evDateStr = String(quote.eventDate || quote.docDate || event?.date || event?.slotStartDate || '').slice(0, 10);
    let dueNotice = 'Vence 7 días antes del evento';
    if (evDateStr && !isNaN(new Date(evDateStr).getTime())) {
      const evDate = new Date(`${evDateStr}T12:00:00`);
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      const diffDays = Math.round((evDate - today) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        dueNotice = `Evento pasado hace ${Math.abs(diffDays)} día${Math.abs(diffDays) === 1 ? '' : 's'}`;
      } else if (diffDays === 0) {
        dueNotice = 'Vence hoy (fecha del evento)';
      } else if (diffDays <= 7) {
        dueNotice = `Vence en ${diffDays} día${diffDays === 1 ? '' : 's'}`;
      } else {
        dueNotice = 'Vence 7 días antes del evento';
      }
    }

    const eventDisplayName = event?.name || eventData?.name || quote.companyName || 'Evento';
    const eventCodeOrId = event?.id || quote.code || 'EV';

    return (
      <div className={isInline ? "qav-inline-card" : "qav-modal-card"}>
        {/* Header */}
        <div className="qav-modal-header">
          <div className="qav-header-left">
            <div className="qav-header-icon-box">
              <Wallet size={22} strokeWidth={2.2} />
            </div>
            <div>
              <div className="qav-header-title-row">
                <h3 className="qav-header-title">Gestión de Anticipos</h3>
                <span className="qav-header-event-pill" title={`${eventDisplayName} #${eventCodeOrId}`}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0284c7', display: 'inline-block' }} />
                  <span>Evento: {eventDisplayName} #{eventCodeOrId}</span>
                </span>
              </div>
              <div className="qav-header-subtitle">
                Registra pagos anticipados para amortizar el saldo consolidado del evento en Jardines del Lago.
              </div>
            </div>
          </div>
          {!isInline && (
            <button
              type="button"
              className="qav-close-btn"
              title="Cerrar (Esc)"
              onClick={() => {
                resetAdvanceForm();
                setShowAdvancesModal(false);
              }}
            >
              <X size={18} strokeWidth={2.5} />
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="qav-modal-body">
          {/* KPI Cards Grid */}
          <div className="qav-kpi-grid">
            {/* KPI 1: TOTAL ANTICIPOS */}
            <div className="qav-kpi-card">
              <div>
                <div className="qav-kpi-label">TOTAL ANTICIPOS</div>
                <div className="qav-kpi-value">{moneyGT(totalAbonado, quote.currency)}</div>
                <div className="qav-kpi-sub">✓ {advanceRows.length} aporte{advanceRows.length === 1 ? '' : 's'} registrado{advanceRows.length === 1 ? '' : 's'}</div>
              </div>
              <div className="qav-kpi-icon-wrap is-neutral">
                <FileText size={18} />
              </div>
            </div>

            {/* KPI 2: SALDO PENDIENTE */}
            <div className={`qav-kpi-card ${saldoPendiente > 0 ? 'is-pending' : ''}`}>
              <div>
                <div className="qav-kpi-label-row">
                  <span className="qav-kpi-label">SALDO PENDIENTE</span>
                  {saldoPendiente > 0 && <span className="qav-kpi-badge is-pending">Por Pagar</span>}
                </div>
                <div className={`qav-kpi-value ${saldoPendiente > 0 ? 'is-pending' : ''}`}>
                  {moneyGT(saldoPendiente, quote.currency)}
                </div>
                <div className="qav-kpi-sub">{saldoPendiente > 0 ? dueNotice : 'Totalmente saldado ✓'}</div>
              </div>
              <div className={`qav-kpi-icon-wrap ${saldoPendiente > 0 ? 'is-pending' : 'is-neutral'}`}>
                <AlertCircle size={18} />
              </div>
            </div>

            {/* KPI 3: SALDO A FAVOR */}
            <div className="qav-kpi-card">
              <div>
                <div className="qav-kpi-label">SALDO A FAVOR</div>
                <div className={`qav-kpi-value ${saldoAFavor > 0 ? 'is-credit' : ''}`}>
                  {moneyGT(saldoAFavor, quote.currency)}
                </div>
                <div className="qav-kpi-sub">
                  {saldoAFavor > 0 ? 'Sobrepago disponible para acreditar' : 'No hay sobrepagos acreditados'}
                </div>
              </div>
              <div className="qav-kpi-icon-wrap is-credit">
                <CheckCircle size={18} />
              </div>
            </div>
          </div>

          {/* Formulario: NUEVO REGISTRO / EDITAR ANTICIPO */}
          <div className="qav-card" id="qavFormContainer">
            <div
              className="qav-card-header"
              style={{ cursor: 'pointer', userSelect: 'none' }}
              onClick={() => setShowAdvanceForm(prev => !prev)}
            >
              <div className="qav-card-title">
                {advanceEditingId ? (
                  <>
                    <Pencil size={13} color="#059669" />
                    <span>EDITANDO ANTICIPO REGISTRADO</span>
                  </>
                ) : (
                  <>
                    <Plus size={13} color="#0284c7" />
                    <span>NUEVO REGISTRO DE ANTICIPO</span>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="qav-card-hint" style={{ display: showAdvanceForm ? 'inline' : 'none' }}>
                  Campos obligatorios marcados con *
                </span>
                <button
                  type="button"
                  className="qav-btn-clean"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAdvanceForm(prev => !prev);
                  }}
                  style={{ height: '26px', minHeight: '26px', padding: '0 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  title={showAdvanceForm ? "Minimizar formulario para ver más anticipos" : "Mostrar formulario de registro"}
                >
                  {showAdvanceForm ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  <span>{showAdvanceForm ? 'Minimizar' : '+ Formulario'}</span>
                </button>
              </div>
            </div>

            {showAdvanceForm && (
              <>
            {/* Fila 1: Monto, Forma de Pago, Fecha, No. Boleta */}
            <div className="qav-form-row is-cols-4">
              <div className="qav-field-group">
                <label className="qav-field-label">Monto a abonar *</label>
                <div className="qav-monto-prefix-wrap">
                  <span className="qav-monto-prefix">{quote.currency === 'USD' ? '$' : 'Q'}</span>
                  <input
                    id="quoteAdvanceAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    className="qav-monto-input"
                    value={newAdvance.amount}
                    onChange={e => setNewAdvance(p => ({ ...p, amount: e.target.value }))}
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">Forma de pago *</label>
                <select
                  className="qav-select"
                  value={newAdvance.paymentType}
                  onChange={e => setNewAdvance(p => ({ ...p, paymentType: e.target.value }))}
                >
                  <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                  <option value="Efectivo en Caja">Efectivo en Caja</option>
                  <option value="Depósito Bancario">Depósito Bancario</option>
                  <option value="Tarjeta de Crédito / Débito">Tarjeta de Crédito / Débito</option>
                  <option value="Cheque">Cheque</option>
                  {formasPago.filter(fp => !['Transferencia Bancaria', 'Efectivo en Caja', 'Depósito Bancario', 'Tarjeta de Crédito / Débito', 'Cheque'].includes(fp.nombre)).map(fp => (
                    <option key={fp.id} value={fp.nombre}>{fp.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">Fecha de pago *</label>
                <input
                  type="date"
                  className="qav-input"
                  value={newAdvance.date}
                  onChange={e => setNewAdvance(p => ({ ...p, date: e.target.value }))}
                />
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">No. Boleta / Referencia</label>
                <input
                  type="text"
                  className="qav-input"
                  value={newAdvance.voucherNumber}
                  onChange={e => setNewAdvance(p => ({ ...p, voucherNumber: e.target.value }))}
                  placeholder="Ej: BOL-009182 / Transf 4891"
                />
              </div>
            </div>

            {/* Fila 2: Descripción y Evidencia */}
            <div className="qav-form-row is-cols-2">
              <div className="qav-field-group">
                <label className="qav-field-label">Descripción / Concepto *</label>
                <input
                  type="text"
                  className="qav-input"
                  value={newAdvance.description}
                  onChange={e => setNewAdvance(p => ({ ...p, description: e.target.value }))}
                  placeholder="Ej: Anticipo del 50% correspondiente a reserva del salón principal..."
                />
              </div>

              <div className="qav-field-group">
                <label className="qav-field-label">Evidencia o Comprobante (Voucher)</label>
                <div className="qav-upload-box">
                  <div className="qav-upload-info" title={advanceEvidenceFile ? advanceEvidenceFile.name : (newAdvance.evidenceName || 'Sin comprobante')}>
                    <UploadCloud size={16} color="#0284c7" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                      {advanceEvidenceFile
                        ? advanceEvidenceFile.name
                        : (newAdvance.evidenceName ? newAdvance.evidenceName : 'Adjuntar comprobante (PDF, JPG, PNG)')}
                    </span>
                    {(advanceEvidenceFile || newAdvance.evidenceName) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAdvanceEvidenceFile(null);
                          setNewAdvance(p => ({ ...p, evidenceName: '', evidenceDataUrl: '' }));
                          setAdvanceEvidenceInputKey(k => k + 1);
                        }}
                        style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', padding: 0, display: 'flex' }}
                        title="Quitar comprobante"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <label className="qav-upload-btn" style={{ margin: 0, cursor: 'pointer' }}>
                    Explorar
                    <input
                      key={advanceEvidenceInputKey}
                      type="file"
                      accept="image/*,application/pdf"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const file = e.target.files?.[0] || null;
                        setAdvanceEvidenceFile(file);
                        setNewAdvance(p => ({ ...p, evidenceName: file?.name || p.evidenceName }));
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Fila 3: Responsable / Asesor que aplica el pago */}
            <div className="qav-form-row is-cols-2" style={{ alignItems: 'flex-end', marginBottom: 0 }}>
              <div className="qav-field-group">
                <label className="qav-field-label">Responsable / Asesor que aplica el pago</label>
                <select
                  className="qav-select"
                  value={newAdvance.userId}
                  onChange={e => {
                    const selId = e.target.value;
                    const uObj = crmUsers.find(u => String(u.id) === String(selId));
                    setNewAdvance(p => ({
                      ...p,
                      userId: selId,
                      userName: uObj ? (uObj.name || uObj.fullName) : p.userName
                    }));
                  }}
                >
                  {crmUsers.length > 0 ? (
                    crmUsers.filter(u => u.active !== false).map(u => (
                      <option key={u.id} value={u.id}>{u.name || u.fullName || u.email}</option>
                    ))
                  ) : (
                    <option value={newAdvance.userId || 'system'}>{newAdvance.userName || 'Usuario Actual'}</option>
                  )}
                </select>
              </div>

              {/* Botones de acción del formulario */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="qav-btn-clean" onClick={resetAdvanceForm}>
                  <RotateCcw size={12} />
                  <span>Limpiar formulario</span>
                </button>
                {advanceEditingId && (
                  <button
                    type="button"
                    className="qav-btn-clean"
                    onClick={resetAdvanceForm}
                    style={{ borderColor: '#fca5a5', color: '#dc2626' }}
                  >
                    Cancelar edición
                  </button>
                )}
                <button
                  type="button"
                  className={`qav-btn-submit ${advanceEditingId ? 'is-edit' : ''}`}
                  onClick={handleSaveAdvanceEntry}
                >
                  <Check size={14} strokeWidth={2.5} />
                  <span>{advanceEditingId ? 'Guardar Cambios' : 'Registrar Anticipo'}</span>
                </button>
              </div>
            </div>
            </>
          )}
        </div>

          {/* Tabla: ANTICIPOS APLICADOS AL EVENTO */}
          <div className="qav-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="qav-card-header" style={{ padding: '12px 18px', margin: 0 }}>
              <div className="qav-card-title">
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#16a34a', display: 'inline-block' }} />
                <span>ANTICIPOS APLICADOS AL EVENTO</span>
              </div>
              <div className="qav-card-hint">
                Mostrando {advanceRows.length} registro{advanceRows.length === 1 ? '' : 's'}
              </div>
            </div>

            <div className="qav-table-wrap" style={{ maxHeight: showAdvanceForm ? '280px' : '520px', overflowY: 'auto' }}>
              <table className="qav-table">
                <thead>
                  <tr>
                    <th style={{ width: '120px' }}>FECHA</th>
                    <th style={{ width: '130px' }}>TIPO / FORMA</th>
                    <th style={{ width: '130px' }}>NO. BOLETA / REF</th>
                    <th>DESCRIPCIÓN</th>
                    <th style={{ textAlign: 'right', width: '110px' }}>MONTO</th>
                    <th style={{ textAlign: 'center', width: '70px' }}>EVIDENCIA</th>
                    <th style={{ textAlign: 'center', width: '80px' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {advanceRows.length > 0 ? (
                    advanceRows.map(adv => (
                      <tr key={adv.id} style={{ background: String(adv.id) === String(advanceEditingId) ? '#f0fdf4' : 'transparent' }}>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{adv.date || '-'}</div>
                          {adv.createdAt && (
                            <div style={{ fontSize: '10px', color: '#64748b' }}>
                              {new Date(adv.createdAt).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })} hrs
                            </div>
                          )}
                        </td>
                        <td>{renderPaymentTypePill(adv.paymentType)}</td>
                        <td>
                          <span style={{ fontFamily: 'monospace', fontWeight: 750, color: '#0f172a', fontSize: '12px' }}>
                            {adv.voucherNumber || '-'}
                          </span>
                        </td>
                        <td>
                          <div>{adv.description || '-'}</div>
                          {adv.createdByName && (
                            <div style={{ fontSize: '9.5px', color: '#94a3b8', marginTop: '2px' }}>
                              Aplicado por: {adv.createdByName}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 800, color: '#0f172a', fontSize: '12.5px' }}>
                          {moneyGT(adv.amount, quote.currency)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {adv.evidenceDataUrl ? (
                            <button
                              type="button"
                              className="qav-evidence-icon-btn"
                              onClick={() => setPreviewVoucher(adv)}
                              title={adv.evidenceName ? `Comprobante: ${adv.evidenceName} (clic para ver)` : "Comprobante adjunto (clic para ver)"}
                              aria-label="Ver comprobante adjunto"
                            >
                              <ImageIcon size={15} strokeWidth={2.3} />
                            </button>
                          ) : (
                            <span style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: 750 }} title="Sin evidencia adjunta">—</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="qav-action-btn"
                              onClick={() => {
                                setShowAdvanceForm(true);
                                handleStartEditAdvance(adv.id);
                              }}
                              title="Editar anticipo"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              className="qav-action-btn is-delete"
                              onClick={() => handleDeleteAdvanceEntry(adv.id)}
                              title="Eliminar anticipo"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                        Sin anticipos registrados para este evento.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Fila de resumen al pie de la tabla */}
            <div className="qav-table-footer">
              <span style={{ fontWeight: 800, color: '#475569', letterSpacing: '0.3px', textTransform: 'uppercase', fontSize: '11px' }}>
                TOTAL AMORTIZADO EN ANTICIPOS:
              </span>
              <strong style={{ fontSize: '14px', fontWeight: 850, color: '#0f172a' }}>
                {moneyGT(totalAbonado, quote.currency)}
              </strong>
            </div>
          </div>

          {/* Acordeón: Log de Trazabilidad y Auditoría */}
          <div className="qav-accordion">
            <button
              type="button"
              className="qav-accordion-header"
              onClick={() => setShowTraceabilityLogs(prev => !prev)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', fontWeight: 800, color: '#334155' }}>
                <Clock size={14} color="#0284c7" />
                <span>LOG DE TRAZABILIDAD Y AUDITORÍA DE PAGOS</span>
                <span style={{ background: '#f1f5f9', color: '#475569', borderRadius: '12px', padding: '1px 7px', fontSize: '10px' }}>
                  {advanceLogRows.length} evento{advanceLogRows.length === 1 ? '' : 's'}
                </span>
              </div>
              {showTraceabilityLogs ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
            </button>

            {showTraceabilityLogs && (
              <div className="qav-log-wrap" style={{ maxHeight: '220px', overflowY: 'auto', overflowX: 'auto', borderTop: '1px solid #f1f5f9', background: '#fafbfc' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', color: '#64748b', fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.4px', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ position: 'sticky', top: 0, zIndex: 5, padding: '7px 10px', textAlign: 'left', background: '#f8fafc', width: '150px' }}>Fecha / Hora</th>
                      <th style={{ position: 'sticky', top: 0, zIndex: 5, padding: '7px 10px', textAlign: 'left', background: '#f8fafc', width: '150px' }}>Usuario</th>
                      <th style={{ position: 'sticky', top: 0, zIndex: 5, padding: '7px 10px', textAlign: 'left', background: '#f8fafc' }}>Movimiento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {advanceLogRows.length > 0 ? (
                      advanceLogRows.map(log => (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', color: '#475569' }}>
                            {log.at ? new Date(log.at).toLocaleString('es-GT') : '-'}
                          </td>
                          <td style={{ padding: '6px 8px', fontWeight: 650, color: '#0f172a' }}>
                            {log.actorName || 'Sistema'}
                          </td>
                          <td style={{ padding: '6px 8px' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '1px 6px',
                              borderRadius: '4px',
                              fontSize: '9px',
                              fontWeight: 800,
                              marginRight: '6px',
                              textTransform: 'uppercase',
                              background: log.tone === 'added' ? '#dcfce7' : log.tone === 'edited' ? '#dbeafe' : '#fee2e2',
                              color: log.tone === 'added' ? '#15803d' : log.tone === 'edited' ? '#1d4ed8' : '#dc2626'
                            }}>
                              {log.label || (log.tone === 'added' ? 'AGREGADO' : log.tone === 'edited' ? 'MODIFICADO' : 'ELIMINADO')}
                            </span>
                            <span style={{ color: '#334155' }}>{log.change || '-'}</span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} style={{ padding: '12px', textAlign: 'center', color: '#94a3b8' }}>
                          Sin movimientos registrados en este evento.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="qav-footer">
          <div className="qav-footer-left">
            <button
              type="button"
              className="qav-pdf-link-btn"
              onClick={handleExportStatementPdf}
            >
              <FileDown size={14} />
              <span>Exportar Estado de Cuenta (PDF)</span>
            </button>
            <span>|</span>
            <span style={{ color: '#94a3b8', fontSize: '11px' }}>EMS v4.2 • Jardines del Lago</span>
          </div>
          <div>
            <button
              type="button"
              className="qav-btn-done"
              onClick={() => {
                resetAdvanceForm();
                if (isInline) {
                  onClose?.();
                } else {
                  setShowAdvancesModal(false);
                }
              }}
            >
              Listo / Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  };

  return inlineMode ? (
    <div style={{ position: 'relative', width: '100%' }}>
      {saving && <LoadingSpinner mensaje="Guardando cotización..." />}
      {renderExecutiveAdvancesContent({ isInline: true })}
      {renderPreviewVoucherModal()}
    </div>
  ) : (
    <>
      {saving && <LoadingSpinner mensaje="Guardando cotización..." />}
      {/* ── CSS global ── */}
      <style>{`
        body.quoteModeOpen .reservation-modal-overlay { display: none !important; }
        body.quoteModeOpen #appShell,
        body.quoteModeOpen nav,
        body.quoteModeOpen header,
        body.quoteModeOpen .lum-topbar,
        body.quoteModeOpen .app-topbar,
        body.quoteModeOpen .status-filter-bar,
        body.quoteModeOpen [class*="topbar"],
        body.quoteModeOpen [class*="navbar"],
        body.quoteModeOpen [class*="header"]:not(#qp-root *) {}
        #qp-root * { box-sizing: border-box; }
        #qp-root input:focus, #qp-root select:focus, #qp-root textarea:focus {
          outline: 2px solid #3b82f6; outline-offset: 0; border-color: #3b82f6;
        }
        
        /* Asegurar que las alertas (Swal) siempre salgan enfrente del modal */
        .swal2-container {
          z-index: 10000000 !important;
        }

        .qp-btn {
          display: inline-flex; align-items: center; gap: 4px;
          padding: 6px 13px; font-size: 11px; font-weight: 700;
          border: 1px solid #cbd5e1; border-radius: 6px;
          background: #f8fafc; color: #334155;
          cursor: pointer; white-space: nowrap; transition: background .12s, border-color .12s;
        }
        .qp-btn:hover { background: #e2e8f0; border-color: #94a3b8; }
        .qp-btn-primary {
          display: inline-flex; align-items: center; gap: 4px;
          padding: 7px 18px; font-size: 12px; font-weight: 800;
          border: none; border-radius: 7px;
          background: #0f172a; color: #fff;
          cursor: pointer; white-space: nowrap; transition: background .12s;
        }
        .qp-btn-primary:hover { background: #1e293b; }

        /* Destello y animación al mover o duplicar filas */
        @keyframes qpRowPulse {
          0% {
            background-color: #dbeafe !important;
            box-shadow: inset 0 0 0 2px #2563eb, 0 4px 14px rgba(37, 99, 235, 0.2) !important;
          }
          40% {
            background-color: #eff6ff !important;
            box-shadow: inset 0 0 0 1.5px #3b82f6 !important;
          }
          100% {
            background-color: transparent !important;
            box-shadow: none !important;
          }
        }
        .qp-row-highlight-pulse {
          animation: qpRowPulse 1.6s cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
        }

        /* Botones de acción directa por fila */
        .qp-row-action-btn {
          width: 28px;
          min-width: 28px;
          height: 28px;
          border-radius: 5px;
          border: 0;
          background: transparent;
          color: #ef4444;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.12s ease;
          padding: 0;
        }
        .qp-row-action-btn:hover:not(:disabled) {
          background: #fee2e2;
          color: #dc2626;
        }
        .qp-row-action-btn:focus-visible {
          outline: 2px solid #dc2626;
          outline-offset: 2px;
        }
        #qp-root .qp-row-action-btn.btn-del::after { display: none !important; }
        #qp-root .qp-row-action-btn .qp-delete-icon {
          display: block !important;
          width: 16px !important;
          height: 16px !important;
          min-width: 16px !important;
          flex: 0 0 16px !important;
          color: #dc2626 !important;
          stroke: #dc2626 !important;
          fill: none !important;
          opacity: 1 !important;
          visibility: visible !important;
          position: relative !important;
          z-index: 2 !important;
          pointer-events: none;
        }
        .qp-row-action-btn.btn-del:hover {
          background: #fee2e2;
          color: #dc2626;
        }

        /* Barra flotante de selección múltiple */
        .qp-floating-selection-bar {
          position: fixed;
          bottom: 72px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1000;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          border-radius: 999px;
          background: #0f172a;
          color: #ffffff;
          box-shadow: 0 12px 30px -4px rgba(15, 23, 42, 0.35), 0 4px 12px rgba(0, 0, 0, 0.15);
          border: 1px solid rgba(255, 255, 255, 0.12);
          animation: qpFloatPop 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        @keyframes qpFloatPop {
          from { opacity: 0; transform: translate(-50%, 14px) scale(0.95); }
          to { opacity: 1; transform: translate(-50%, 0) scale(1); }
        }
        /* ─── Reseteo Maestro de Especificidad para Desktop (#qp-root) ─── */
        body:not(.informes-theme) #qp-root input:not([type="checkbox"]),
        body:not(.informes-theme) #qp-root select,
        body:not(.informes-theme) #qp-root textarea {
          background-color: #ffffff !important;
          background-image: none !important;
          color: #0f172a !important;
          color-scheme: light !important;
          border: 1px solid #cbd5e1 !important;
          box-shadow: none !important;
        }

        body:not(.informes-theme) #qp-root input:focus,
        body:not(.informes-theme) #qp-root select:focus,
        body:not(.informes-theme) #qp-root textarea:focus {
          border-color: #0f4c81 !important;
          box-shadow: 0 0 0 3px rgba(15, 76, 129, 0.16) !important;
          outline: none !important;
        }

        .qp-tbl { width: 100%; border-collapse: collapse; font-size: 12px; min-width: 540px; }
        .qp-tbl thead tr { background: #f1f5f9; }
        .qp-tbl th { padding: 9px 10px; text-align: left; font-size: 10px; font-weight: 800; color: #475569; border-bottom: 1px solid #e2e8f0; white-space: nowrap; text-transform: uppercase; letter-spacing: .3px; }
        .qp-tbl td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; color: #334155; vertical-align: middle; background: #ffffff; }
        .qp-tbl tbody tr:last-child td { border-bottom: none; }
        .qp-tbl tbody tr { cursor: pointer; transition: background 0.15s ease; }
        .qp-tbl tbody tr:hover td { background: #f8fafc; }
        
        body:not(.informes-theme) #qp-root .qp-tbl tbody tr.sel td { background: #dbeafe !important; border-top: 1px solid #93c5fd; border-bottom: 1px solid #93c5fd; }
        body:not(.informes-theme) #qp-root .qp-tbl tbody tr.sel:hover td { background: #bfdbfe !important; }
        body:not(.informes-theme) #qp-root .qp-tbl tbody tr.sel td:first-child { box-shadow: inset 4px 0 #2563eb !important; }

        /* Checkbox visible controlado: el input nativo conserva foco y accesibilidad. */
        .qp-checkbox-control {
          position: relative;
          width: 20px;
          height: 20px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          vertical-align: middle;
        }
        #qp-root .qp-checkbox-control .qp-checkbox {
          position: absolute !important;
          inset: 0 !important;
          z-index: 2 !important;
          width: 20px !important;
          height: 20px !important;
          margin: 0 !important;
          padding: 0 !important;
          opacity: 0 !important;
          cursor: pointer !important;
        }
        .qp-checkbox-indicator {
          width: 20px;
          height: 20px;
          border: 1.5px solid #cbd5e1;
          border-radius: 4px;
          background: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          pointer-events: none;
          box-sizing: border-box;
          transition: background 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
        }
        .qp-checkbox-control:hover .qp-checkbox-indicator {
          border-color: #0f4c81;
          box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.15);
        }
        .qp-checkbox-control.is-checked .qp-checkbox-indicator {
          background: #10b981;
          border-color: #059669;
          box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
        }
        .qp-checkbox-control .qp-checkbox:focus-visible + .qp-checkbox-indicator {
          outline: 2px solid #2563eb;
          outline-offset: 2px;
        }
        .qp-checkbox-check { display: block; }

        /* Cantidad en tabla Desktop */
        body:not(.informes-theme) #qp-root .qp-input-qty {
          width: 60px !important;
          min-width: 60px !important;
          max-width: 60px !important;
          height: 32px !important;
          min-height: 32px !important;
          max-height: 32px !important;
          padding: 2px 6px !important;
          font-size: 12.5px !important;
          font-weight: 700 !important;
          border: 1px solid #cbd5e1 !important;
          border-radius: 6px !important;
          background-color: #ffffff !important;
          background-image: none !important;
          color: #0f172a !important;
          text-align: center !important;
          box-sizing: border-box !important;
        }

        /* Servicio / Descripción en tabla Desktop */
        body:not(.informes-theme) #qp-root .qp-input-service {
          width: 100% !important;
          height: 32px !important;
          min-height: 32px !important;
          max-height: 32px !important;
          padding: 4px 10px !important;
          font-size: 12.5px !important;
          font-weight: 600 !important;
          border: 1px solid #e2e8f0 !important;
          border-radius: 6px !important;
          background-color: #ffffff !important;
          background-image: none !important;
          color: #0f172a !important;
          box-sizing: border-box !important;
        }
        body:not(.informes-theme) #qp-root .qp-input-service:hover,
        body:not(.informes-theme) #qp-root .qp-input-service:focus {
          border-color: #0f4c81 !important;
          background-color: #ffffff !important;
          box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.15) !important;
        }

        /* Precio en tabla Desktop */
        body:not(.informes-theme) #qp-root .qp-input-price {
          width: 88px !important;
          min-width: 88px !important;
          max-width: 88px !important;
          height: 32px !important;
          min-height: 32px !important;
          max-height: 32px !important;
          padding: 2px 8px !important;
          font-size: 12.5px !important;
          font-weight: 700 !important;
          border: 1px solid #cbd5e1 !important;
          border-radius: 6px !important;
          background-color: #ffffff !important;
          background-image: none !important;
          color: #0f172a !important;
          text-align: right !important;
          box-sizing: border-box !important;
        }

        /* Selector de fecha en tabla Desktop */
        body:not(.informes-theme) #qp-root .qp-select-date {
          width: 100% !important;
          height: 32px !important;
          min-height: 32px !important;
          max-height: 32px !important;
          padding: 2px 6px !important;
          font-size: 11.5px !important;
          font-weight: 600 !important;
          border-radius: 6px !important;
          background-color: #ffffff !important;
          background-image: none !important;
          color: #0f172a !important;
          box-sizing: border-box !important;
        }
        .qp-company-drop { position: absolute; top: calc(100% + 2px); left: 0; right: 0; z-index: 300; background: #fff; border: 1px solid #cbd5e1; border-radius: 7px; max-height: 150px; overflow-y: auto; box-shadow: 0 6px 18px rgba(0,0,0,.1); }
        .qp-company-drop div { padding: 7px 11px; font-size: 12px; cursor: pointer; border-bottom: 1px solid #f1f5f9; color: #334155; }
        .qp-company-drop div:last-child { border-bottom: none; }
        .qp-company-drop div:hover { background: #eff6ff; }
        .eyebrow { font-size: 9px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: .6px; margin-bottom: 2px; }
        .section-title { font-size: 13px; font-weight: 800; color: #0f172a; margin: 0 0 10px; }
        #qp-body::-webkit-scrollbar { width: 6px; }
        #qp-body::-webkit-scrollbar-track { background: #f1f5f9; }
        #qp-body::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
        
        .qp-cart-sticky-header {
          position: static !important;
          background: transparent !important;
          margin: 0 0 16px 0 !important;
          padding: 0 !important;
          border: none !important;
          box-shadow: none !important;
        }
        .qp-cart-items-scroll {
          display: flex !important;
          flex-direction: column !important;
          gap: 16px !important;
          overflow: visible !important;
          max-height: none !important;
        }
        .qp-cart-items-scroll > * {
          flex-shrink: 0 !important;
        }
        .qp-cart-items-scroll::-webkit-scrollbar { width: 6px; }
        .qp-cart-items-scroll::-webkit-scrollbar-track { background: #f8fafc; border-radius: 3px; }
        .qp-cart-items-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
        .qp-cart-items-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        #quoteAdvanceBackdrop .modal > .modalHeader + div[style] { display: none !important; }
        body:not(.informes-theme) #quoteAdvanceBackdrop,
        #quoteAdvanceBackdrop {
          z-index: 10000001 !important;
          display: flex !important;
        }
        #quoteAdvanceBackdrop .modal > div[style*="background: #f8fafc"] {
          margin: 14px 16px 12px !important;
          padding: 0 !important;
          background: transparent !important;
          border-radius: 0 !important;
        }
        #quoteAdvanceBackdrop .modal > div[style*="background: #f8fafc"] > div:first-child {
          display: none !important;
        }
        #quoteAdvanceBackdrop label span,
        #quoteAdvanceBackdrop .field span {
          color: var(--muted, rgba(255,255,255,.68)) !important;
          font-size: 12px !important;
          font-weight: 700 !important;
        }
        #quoteAdvanceBackdrop input,
        #quoteAdvanceBackdrop select {
          width: 100% !important;
          min-height: 34px !important;
          border-radius: 9px !important;
          border: 1px solid #bfd0e6 !important;
          background: #ffffff !important;
          color: #071125 !important;
          font-size: 12px !important;
          padding: 6px 10px !important;
        }
        #quoteAdvanceBackdrop .modalFooter {
          background: #ffffff !important;
          border-top: 1px solid #dbe3ef !important;
          padding: 14px 22px !important;
        }
        #quoteAdvanceBackdrop .iconBtn {
          width: auto !important;
          min-width: 74px !important;
          height: 40px !important;
          padding: 0 14px !important;
          border-radius: 10px !important;
          font-size: 12px !important;
          font-weight: 900 !important;
        }
        #quoteAdvanceBackdrop .apptIconBtn {
          width: auto !important;
          min-width: 74px !important;
          padding: 0 12px !important;
          font-size: 12px !important;
          font-weight: 900 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceModal {
          width: min(1080px, calc(100vw - 32px)) !important;
          max-height: calc(100vh - 32px) !important;
          display: grid !important;
          grid-template-rows: auto minmax(0, 1fr) auto !important;
          overflow: hidden !important;
          border-radius: 16px !important;
          background: #f2f6fb !important;
          border: 1px solid #c7d7ec !important;
          box-shadow: 0 28px 70px rgba(15, 23, 42, .28) !important;
        }
        #quoteAdvanceBackdrop .modalHeader {
          background: #ffffff !important;
          border-bottom: 1px solid #dbe3ef !important;
          padding: 12px 18px !important;
        }
        #quoteAdvanceBackdrop .modalTitle {
          color: #071125 !important;
          font-size: 22px !important;
          font-weight: 900 !important;
        }
        #quoteAdvanceBackdrop .modalSubtitle {
          color: #415574 !important;
          font-size: 12px !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceBody {
          min-height: 0 !important;
          overflow: auto !important;
          padding: 12px 16px 16px !important;
          display: flex !important;
          flex-direction: column !important;
          gap: 10px !important;
          background: #f2f6fb !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceFormGrid {
          display: grid !important;
          grid-template-columns: repeat(12, minmax(0, 1fr)) !important;
          gap: 8px 10px !important;
          align-items: end !important;
          padding: 12px !important;
          border: 1px solid #d7e2f1 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceFormGrid .field {
          min-width: 0 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceField--amount,
        #quoteAdvanceBackdrop .quoteAdvanceField--type,
        #quoteAdvanceBackdrop .quoteAdvanceField--date,
        #quoteAdvanceBackdrop .quoteAdvanceField--voucher {
          grid-column: span 2 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceDescriptionField {
          grid-column: span 6 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceField--evidence {
          grid-column: span 6 !important;
        }
        #quoteAdvanceBackdrop input[type="file"] {
          padding: 5px 8px !important;
          color: #10213a !important;
        }
        #quoteAdvanceBackdrop .fieldHint {
          display: block !important;
          margin-top: 3px !important;
          color: #64748b !important;
          font-size: 10px !important;
          font-weight: 700 !important;
          white-space: nowrap !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceAddAction {
          grid-column: span 4 !important;
          display: flex !important;
          justify-content: flex-end !important;
          align-items: center !important;
          gap: 8px !important;
          padding-top: 0 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceAddAction .btnPrimary,
        #quoteAdvanceBackdrop .quoteAdvanceAddAction .btn {
          min-height: 34px !important;
          border-radius: 9px !important;
          padding: 0 12px !important;
          font-size: 11px !important;
          font-weight: 900 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceSummary {
          display: grid !important;
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 12px !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceMetric {
          min-height: 54px !important;
          padding: 10px 12px !important;
          border: 1px solid #d7e2f1 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          gap: 10px !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceMetric span {
          display: block !important;
          color: #52637c !important;
          font-size: 11px !important;
          font-weight: 900 !important;
          letter-spacing: .06em !important;
          text-transform: uppercase !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceMetric strong {
          display: block !important;
          margin-top: 0 !important;
          color: #071125 !important;
          font-size: 20px !important;
          font-weight: 900 !important;
          white-space: nowrap !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceMetric--credit strong {
          color: #0f766e !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceTableWrap,
        #quoteAdvanceBackdrop .quoteAdvanceLogWrap {
          border: 1px solid #d7e2f1 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
          overflow: auto !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerHead,
        #quoteAdvanceBackdrop .quoteAdvanceLedgerRow {
          display: grid !important;
          grid-template-columns: 110px 110px 130px minmax(210px, 1fr) 110px 118px 160px !important;
          gap: 0 !important;
          align-items: stretch !important;
          min-width: 980px !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerHead {
          position: sticky !important;
          top: 0 !important;
          z-index: 1 !important;
          background: #e8f0fa !important;
          border-bottom: 1px solid #d7e2f1 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerHead span {
          padding: 12px 10px !important;
          color: #10213a !important;
          font-size: 11px !important;
          font-weight: 900 !important;
          letter-spacing: .06em !important;
          text-transform: uppercase !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerRow {
          border-bottom: 1px solid #eef3f8 !important;
          background: #ffffff !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerRow:nth-child(even) {
          background: #f8fbff !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerRow.isEditing {
          box-shadow: inset 4px 0 0 #1267d8 !important;
          background: #edf4ff !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerCell {
          min-width: 0 !important;
          padding: 12px 10px !important;
          display: flex !important;
          flex-direction: column !important;
          justify-content: center !important;
          gap: 4px !important;
          color: #10213a !important;
          font-size: 12px !important;
          overflow-wrap: anywhere !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerCell strong {
          color: #071125 !important;
          font-size: 13px !important;
          font-weight: 900 !important;
          white-space: nowrap !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerLabel {
          display: none !important;
          color: #64748b !important;
          font-size: 10px !important;
          font-weight: 900 !important;
          text-transform: uppercase !important;
          letter-spacing: .04em !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerMuted {
          color: #64748b !important;
          font-weight: 700 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceEvidenceLink {
          width: fit-content !important;
          min-height: 30px !important;
          padding: 6px 12px !important;
          border-radius: 8px !important;
          color: #075cca !important;
          text-decoration: none !important;
          font-weight: 900 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerCell--actions .appointmentActions {
          display: flex !important;
          gap: 8px !important;
          justify-content: flex-start !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerCell--actions .apptIconBtn {
          min-height: 32px !important;
          border-radius: 8px !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerCell--actions .apptEdit {
          background: #edf4ff !important;
          color: #075cca !important;
          border-color: #bfd7fb !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerCell--actions .apptDelete {
          background: #fff1f2 !important;
          color: #b91c1c !important;
          border-color: #fecdd3 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLedgerEmpty {
          min-width: 980px !important;
          padding: 24px 16px !important;
          color: #64748b !important;
          text-align: center !important;
          font-size: 13px !important;
          font-weight: 800 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLogCard {
          border: 1px solid #d7e2f1 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
          padding: 14px !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLogCard .quoteCardTitle {
          margin-bottom: 10px !important;
          color: #071125 !important;
          font-size: 14px !important;
          font-weight: 900 !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLogEntry {
          display: flex !important;
          align-items: center !important;
          gap: 8px !important;
          flex-wrap: wrap !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLogTag {
          display: inline-flex !important;
          align-items: center !important;
          min-height: 24px !important;
          padding: 4px 9px !important;
          border-radius: 999px !important;
          font-size: 10px !important;
          font-weight: 900 !important;
          text-transform: uppercase !important;
          letter-spacing: .05em !important;
        }
        #quoteAdvanceBackdrop .quoteAdvanceLogTag--added { background: #dcfce7 !important; color: #166534 !important; }
        #quoteAdvanceBackdrop .quoteAdvanceLogTag--edited { background: #dbeafe !important; color: #1d4ed8 !important; }
        #quoteAdvanceBackdrop .quoteAdvanceLogTag--deleted { background: #fee2e2 !important; color: #991b1b !important; }
        #quoteAdvanceBackdrop .quoteAdvanceLogTag--credit { background: #ccfbf1 !important; color: #0f766e !important; }
        #quoteAdvanceBackdrop .quoteAdvanceLogEmptyRow td {
          text-align: center !important;
          padding: 18px !important;
          color: #64748b !important;
          font-weight: 800 !important;
        }
        @media (max-width: 900px) {
          #quoteAdvanceBackdrop .quoteAdvanceFormGrid,
          #quoteAdvanceBackdrop .quoteAdvanceSummary {
            grid-template-columns: 1fr !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceDescriptionField {
            grid-column: auto !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceField--amount,
          #quoteAdvanceBackdrop .quoteAdvanceField--type,
          #quoteAdvanceBackdrop .quoteAdvanceField--date,
          #quoteAdvanceBackdrop .quoteAdvanceField--voucher,
          #quoteAdvanceBackdrop .quoteAdvanceField--evidence,
          #quoteAdvanceBackdrop .quoteAdvanceAddAction {
            grid-column: auto !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceLedgerHead {
            display: none !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceLedgerRow {
            min-width: 0 !important;
            grid-template-columns: 1fr !important;
            padding: 8px !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceLedgerCell {
            padding: 8px !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceLedgerLabel {
            display: block !important;
          }
          #quoteAdvanceBackdrop .quoteAdvanceLedgerEmpty {
            min-width: 0 !important;
          }
        }

        #menuMontajeSelectableBackdrop {
          position: fixed !important;
          inset: 0 !important;
          z-index: 10000000 !important;
          padding: 0 !important;
          background: #f5f7fc !important;
          display: block !important;
          overflow: hidden !important;
        }
        #menuMontajeSelectableBackdrop .menuMontajeModal {
          width: 100vw !important;
          height: 100vh !important;
          max-width: none !important;
          max-height: none !important;
          border: 0 !important;
          border-radius: 0 !important;
          background: #f5f7fc !important;
          box-shadow: none !important;
          display: grid !important;
          grid-template-rows: 64px minmax(0, 1fr) !important;
          overflow: hidden !important;
        }
        #menuMontajeSelectableBackdrop .modalHeader {
          min-height: 64px !important;
          padding: 0 28px !important;
          border-bottom: 1px solid #dbe3ef !important;
          background: #ffffff !important;
          box-shadow: 0 1px 4px rgba(15,23,42,.06) !important;
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
        }
        #menuMontajeSelectableBackdrop .modalHeader > div {
          display: flex !important;
          align-items: center !important;
          gap: 42px !important;
          min-width: 0 !important;
        }
        #menuMontajeSelectableBackdrop .modalTitle {
          color: #071125 !important;
          font-size: 25px !important;
          font-weight: 900 !important;
          letter-spacing: 0 !important;
          white-space: nowrap !important;
        }
        #menuMontajeSelectableBackdrop .modalSubtitle {
          color: #415574 !important;
          font-size: 13px !important;
          font-weight: 600 !important;
          margin: 0 !important;
        }
        #menuMontajeSelectableBackdrop .iconBtn {
          width: auto !important;
          min-width: 74px !important;
          height: 40px !important;
          border-radius: 10px !important;
          border: 1px solid #cbd6e6 !important;
          background: #eef5ff !important;
          color: #17233a !important;
          box-shadow: none !important;
          padding: 0 14px !important;
          font-size: 12px !important;
          font-weight: 900 !important;
        }
        #menuMontajeSelectableBackdrop .menuMontajeBody {
          min-height: 0 !important;
          height: 100% !important;
          overflow: auto !important;
          padding: 0 !important;
          background: #f5f7fc !important;
          display: block !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel {
          min-height: 100% !important;
          display: grid !important;
          grid-template-columns: 296px minmax(0, 1fr) !important;
          grid-template-rows: auto auto minmax(0, auto) auto !important;
          column-gap: 24px !important;
          row-gap: 18px !important;
          padding: 24px 28px 84px 324px !important;
          background: #f5f7fc !important;
          color: #071125 !important;
          position: relative !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel::before {
          content: "Menú y Montaje\\A GESTION DE EVENTOS";
          white-space: pre-line;
          position: fixed;
          left: 0;
          top: 64px;
          bottom: 0;
          width: 296px;
          padding: 26px 28px;
          border-right: 1px solid #dbe3ef;
          background: #f8fbff;
          color: #071125;
          font-size: 24px;
          line-height: 1.12;
          font-weight: 900;
          letter-spacing: 0;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel::after {
          content: "Elige el modo y luego avanza por cada categoria.";
          position: fixed;
          left: 28px;
          bottom: 92px;
          width: 240px;
          padding-top: 18px;
          border-top: 1px solid #dbe3ef;
          color: #415574;
          font-size: 12px;
          line-height: 1.5;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel > * {
          grid-column: 1 / -1 !important;
          position: relative !important;
          z-index: 1 !important;
        }
        #menuMontajeSelectableBackdrop .mmsFlatSectionHead {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          gap: 18px !important;
          margin: 0 !important;
          padding: 0 0 14px !important;
          border-bottom: 1px solid #dbe3ef !important;
        }
        #menuMontajeSelectableBackdrop .mmsFlatSectionHead h3 {
          color: #071125 !important;
          font-size: 18px !important;
          font-weight: 900 !important;
          margin: 0 !important;
        }
        #menuMontajeSelectableBackdrop .mmsPrimaryTab {
          min-height: 40px !important;
          padding: 8px 18px !important;
          border-radius: 10px !important;
          border: 1px solid #cbd6e6 !important;
          background: #ffffff !important;
          color: #071125 !important;
          font-size: 13px !important;
          font-weight: 900 !important;
          text-transform: uppercase !important;
          letter-spacing: 0 !important;
        }
        #menuMontajeSelectableBackdrop .mmsPrimaryTab.isActive {
          background: #071f63 !important;
          border-color: #0f4fc8 !important;
          color: #ffffff !important;
          box-shadow: inset 0 0 0 1px rgba(255,255,255,.18), 0 8px 18px rgba(15,23,42,.12) !important;
        }
        #menuMontajeSelectableBackdrop .mmCard,
        #menuMontajeSelectableBackdrop .quoteCard {
          border: 1px solid #d8e2f1 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
          box-shadow: none !important;
          padding: 18px 20px !important;
        }
        #menuMontajeSelectableBackdrop .mmsFlatContextCard {
          display: grid !important;
          grid-template-columns: minmax(240px, 1fr) minmax(220px, .85fr) minmax(160px, .55fr) !important;
          gap: 16px !important;
        }
        #menuMontajeSelectableBackdrop .mmsFlatBuilderCard {
          padding: 0 !important;
          border: 0 !important;
          background: transparent !important;
        }
        #menuMontajeSelectableBackdrop .mmsFlatPosLayout {
          display: grid !important;
          grid-template-columns: minmax(0, 1fr) minmax(360px, 405px) !important;
          gap: 16px !important;
        }
        #menuMontajeSelectableBackdrop .mmsStageTabs {
          display: grid !important;
          grid-template-columns: repeat(4, minmax(118px, 1fr)) !important;
          gap: 8px !important;
          padding: 10px !important;
          border: 1px solid #d8e2f1 !important;
          border-radius: 12px !important;
          background: #eef4fc !important;
        }
        #menuMontajeSelectableBackdrop .mmsStageTab {
          min-height: 40px !important;
          border: 1px solid #cfe0f7 !important;
          border-radius: 10px !important;
          background: #f8fbff !important;
          color: #13213a !important;
          font-size: 12px !important;
          font-weight: 900 !important;
          text-align: left !important;
          padding: 8px 10px !important;
        }
        #menuMontajeSelectableBackdrop .mmsStageTab.isActive {
          background: #0b63ce !important;
          border-color: #0b63ce !important;
          color: #ffffff !important;
        }
        #menuMontajeSelectableBackdrop .mmsStageTab:disabled {
          opacity: .55 !important;
          cursor: not-allowed !important;
        }
        #menuMontajeSelectableBackdrop input,
        #menuMontajeSelectableBackdrop select,
        #menuMontajeSelectableBackdrop textarea {
          width: 100% !important;
          border: 1px solid #bfd0e6 !important;
          border-radius: 10px !important;
          background: #ffffff !important;
          color: #071125 !important;
          font-size: 13px !important;
          outline: none !important;
        }
        #menuMontajeSelectableBackdrop label,
        #menuMontajeSelectableBackdrop .field span {
          color: #344866 !important;
          font-weight: 800 !important;
        }
        #menuMontajeSelectableBackdrop .mmsStageBoard,
        #menuMontajeSelectableBackdrop .mmsPosRight {
          border: 1px solid #d8e2f1 !important;
          border-radius: 12px !important;
          background: #f8fbff !important;
          padding: 16px !important;
        }
        #menuMontajeSelectableBackdrop .mmsStageTitle {
          color: #071125 !important;
          font-size: 20px !important;
          font-weight: 900 !important;
          margin: 0 0 12px !important;
          text-transform: uppercase !important;
        }
        #menuMontajeSelectableBackdrop .mmsQuickButtons {
          display: grid !important;
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)) !important;
          gap: 10px !important;
        }
        #menuMontajeSelectableBackdrop .mmsQuickBtn {
          min-height: 44px !important;
          border-radius: 9px !important;
          border: 1px solid #d8e2f1 !important;
          background: #ffffff !important;
          color: #071125 !important;
          font-weight: 800 !important;
          text-align: left !important;
          padding: 10px 12px !important;
        }
        #menuMontajeSelectableBackdrop .mmsQuickBtn.isSelected {
          border-color: #0b63ce !important;
          background: #eaf2ff !important;
          color: #075cca !important;
        }
        #menuMontajeSelectableBackdrop .modalFooter {
          position: fixed !important;
          left: 296px !important;
          right: 0 !important;
          bottom: 0 !important;
          min-height: 64px !important;
          padding: 12px 28px !important;
          border-top: 1px solid #dbe3ef !important;
          background: rgba(255,255,255,.96) !important;
          display: flex !important;
          align-items: center !important;
          justify-content: flex-end !important;
          gap: 10px !important;
          z-index: 5 !important;
        }
        @media (max-width: 980px) {
          #menuMontajeSelectableBackdrop .mmsReactPanel {
            display: flex !important;
            flex-direction: column !important;
            padding: 18px 16px 84px !important;
          }
          #menuMontajeSelectableBackdrop .mmsReactPanel::before,
          #menuMontajeSelectableBackdrop .mmsReactPanel::after {
            display: none !important;
          }
          #menuMontajeSelectableBackdrop .modalFooter {
            left: 0 !important;
          }
          #menuMontajeSelectableBackdrop .mmsFlatContextCard,
          #menuMontajeSelectableBackdrop .mmsFlatPosLayout {
            grid-template-columns: 1fr !important;
          }
          #menuMontajeSelectableBackdrop .mmsStageTabs {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }
        }

        /* Menu y Montaje - layout profesional sin decoracion pesada */
        #menuMontajeSelectableBackdrop {
          background: rgba(2,6,23,0.72) !important;
        }
        #menuMontajeSelectableBackdrop .menuMontajeModal {
          background: #060d1f !important;
        }
        #menuMontajeSelectableBackdrop .modalHeader {
          background: linear-gradient(180deg, rgba(15,23,42,.96), rgba(9,14,28,.92)) !important;
          border-bottom: 1px solid rgba(148,163,184,.14) !important;
          box-shadow: none !important;
        }
        #menuMontajeSelectableBackdrop .modalTitle {
          color: #f8fafc !important;
        }
        #menuMontajeSelectableBackdrop .modalSubtitle {
          color: #94a3b8 !important;
        }
        #menuMontajeSelectableBackdrop .iconBtn {
          border-color: rgba(148,163,184,.22) !important;
          background: rgba(255,255,255,.05) !important;
          color: #e2e8f0 !important;
        }
        #menuMontajeSelectableBackdrop .menuMontajeBody {
          overflow: hidden !important;
          background: #060d1f !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel {
          height: 100% !important;
          min-height: 0 !important;
          display: block !important;
          padding: 0 !important;
          background: #060d1f !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel::before,
        #menuMontajeSelectableBackdrop .mmsReactPanel::after {
          display: none !important;
          content: none !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel > * {
          grid-column: auto !important;
        }
        #menuMontajeSelectableBackdrop .mmsShell {
          height: 100%;
          min-height: 0;
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          background: #060d1f;
        }
        #menuMontajeSelectableBackdrop .mmsSidebar {
          display: none !important;
        }
        #menuMontajeSelectableBackdrop .mmsSidebarTitle {
          color: #071125;
          font-size: 20px;
          line-height: 1.08;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsSidebarSubtitle {
          margin-top: 4px;
          color: #071125;
          font-size: 18px;
          line-height: 1.05;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsSideGroup {
          margin-top: 26px;
        }
        #menuMontajeSelectableBackdrop .mmsSideLabel {
          margin-bottom: 10px;
          color: #52637b;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: .12em;
          text-transform: uppercase;
        }
        #menuMontajeSelectableBackdrop .mmsModeBtn,
        #menuMontajeSelectableBackdrop .mmsStageItem {
          width: 100%;
          min-height: 42px;
          border: 1px solid #cfe0f7;
          border-radius: 10px;
          background: #edf4ff;
          color: #17233a;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 10px;
          font-size: 13px;
          font-weight: 900;
          text-align: left;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsModeBtn.isActive,
        #menuMontajeSelectableBackdrop .mmsStageItem.isActive {
          background: #1267d8;
          border-color: #1267d8;
          color: #ffffff;
        }
        #menuMontajeSelectableBackdrop .mmsStageItem span {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(255,255,255,.72);
          color: #1267d8 !important;
          font-weight: 900;
          flex: 0 0 auto;
        }
        #menuMontajeSelectableBackdrop .mmsStageItem.isActive span {
          background: #ffffff;
        }
        #menuMontajeSelectableBackdrop .mmsStageItem.isDisabled {
          opacity: .58;
          cursor: not-allowed;
        }
        #menuMontajeSelectableBackdrop .mmsSideHelp {
          margin-top: 26px;
          padding-top: 18px;
          border-top: 1px solid #d7e2f1;
          color: #415574;
          font-size: 12px;
          line-height: 1.5;
        }
        #menuMontajeSelectableBackdrop .mmsMain {
          min-width: 0;
          min-height: 0;
          display: grid;
          grid-template-rows: minmax(0, 1fr) auto;
        }
        #menuMontajeSelectableBackdrop .mmsMainScroll {
          min-height: 0;
          overflow: auto;
          padding: 18px 22px 18px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        #menuMontajeSelectableBackdrop .mmsCard {
          border: 1px solid #d7e2f1 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
          padding: 20px !important;
          box-shadow: none !important;
        }
        #menuMontajeSelectableBackdrop .mmsSectionHead {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 18px;
        }
        #menuMontajeSelectableBackdrop .mmsSectionHead.compact {
          margin-bottom: 14px;
        }
        #menuMontajeSelectableBackdrop .mmsSectionHead h3 {
          margin: 0;
          color: #071125;
          font-size: 22px;
          line-height: 1.1;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsSectionHead p {
          margin: 6px 0 0;
          color: #415574;
          font-size: 12px;
        }
        #menuMontajeSelectableBackdrop .mmsVersionBadge,
        #menuMontajeSelectableBackdrop .mmsCurrentStep {
          min-height: 30px;
          display: inline-flex;
          align-items: center;
          padding: 6px 10px;
          border-radius: 8px;
          border: 1px solid #cfe0f7;
          background: #edf4ff;
          color: #075cca;
          font-size: 12px;
          font-weight: 900;
          white-space: nowrap;
        }
        #menuMontajeSelectableBackdrop .mmsTopActions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          flex-wrap: wrap;
        }
        #menuMontajeSelectableBackdrop .mmsStepNav {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        #menuMontajeSelectableBackdrop .mmsStepNav button {
          min-height: 30px;
          border: 1px solid #cfe0f7;
          border-radius: 8px;
          background: #f8fbff;
          color: #415574;
          padding: 6px 10px;
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsStepNav button.isActive {
          background: #edf4ff;
          color: #075cca;
          border-color: #9dc2f3;
        }
        #menuMontajeSelectableBackdrop .mmsViewSwitch {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px;
          border: 1px solid #cfe0f7;
          border-radius: 10px;
          background: #f3f7fc;
        }
        #menuMontajeSelectableBackdrop .mmsViewSwitch button {
          min-height: 28px;
          border: 0;
          border-radius: 7px;
          background: transparent;
          color: #415574;
          padding: 5px 10px;
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsViewSwitch button.isActive {
          background: #1267d8;
          color: #ffffff;
        }
        #menuMontajeSelectableBackdrop .mmsNotice {
          position: absolute !important;
          left: 324px;
          top: 16px;
          z-index: 10 !important;
          width: min(360px, calc(100% - 352px));
          min-height: 74px;
          border: 1px solid #bdd3ef;
          border-radius: 12px;
          background: #ffffff;
          box-shadow: 0 14px 34px rgba(15, 23, 42, .14);
          color: #071125;
          padding: 14px 16px 16px 68px;
          overflow: hidden;
        }
        #menuMontajeSelectableBackdrop .mmsNoticeMark {
          position: absolute;
          left: 18px;
          top: 18px;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          border: 2px solid #2fbf71;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #16834a;
          font-size: 11px;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsNoticeText {
          color: #071125;
          font-size: 13px;
          font-weight: 800;
          line-height: 1.35;
        }
        #menuMontajeSelectableBackdrop .mmsNoticeBar {
          position: absolute;
          left: 18px;
          right: 18px;
          bottom: 0;
          height: 3px;
          background: #8298b6;
          transform-origin: left center;
          animation: mmsNoticeTimer 3.6s linear forwards;
        }
        @keyframes mmsNoticeTimer {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        #menuMontajeSelectableBackdrop .mmsDataGrid,
        #menuMontajeSelectableBackdrop .mmsManualGrid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        #menuMontajeSelectableBackdrop .mmsManualGrid.twoCols {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          margin-top: 16px;
        }
        #menuMontajeSelectableBackdrop .mmsBuilderGrid {
          display: grid;
          grid-template-columns: minmax(320px, .78fr) minmax(480px, 1.22fr);
          gap: 18px;
          align-items: start;
        }
        #menuMontajeSelectableBackdrop .mmsField {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
        }
        #menuMontajeSelectableBackdrop .mmsField > span,
        #menuMontajeSelectableBackdrop .mmsQtyField > span {
          color: #10213a !important;
          font-size: 11px;
          font-weight: 900 !important;
          letter-spacing: .08em;
          text-transform: uppercase;
        }
        #menuMontajeSelectableBackdrop .mmsInlineControl,
        #menuMontajeSelectableBackdrop .mmsToolbar {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        #menuMontajeSelectableBackdrop .mmsToolbar {
          padding-bottom: 14px;
          border-bottom: 1px solid #e4ebf5;
          margin-bottom: 16px;
          flex-wrap: wrap;
        }
        #menuMontajeSelectableBackdrop .mmsToolbar > input {
          flex: 1 1 auto;
          min-width: 160px;
        }
        #menuMontajeSelectableBackdrop .mmsQtyField {
          width: 96px;
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        #menuMontajeSelectableBackdrop .mmsBtn {
          min-height: 40px;
          border-radius: 9px;
          border: 1px solid #c8d7eb;
          padding: 8px 13px;
          font-size: 13px;
          font-weight: 900;
          cursor: pointer;
          white-space: nowrap;
        }
        #menuMontajeSelectableBackdrop .mmsBtn:disabled {
          opacity: .52;
          cursor: not-allowed;
        }
        #menuMontajeSelectableBackdrop .mmsBtnSecondary {
          background: #f3f7fc;
          color: #24364f;
        }
        #menuMontajeSelectableBackdrop .mmsBtnPrimary {
          background: #1267d8;
          border-color: #1267d8;
          color: #ffffff;
        }
        #menuMontajeSelectableBackdrop .mmsBtnDanger {
          background: #fff1f1;
          border-color: #ffc6c6;
          color: #991b1b;
        }
        #menuMontajeSelectableBackdrop .mmsPendingSelection {
          margin: -4px 0 14px;
          min-height: 40px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          border: 1px solid #bdd3ef;
          border-radius: 10px;
          background: #edf4ff;
          padding: 9px 12px;
        }
        #menuMontajeSelectableBackdrop .mmsPendingSelection span {
          color: #415574;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: .08em;
          text-transform: uppercase;
        }
        #menuMontajeSelectableBackdrop .mmsPendingSelection strong {
          color: #075cca;
          font-size: 13px;
          font-weight: 900;
          text-align: right;
          overflow-wrap: anywhere;
        }
        #menuMontajeSelectableBackdrop .mmsOptionBoard {
          border: 1px solid #d7e2f1;
          border-radius: 12px;
          background: #f8fbff;
          padding: 16px;
        }
        #menuMontajeSelectableBackdrop .mmsBoardTitle {
          margin-bottom: 12px;
          color: #071125;
          font-size: 15px;
          font-weight: 900;
          text-transform: uppercase;
        }
        #menuMontajeSelectableBackdrop .mmsOptionGrid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 10px;
        }
        #menuMontajeSelectableBackdrop .mmsOptionBtn {
          min-height: 52px;
          border: 1px solid #d7e2f1;
          border-radius: 10px;
          background: #ffffff;
          color: #071125;
          padding: 10px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          font-size: 13px;
          font-weight: 800;
          text-align: left;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsOptionBtn.isSelected {
          border-color: #1267d8;
          background: #edf4ff;
          color: #075cca;
        }
        #menuMontajeSelectableBackdrop .mmsOptionBtn small {
          font-size: 11px;
          color: #075cca;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredList {
          margin-top: 16px;
          border: 1px solid #cfe8d6;
          border-radius: 12px;
          background: #f4fbf6;
          padding: 14px;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredRow {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 10px 12px;
          border-radius: 10px;
          background: #ffffff;
          border: 1px solid #dbeee1;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredRow + .mmsConfiguredRow {
          margin-top: 8px;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredRow.isActive {
          border-color: #16834a;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredRow strong,
        #menuMontajeSelectableBackdrop .mmsConfiguredRow span {
          display: block;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredRow strong {
          color: #14532d;
          font-size: 12px;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsConfiguredRow span {
          margin-top: 3px;
          color: #1f2937;
          font-size: 13px;
        }
        #menuMontajeSelectableBackdrop .mmsLiveComanda {
          margin-bottom: 16px;
          border: 1px solid #cfe0f7;
          border-radius: 12px;
          background: #f8fbff;
          padding: 14px;
        }
        #menuMontajeSelectableBackdrop .mmsActiveHint {
          min-height: 54px;
          display: flex;
          align-items: center;
          margin-bottom: 14px;
          border: 1px solid #bdd3ef;
          border-radius: 10px;
          background: #edf4ff;
          color: #071125;
          padding: 12px 14px;
          font-size: 12px;
          font-weight: 800;
          line-height: 1.35;
        }
        #menuMontajeSelectableBackdrop .mmsLiveCard {
          border: 1px solid #cfe0f7;
          border-radius: 10px;
          background: #ffffff;
          padding: 10px;
        }
        #menuMontajeSelectableBackdrop .mmsLiveCard + .mmsLiveCard {
          margin-top: 10px;
        }
        #menuMontajeSelectableBackdrop .mmsLiveCard.isActive {
          border-color: #1267d8;
          background: #edf4ff;
        }
        #menuMontajeSelectableBackdrop .mmsLiveHead {
          width: 100%;
          min-height: 36px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          border: 1px solid #bdd3ef;
          border-radius: 9px;
          background: #eef4fb;
          color: #415574;
          padding: 8px 10px;
          text-align: left;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsLiveHead span {
          color: #415574;
          font-size: 13px;
          font-weight: 900;
          min-width: 0;
          overflow-wrap: anywhere;
        }
        #menuMontajeSelectableBackdrop .mmsLiveHead strong {
          color: #075cca;
          font-size: 11px;
          font-weight: 900;
          white-space: nowrap;
        }
        #menuMontajeSelectableBackdrop .mmsLiveControls {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 10px;
          padding: 9px;
          border: 1px solid #bdd3ef;
          border-radius: 10px;
          background: #edf4ff;
        }
        #menuMontajeSelectableBackdrop .mmsPill,
        #menuMontajeSelectableBackdrop .mmsQtyControl {
          min-height: 34px;
          border: 1px solid #cfe0f7;
          border-radius: 999px;
          background: #ffffff;
          color: #10213a;
          padding: 7px 11px;
          font-size: 12px;
          font-weight: 900;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        #menuMontajeSelectableBackdrop .mmsQtyControl {
          min-width: 34px;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsTimeControl {
          min-height: 34px;
          border: 1px solid #cfe0f7;
          border-radius: 999px;
          background: #ffffff;
          color: #10213a;
          padding: 4px 9px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        #menuMontajeSelectableBackdrop .mmsTimeControl span {
          color: #10213a;
          font-size: 12px;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsTimeControl input {
          width: 92px !important;
          min-height: 26px !important;
          border: 0 !important;
          padding: 0 !important;
          background: transparent !important;
          font-size: 12px !important;
          font-weight: 900 !important;
        }
        #menuMontajeSelectableBackdrop .mmsQtyControl.danger {
          border-color: #ffc6c6;
          background: #fff1f1;
          color: #991b1b;
          border-radius: 9px;
        }
        #menuMontajeSelectableBackdrop .mmsLiveDetails {
          margin-top: 10px;
          border: 1px solid #d7e2f1;
          border-radius: 9px;
          background: #ffffff;
          padding: 9px 10px;
          color: #10213a;
          font-size: 12px;
          line-height: 1.5;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogLayer {
          position: fixed !important;
          inset: 0;
          z-index: 30 !important;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          background: rgba(15, 23, 42, .48);
        }
        #menuMontajeSelectableBackdrop .mmsCatalogModal {
          width: min(1120px, 96vw);
          max-height: 90vh;
          display: grid;
          grid-template-rows: auto minmax(0, 1fr) auto;
          border: 1px solid #bdd3ef;
          border-radius: 14px;
          background: #f5f7fc;
          box-shadow: 0 24px 70px rgba(15, 23, 42, .28);
          overflow: hidden;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogHeader,
        #menuMontajeSelectableBackdrop .mmsCatalogFooter {
          background: #ffffff;
          border-bottom: 1px solid #d7e2f1;
          padding: 16px 18px;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 18px;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogFooter {
          border-top: 1px solid #d7e2f1;
          border-bottom: 0;
          justify-content: flex-end;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogHeader h3 {
          margin: 0;
          color: #071125;
          font-size: 20px;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogHeader p {
          margin: 5px 0 0;
          color: #415574;
          font-size: 12px;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogClose {
          min-height: 38px;
          border: 1px solid #c8d7eb;
          border-radius: 9px;
          background: #eef5ff;
          color: #17233a;
          padding: 8px 14px;
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogBody {
          min-height: 0;
          overflow: auto;
          padding: 18px;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogForm {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
          margin-bottom: 16px;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogActions {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          flex-wrap: wrap;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogTableWrap {
          border: 1px solid #10213a;
          border-radius: 10px;
          background: #ffffff;
          overflow: auto;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogTableWrap table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogTableWrap th,
        #menuMontajeSelectableBackdrop .mmsCatalogTableWrap td {
          padding: 12px 10px;
          border-bottom: 1px solid #e4ebf5;
          text-align: left;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogTableWrap th {
          background: #e8f0fa;
          color: #071125;
          font-weight: 900;
          text-transform: uppercase;
        }
        #menuMontajeSelectableBackdrop .mmsCatalogRowActions {
          display: flex;
          align-items: center;
          gap: 10px;
          justify-content: flex-end;
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewLayer {
          position: fixed !important;
          inset: 0;
          z-index: 35 !important;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          background: rgba(15, 23, 42, .56);
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewModal {
          width: min(1120px, 96vw);
          height: min(860px, 92vh);
          display: grid;
          grid-template-rows: auto minmax(0, 1fr);
          border: 1px solid #bdd3ef;
          border-radius: 14px;
          background: #eef3fb;
          box-shadow: 0 24px 70px rgba(15, 23, 42, .3);
          overflow: hidden;
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewHeader {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          padding: 14px 16px;
          border-bottom: 1px solid #d7e2f1;
          background: #ffffff;
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewHeader h3 {
          margin: 0;
          color: #071125;
          font-size: 20px;
          font-weight: 900;
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewHeader p {
          margin: 5px 0 0;
          color: #415574;
          font-size: 12px;
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewActions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          flex-wrap: wrap;
        }
        #menuMontajeSelectableBackdrop .mmsPrintButton {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        #menuMontajeSelectableBackdrop .mmsPrintGlyph {
          width: 16px;
          height: 13px;
          display: inline-block;
          position: relative;
          border: 2px solid currentColor;
          border-radius: 3px;
        }
        #menuMontajeSelectableBackdrop .mmsPrintGlyph::before {
          content: "";
          position: absolute;
          left: 2px;
          right: 2px;
          top: -7px;
          height: 6px;
          border: 2px solid currentColor;
          border-bottom: 0;
          border-radius: 2px 2px 0 0;
          background: currentColor;
          opacity: .28;
        }
        #menuMontajeSelectableBackdrop .mmsPrintGlyph::after {
          content: "";
          position: absolute;
          left: 3px;
          right: 3px;
          bottom: -6px;
          height: 7px;
          border: 2px solid currentColor;
          border-radius: 2px;
          background: #ffffff;
        }
        #menuMontajeSelectableBackdrop .mmsPrintPreviewFrame {
          width: 100%;
          height: 100%;
          border: 0;
          background: #eef3fb;
        }
        #menuMontajeSelectableBackdrop .mmsRowActions {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        #menuMontajeSelectableBackdrop .mmsTextBtn {
          border: 0;
          background: transparent;
          color: #075cca;
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
          padding: 4px 0;
        }
        #menuMontajeSelectableBackdrop .mmsTextBtn.danger {
          color: #991b1b;
        }
        #menuMontajeSelectableBackdrop .mmsEmptyState {
          grid-column: 1 / -1;
          padding: 22px;
          text-align: center;
          color: #64748b;
          font-size: 13px;
        }
        #menuMontajeSelectableBackdrop textarea {
          min-height: 130px !important;
          resize: vertical;
          font-family: Consolas, "Courier New", monospace;
          line-height: 1.45;
        }
        #menuMontajeSelectableBackdrop .mmsActionFooter {
          min-height: 66px;
          padding: 12px 28px;
          border-top: 1px solid #d7e2f1;
          background: rgba(255,255,255,.98);
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
        }
        #menuMontajeSelectableBackdrop .mmsTableWrap {
          overflow: auto;
          border: 1px solid #d7e2f1;
          border-radius: 10px;
        }
        #menuMontajeSelectableBackdrop .mmsTableWrap table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        #menuMontajeSelectableBackdrop .mmsTableWrap th,
        #menuMontajeSelectableBackdrop .mmsTableWrap td {
          padding: 10px 12px;
          border-bottom: 1px solid #e4ebf5;
          text-align: left;
        }
        #menuMontajeSelectableBackdrop .mmsTableWrap th {
          background: #f3f7fc;
          color: #415574;
          font-weight: 900;
        }
        @media (max-width: 1100px) {
          #menuMontajeSelectableBackdrop .mmsShell {
            grid-template-columns: 1fr;
          }
          #menuMontajeSelectableBackdrop .mmsSidebar {
            display: none;
          }
          #menuMontajeSelectableBackdrop .mmsBuilderGrid,
          #menuMontajeSelectableBackdrop .mmsDataGrid,
          #menuMontajeSelectableBackdrop .mmsManualGrid,
          #menuMontajeSelectableBackdrop .mmsManualGrid.twoCols {
            grid-template-columns: 1fr;
          }
          #menuMontajeSelectableBackdrop .mmsToolbar {
            flex-wrap: wrap;
          }
          #menuMontajeSelectableBackdrop .mmsActionFooter {
            justify-content: stretch;
            flex-wrap: wrap;
          }
          #menuMontajeSelectableBackdrop .mmsActionFooter .mmsBtn {
            flex: 1 1 180px;
          }
        }

        /* Ajuste final del modo POS oscuro para limpiar barras laterales residuales */
        #menuMontajeSelectableBackdrop,
        #menuMontajeSelectableBackdrop .menuMontajeModal,
        #menuMontajeSelectableBackdrop .menuMontajeBody,
        #menuMontajeSelectableBackdrop .mmsReactPanel,
        #menuMontajeSelectableBackdrop .mmsShell {
          background: #060d1f !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel {
          padding-left: 0 !important;
          padding-right: 0 !important;
          display: block !important;
        }
        #menuMontajeSelectableBackdrop .mmsReactPanel::before,
        #menuMontajeSelectableBackdrop .mmsReactPanel::after {
          display: none !important;
          content: none !important;
          width: 0 !important;
          height: 0 !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
        #menuMontajeSelectableBackdrop .mmsShell {
          grid-template-columns: minmax(0, 1fr) !important;
        }
        #menuMontajeSelectableBackdrop .mmsSidebar,
        #menuMontajeSelectableBackdrop aside.mmsSidebar {
          display: none !important;
          visibility: hidden !important;
          width: 0 !important;
          min-width: 0 !important;
          max-width: 0 !important;
          padding: 0 !important;
          margin: 0 !important;
          border: 0 !important;
          overflow: hidden !important;
          position: absolute !important;
          left: -9999px !important;
        }
        #menuMontajeSelectableBackdrop .modalHeader {
          background: linear-gradient(180deg, rgba(15,23,42,.96), rgba(9,14,28,.92)) !important;
          border-bottom-color: rgba(148,163,184,.14) !important;
        }
        #menuMontajeSelectableBackdrop .modalTitle {
          color: #f8fafc !important;
        }
        #menuMontajeSelectableBackdrop .modalSubtitle {
          color: #94a3b8 !important;
        }
        
        .qp-close-btn {
          width: 36px !important;
          height: 36px !important;
          border-radius: 50% !important;
          border: none !important;
          background: transparent !important;
          color: #64748b !important;
          cursor: pointer !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          transition: all 0.2s ease !important;
          padding: 0 !important;
          box-shadow: none !important;
          outline: none !important;
        }
        .qp-close-btn:hover {
          background: rgba(239, 68, 68, 0.1) !important;
          color: #ef4444 !important;
        }
        .qp-close-btn:active {
          transform: scale(0.88) !important;
        }
        .qp-close-btn svg {
          transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1) !important;
          flex-shrink: 0;
        }
        .qp-close-btn:hover svg {
          transform: rotate(90deg) scale(1.15) !important;
        }
        
        .qp-switch-inline {
          display: flex !important;
          align-items: center !important;
          gap: 10px !important;
          background: #ffffff !important;
          border: 1px solid #cbd5e1 !important;
          padding: 8px 12px !important;
          border-radius: 10px !important;
          cursor: pointer !important;
          transition: all 0.2s ease !important;
          min-height: 40px !important;
          box-sizing: border-box !important;
          width: 100% !important;
        }
        .qp-switch-inline:hover {
          background: #f8fafc !important;
          border-color: #cbd5e1 !important;
        }
        .qp-switch-inline input[type="checkbox"] {
          appearance: none !important;
          -webkit-appearance: none !important;
          display: inline-block !important;
          width: 42px !important;
          height: 24px !important;
          min-width: 42px !important;
          max-width: 42px !important;
          min-height: 24px !important;
          max-height: 24px !important;
          border-radius: 999px !important;
          background: #cbd5e1 !important;
          position: relative !important;
          outline: none !important;
          cursor: pointer !important;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
          margin: 0 !important;
          flex-shrink: 0 !important;
          border: 1px solid #cbd5e1 !important;
          box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.05) !important;
          box-sizing: border-box !important;
          padding: 0 !important;
        }
        .qp-switch-inline input[type="checkbox"]:checked {
          background: #10b981 !important;
          border-color: #059669 !important;
        }
        .qp-switch-inline input[type="checkbox"]::after {
          content: '' !important;
          position: absolute !important;
          width: 18px !important;
          height: 18px !important;
          border-radius: 50% !important;
          top: 2px !important;
          left: 2px !important;
          background: white !important;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
          box-shadow: 0 2px 5px rgba(0, 0, 0, 0.15), 0 1px 1px rgba(0, 0, 0, 0.05) !important;
          border: 0.5px solid rgba(0, 0, 0, 0.04) !important;
          box-sizing: border-box !important;
        }
        .qp-switch-inline input[type="checkbox"]:checked::after {
          transform: translateX(20px) !important;
        }
        .qp-mobile-close-btn { display: none !important; }
        .qp-desktop-close-btn { display: flex !important; }
        .qp-mobile-tabs { display: none !important; }
        
        @media (max-width: 768px) {
          .qp-mobile-close-btn { display: flex !important; }
          .qp-desktop-close-btn { display: none !important; }
          
          .qp-main-grid {
            display: block !important;
          }
          .qp-mobile-hidden {
            display: none !important;
          }
          .qp-header {
            align-items: stretch !important;
            padding: 10px 14px !important;
            flex-direction: column !important;
            gap: 10px !important;
          }
          .qp-header-top-row {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            width: 100% !important;
            gap: 8px !important;
          }
          .qp-header-info {
            display: flex !important;
            align-items: center !important;
            gap: 10px !important;
            min-width: 0 !important;
            flex: 1 !important;
          }
          .qp-header-info img {
            height: 24px !important;
          }
          .qp-header-info .qp-badge-crumb {
            font-size: 8px !important;
          }
          .qp-header-info .qp-title {
            font-size: 16px !important;
          }
          .qp-header-info .qp-subtitle {
            font-size: 11px !important;
            white-space: normal !important;
            line-height: 1.2 !important;
          }
          .qp-header-controls {
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            align-items: flex-end !important;
            gap: 8px !important;
            width: 100% !important;
          }
          .qp-header-controls > div {
            width: 100% !important;
            min-width: 0 !important;
          }
          .qp-header-controls select,
          .qp-header-controls button {
            width: 100% !important;
            min-height: 34px !important;
          }
          .qp-header-selection-tools {
            grid-column: 1 / -1 !important;
            width: 100% !important;
          }
          .qp-header-selection-tools > div:last-child {
            display: flex !important;
            width: 100% !important;
            gap: 6px !important;
          }
          .qp-header-selection-tools button {
            width: auto !important;
            flex: 1 !important;
            min-height: 34px !important;
            justify-content: center !important;
          }
          .qp-mobile-tabs {
            display: flex !important;
            background: #e2e8f0 !important;
            padding: 3px !important;
            border-radius: 10px !important;
            margin-bottom: 12px !important;
            gap: 4px !important;
            position: sticky !important;
            top: 0 !important;
            z-index: 30 !important;
          }
          .qp-mobile-tab-btn {
            flex: 1 !important;
            padding: 8px 6px !important;
            border: none !important;
            border-radius: 8px !important;
            font-size: 11px !important;
            font-weight: 800 !important;
            cursor: pointer !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 4px !important;
            transition: all 0.15s ease !important;
            text-align: center !important;
          }
          .qp-mobile-tab-btn.active {
            background: #2563eb !important;
            color: #ffffff !important;
            box-shadow: 0 2px 6px rgba(37,99,235,0.3) !important;
          }
          .qp-mobile-tab-btn:not(.active) {
            background: transparent !important;
            color: #475569 !important;
          }
          #qp-root .qp-sticky-left-panel {
            position: static !important;
            max-height: none !important;
            overflow-y: visible !important;
            width: 100% !important;
          }
          .qp-right-table-panel {
            width: 100% !important;
          }
          .qp-cart-sticky-header {
            position: static !important;
            margin: 0 0 12px 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
          }
          .qp-cart-items-scroll {
            max-height: none !important;
            overflow: visible !important;
          }
          .qp-floating-footer {
            position: sticky !important;
            bottom: 0 !important;
            right: 0 !important;
            left: 0 !important;
            width: 100% !important;
            background: linear-gradient(180deg, rgba(255,255,255,0.96), rgba(248,250,252,0.98)) !important;
            border-top: 1px solid #cbd5e1 !important;
            padding: 8px 12px !important;
            padding-bottom: max(8px, env(safe-area-inset-bottom, 8px)) !important;
            pointer-events: auto !important;
            margin: 0 !important;
            box-shadow: 0 -4px 20px rgba(0,0,0,0.08) !important;
            z-index: 40 !important;
          }
          .qp-floating-footer-inner {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            gap: 8px !important;
            width: 100% !important;
          }
          .qp-floating-footer-inner button {
            width: 100% !important;
            justify-content: center !important;
            min-height: 40px !important;
            font-size: 12px !important;
            margin: 0 !important;
          }
          .qp-floating-footer-inner button:last-child {
            grid-column: span 2 !important;
            min-height: 48px !important;
            font-size: 14px !important;
            font-weight: 900 !important;
            border-radius: 10px !important;
            background: linear-gradient(135deg, #2563eb, #1d4ed8) !important;
            box-shadow: 0 8px 24px rgba(37,99,235,0.35) !important;
            position: relative !important;
            overflow: hidden !important;
            transition: transform 0.15s ease, box-shadow 0.15s ease !important;
          }
          .qp-floating-footer-inner button:last-child:active {
            transform: scale(0.97) !important;
            box-shadow: 0 4px 12px rgba(37,99,235,0.25) !important;
          }
          .qp-floating-footer-inner button:last-child::after {
            content: '' !important;
            position: absolute !important;
            top: -50% !important;
            left: -50% !important;
            width: 200% !important;
            height: 200% !important;
            background: radial-gradient(circle, rgba(255,255,255,0.15) 0%, transparent 60%) !important;
            opacity: 0 !important;
            animation: qpFabGlow 2.5s ease-in-out infinite !important;
            pointer-events: none !important;
          }
          #qp-body {
            padding: 10px 10px 90px 10px !important;
          }

          /* ─── Agregar servicio: dropdown como bottom sheet ─── */
          #qp-root .qp-search-drop {
            position: fixed !important;
            top: auto !important;
            bottom: 0 !important;
            left: 0 !important;
            right: 0 !important;
            width: 100vw !important;
            max-width: 100vw !important;
            max-height: 50vh !important;
            border-radius: 16px 16px 0 0 !important;
            border: none !important;
            border-top: 1px solid rgba(148,163,184,0.2) !important;
            background: #ffffff !important;
            box-shadow: 0 -8px 40px rgba(0,0,0,0.3) !important;
            z-index: 99999 !important;
            animation: bottomSheetIn 0.25s ease-out !important;
            padding: 12px 0 8px !important;
          }
          #qp-root .qp-search-drop::before {
            content: '' !important;
            display: block !important;
            width: 36px !important;
            height: 4px !important;
            border-radius: 999px !important;
            background: rgba(148,163,184,0.35) !important;
            margin: 0 auto 8px !important;
          }
          #qp-root .qp-search-drop > div {
            padding: 12px 16px !important;
            font-size: 14px !important;
            min-height: 48px !important;
            border-bottom: 1px solid rgba(148,163,184,0.08) !important;
          }

          /* ─── Agregar servicio: cantidad/fecha + botones en columna ─── */
          #qp-root .eyebrow + .section-title + div + div,
          #qp-root .eyebrow + .section-title + div + div + div {
            flex-direction: column !important;
          }
          #qp-root .eyebrow + .section-title + div + div > div {
            width: 100% !important;
          }
          #qp-root .eyebrow + .section-title + div + div + div button {
            width: 100% !important;
            min-height: 44px !important;
          }

          /* ─── Carrito: toolbar buttons apilados ─── */
          #qp-root .qp-toolbar {
            width: 100% !important;
          }
          #qp-root .qp-toolbar button {
            flex: 1 !important;
            min-height: 44px !important;
          }

          /* ─── Carrito: tabla scroll horizontal ─── */
          #qp-root .qp-tbl {
            min-width: 500px !important;
          }
          #qp-root .qp-tbl input[type="number"],
          #qp-root .qp-tbl input[type="text"],
          #qp-root .qp-tbl select {
            min-height: 36px !important;
            font-size: 12px !important;
          }

          /* ─── Descuento + totales en columna ─── */
          #qp-root .qp-totals {
            flex-direction: column !important;
            align-items: stretch !important;
          }
          #qp-root .qp-totals > div:first-child {
            width: 100% !important;
          }
          #qp-root .qp-totals > div:first-child > div {
            flex: 1 !important;
            min-width: 0 !important;
          }
          #qp-root .qp-totals > div:first-child select,
          #qp-root .qp-totals > div:first-child input {
            width: 100% !important;
          }
          #qp-root .qp-totals > div:last-child {
            width: 100% !important;
            text-align: left !important;
          }

          /* ─── Control financiero en columna ─── */
          #qp-root .qp-financial > div {
            flex-direction: column !important;
            align-items: flex-start !important;
          }
          #qp-root .qp-financial > div > div:last-child {
            width: 100% !important;
            text-align: left !important;
            flex-direction: row !important;
            flex-wrap: wrap !important;
            gap: 4px 16px !important;
          }
        }
        @keyframes qpFabGlow {
          0%, 100% { opacity: 0; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.2); }
        }
      `}</style>

      {/* ══════════ CONTENEDOR MÓVIL O ESCRITORIO ══════════ */}
      {isMobileView ? (
        <div className="quote-mobile-root">
          {/* 1. Header Superior Móvil */}
          <header className="quote-mobile-header">
            <div className="quote-mobile-header-top">
              <div className="quote-mobile-header-title-block">
                <span className="quote-mobile-brand-tag">
                  {quote.venue || 'EMS / RESERVAS / COTIZACIÓN'}
                </span>
                <h1 className="quote-mobile-main-title">Cotizar evento</h1>
                <div className="quote-mobile-subtitle">
                  {event?.name || quote.companyName || 'Nuevo Evento'} {quote.eventDate ? `• ${quote.eventDate}` : ''}
                </div>
              </div>
              <div className="quote-mobile-header-actions">
                <button
                  type="button"
                  className="qp-close-btn"
                  onClick={handleRequestClose}
                  aria-label="Cerrar"
                  style={{
                    width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36,
                    padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1',
                    color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* Fila Horizontal de Chips de Configuración Global */}
            <div className="quote-mobile-chips-bar">
              {/* Contrato */}
              <div className="quote-mobile-contract-group">
                {contractTemplates.map(tpl => {
                  const checked = quote.templateIds.includes(tpl.id);
                  return (
                    <button
                      type="button"
                      key={tpl.id}
                      className={`quote-mobile-contract-btn ${checked ? 'is-active' : ''}`}
                      onClick={() => setQuote(p => ({
                        ...p,
                        templateIds: checked ? [] : [tpl.id]
                      }))}
                    >
                      {checked && <Check size={11} strokeWidth={2.5} />}
                      <span>{tpl.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Moneda */}
              <select
                className="quote-mobile-pill-select"
                value={quote.currency || 'GTQ'}
                onChange={e => setQuote(p => ({ ...p, currency: e.target.value }))}
                title="Moneda de la cotización"
              >
                <option value="GTQ">Q (GTQ)</option>
                <option value="USD">$ (USD)</option>
              </select>

              {/* Versión */}
              <select
                className="quote-mobile-pill-select"
                value={quote.version}
                onChange={e => {
                  const selected = Number(e.target.value);
                  const vData = quote.versions?.find(v => Number(v.version) === selected);
                  if (vData) handleLoadVersion(vData);
                }}
                title="Versión de cotización"
              >
                {quote.versions?.length > 0 ? (
                  [...quote.versions]
                    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))
                    .map((v) => {
                      const vNum = Number(v.version || 1);
                      return <option key={vNum} value={vNum}>V{vNum}{vNum === Number(quote.version) ? ' (act.)' : ''}</option>;
                    })
                ) : (
                  <option value={quote.version || 1}>V{quote.version || 1}</option>
                )}
              </select>

              {/* Acciones Rápidas */}
              <button
                type="button"
                className="quote-mobile-header-pill-btn"
                onClick={() => setShowDocPanel(true)}
              >
                <Building2 size={12} strokeWidth={2} />
                <span>Datos</span>
              </button>

              {event?.id && (
                <button
                  type="button"
                  className="quote-mobile-header-pill-btn is-info"
                  onClick={() => {
                    const evDate = event?.date || event?.eventDateStart || new Date().toISOString().split('T')[0];
                    navigate(`/kanban?highlightEvento=${event.id}&date=${evDate.slice(0, 10)}`);
                  }}
                >
                  <FileText size={12} strokeWidth={2} />
                  <span>Informe</span>
                </button>
              )}

              <button
                type="button"
                className="quote-mobile-header-pill-btn"
                onClick={() => setShowJsonBackupModal(true)}
                title="Descargar o restaurar respaldo JSON"
              >
                <FileDown size={12} strokeWidth={2} />
                <span>JSON</span>
              </button>
            </div>
          </header>

          {/* Banner de recuperación de borrador offline (Móvil) */}
          {pendingDraft && (
            <div style={{
              background: '#eff6ff',
              borderBottom: '1px solid #bfdbfe',
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              zIndex: 999
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Save size={16} strokeWidth={2.2} color="#2563eb" />
                <div style={{ fontSize: 12, color: '#1e3a8a', fontWeight: 600 }}>
                  Borrador no guardado disponible ({(pendingDraft.items || []).length} servicios)
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Guardado el {formatDraftDate(pendingDraft.savedAt)}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={handleRestoreDraft}
                  style={{
                    flex: 1, padding: '7px 12px', background: '#2563eb', color: '#fff',
                    borderRadius: 6, border: 'none', fontWeight: 700, fontSize: 12, cursor: 'pointer'
                  }}
                >
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  style={{
                    padding: '7px 12px', background: '#fff', color: '#64748b',
                    borderRadius: 6, border: '1px solid #cbd5e1', fontWeight: 600, fontSize: 12, cursor: 'pointer'
                  }}
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {/* 2. Pestañas Ejecutivas Segmentadas */}
          <div className="quote-mobile-tabs-container">
            <div className="quote-mobile-tabs-bar">
              <button
                type="button"
                className={`quote-mobile-tab-btn ${mobileTab === 'agregar' ? 'is-active' : ''}`}
                onClick={() => setMobileTab('agregar')}
              >
                <Plus size={13} strokeWidth={2.4} />
                <span>Catálogo y Servicios</span>
              </button>
              <button
                type="button"
                className={`quote-mobile-tab-btn ${mobileTab === 'carrito' ? 'is-active' : ''}`}
                onClick={() => setMobileTab('carrito')}
              >
                <ShoppingCart size={13} strokeWidth={2} />
                <span>Carrito</span>
                <span className="quote-mobile-tab-badge">{quote.items?.length || 0}</span>
              </button>
            </div>
          </div>

          {/* 3. Contenedor de Scroll */}
          <div className="quote-mobile-scroll-body">
            {mobileTab === 'agregar' ? (
              <>
                {!quote.templateIds?.length ? (
                  <div className="quote-mobile-card" style={{ textAlign: 'center', padding: '32px 16px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#e8f1fb', color: '#0f4c81', margin: '0 auto 10px' }}>
                      <FileText size={22} strokeWidth={2} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>Selecciona un Contrato</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>Elige <strong>Jardines</strong> o <strong>ServiHosp</strong> en la barra superior para habilitar el catálogo de servicios.</div>
                  </div>
                ) : (
                  <>
                    {/* A. Catálogo de Servicios */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Catálogo</div>
                          <h2 className="quote-mobile-card-title">Agregar servicio</h2>
                        </div>
                      </div>

                      {/* Buscador de Servicio */}
                      <div className="quote-mobile-search-box">
                        <Search size={16} strokeWidth={2.2} color="#64748b" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                        <input
                          type="text"
                          className="quote-mobile-search-input"
                          placeholder="Buscar servicio en el catálogo..."
                          value={serviceSearch}
                          onChange={e => {
                            setServiceSearch(e.target.value);
                            if (selectedCatalogService && selectedCatalogService.name !== e.target.value) {
                              setSelectedCatalogService(null);
                            }
                          }}
                        />
                        {selectedCatalogService && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCatalogService(null);
                              setServiceSearch('');
                            }}
                            style={{
                              position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                              background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4
                            }}
                          >
                            <X size={14} strokeWidth={2.4} />
                          </button>
                        )}

                        {/* Desplegable de sugerencias */}
                        {filteredServices.length > 0 && (
                          <div style={{
                            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
                            background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: 10,
                            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.15)', zIndex: 100, maxHeight: 220, overflowY: 'auto'
                          }}>
                            {filteredServices.map(s => (
                              <div
                                key={s.id}
                                onMouseDown={e => {
                                  e.preventDefault();
                                  setSelectedCatalogService(s);
                                  setServiceSearch(s.name);
                                }}
                                style={{
                                  padding: '10px 12px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer',
                                  display: 'flex', flexDirection: 'column', gap: 2
                                }}
                              >
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{s.name}</div>
                                <div style={{ fontSize: 11, color: '#64748b', display: 'flex', justifyContent: 'space-between' }}>
                                  <span>{s.category || 'General'}</span>
                                  <strong style={{ color: '#0f4c81' }}>{moneyGT(s.price, quote.currency)}</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Cantidad y Fecha */}
                      <div className="quote-mobile-qty-date-grid">
                        <div className="quote-mobile-field-wrap">
                          <span className="quote-mobile-field-label">Cantidad</span>
                          <div className="quote-mobile-stepper-control">
                            <button
                              type="button"
                              className="quote-mobile-stepper-btn"
                              onClick={() => setServiceQty(prev => Math.max(1, (Number(prev) || 1) - 1))}
                            >
                              −
                            </button>
                            <input
                              type="number"
                              className="quote-mobile-stepper-val"
                              min="1"
                              value={serviceQty}
                              onChange={e => {
                                const val = e.target.value;
                                setServiceQty(val === '' ? '' : Math.max(1, parseInt(val) || 1));
                              }}
                            />
                            <button
                              type="button"
                              className="quote-mobile-stepper-btn"
                              onClick={() => setServiceQty(prev => (Number(prev) || 1) + 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="quote-mobile-field-wrap">
                          <span className="quote-mobile-field-label">Fecha Servicio</span>
                          <select
                            className="quote-mobile-select-date"
                            value={selectedServiceDate}
                            onChange={e => setSelectedServiceDate(e.target.value)}
                          >
                            {availableServiceDates.map(d => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Botones de acción del catálogo */}
                      <div className="quote-mobile-catalog-actions">
                        <button
                          type="button"
                          className="quote-mobile-btn-add-item"
                          disabled={!selectedCatalogService}
                          onClick={() => {
                            if (selectedCatalogService) {
                              addServiceItem(selectedCatalogService);
                              toast.success(`Agregado: ${selectedCatalogService.name}`);
                            }
                          }}
                        >
                          <Plus size={15} strokeWidth={2.4} />
                          <span>Agregar al carrito</span>
                        </button>
                        <button
                          type="button"
                          className="quote-mobile-btn-new-svc"
                          onClick={() => setShowCreateServiceModal(true)}
                        >
                          <span>Crear nuevo</span>
                        </button>
                      </div>
                    </div>

                    {/* B. Plantillas Rápidas */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Plantillas y Paquetes</div>
                          <h2 className="quote-mobile-card-title">Aplicar plantilla rápida</h2>
                        </div>
                      </div>

                      <select
                        id="quoteMobileTemplateSelect"
                        className="quote-mobile-template-select"
                        value={quote.templateId}
                        onChange={e => setQuote(p => ({ ...p, templateId: e.target.value }))}
                      >
                        <option value="">-- Selecciona un paquete o plantilla --</option>
                        {quickTemplates.map(t => (
                          <option key={t.id} value={t.id}>{t.name || t.nombre}</option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className="quote-mobile-btn-apply-tpl"
                        onClick={handleApplyTemplate}
                      >
                        <Sparkles size={14} strokeWidth={2.2} />
                        <span>Aplicar plantilla al evento</span>
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                {/* ── Pestaña 2: Carrito y Totales ── */}
                {quote.items.length === 0 ? (
                  <div className="quote-mobile-card" style={{ textAlign: 'center', padding: '36px 16px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 48, height: 48, borderRadius: 12, background: '#f1f5f9', color: '#94a3b8', margin: '0 auto 12px' }}>
                      <ShoppingCart size={24} strokeWidth={1.8} />
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>Tu carrito está vacío</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginBottom: 14 }}>Aún no has agregado ningún servicio a esta cotización.</div>
                    <button
                      type="button"
                      className="quote-mobile-btn-add-item"
                      onClick={() => setMobileTab('agregar')}
                      style={{ margin: '0 auto', minHeight: 40, padding: '0 20px' }}
                    >
                      <Plus size={14} strokeWidth={2.4} />
                      <span>Ir al catálogo a agregar servicios</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Lista de Servicios Agrupados por Fecha */}
                    {allCartDates.map(date => {
                      const norm = (s) => String(s || '').trim().slice(0, 10);
                      const fallbackDate = availableServiceDates[0] || norm(quote.eventDate) || 'sin-fecha';
                      const dayItems = quote.items.filter(item => (norm(item.serviceDate || item.date || item.eventDate) || fallbackDate) === date);
                      if (dayItems.length === 0) return null;
                      const daySubtotal = dayItems.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0);

                      return (
                        <div key={date} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div className="quote-mobile-date-group-header">
                            <span className="quote-mobile-date-group-title">
                              <Calendar size={13} strokeWidth={2} style={{ color: '#0f4c81' }} />
                              <span>{date}</span>
                              <span style={{ fontSize: 10, background: '#e2e8f0', color: '#475569', padding: '1px 6px', borderRadius: 4 }}>
                                {dayItems.length}
                              </span>
                            </span>
                            <span className="quote-mobile-date-group-subtotal">
                              {moneyGT(daySubtotal, quote.currency)}
                            </span>
                          </div>

                          {dayItems.map(item => {
                            const lineTotal = Number(item.qty || 0) * Number(item.price || 0);
                            const itemDate = norm(item.serviceDate || item.date || item.eventDate || date);

                            return (
                              <div key={item.rowId} className="quote-mobile-item-card">
                                <div className="quote-mobile-item-card-top">
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className="quote-mobile-item-name">{item.name}</div>
                                    <div className="quote-mobile-item-category">{item.category || 'Servicio'}</div>
                                  </div>
                                </div>

                                <div className="quote-mobile-item-card-mid">
                                  {/* Stepper Táctil */}
                                  <div className="quote-mobile-stepper-control" style={{ width: 110, height: 34 }}>
                                    <button
                                      type="button"
                                      className="quote-mobile-stepper-btn"
                                      style={{ width: 32, height: 34, minHeight: 34 }}
                                      onClick={() => handleStepItemQty(item.rowId, -1)}
                                    >
                                      −
                                    </button>
                                    <span style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                                      {item.qty}
                                    </span>
                                    <button
                                      type="button"
                                      className="quote-mobile-stepper-btn"
                                      style={{ width: 32, height: 34, minHeight: 34 }}
                                      onClick={() => handleStepItemQty(item.rowId, 1)}
                                    >
                                      +
                                    </button>
                                  </div>

                                  <div className="quote-mobile-item-price-block" style={{ textAlign: 'right' }}>
                                    <span className="quote-mobile-item-unit-price">{moneyGT(item.price, quote.currency)} c/u</span>
                                    <span className="quote-mobile-item-total">{moneyGT(lineTotal, quote.currency)}</span>
                                  </div>
                                </div>

                                <div className="quote-mobile-item-card-bot">
                                  {availableServiceDates.length > 1 ? (
                                    <select
                                      className="quote-mobile-item-date-select"
                                      value={itemDate}
                                      onChange={e => {
                                        const newDate = e.target.value;
                                        setQuote(p => ({
                                          ...p,
                                          items: p.items.map(i => i.rowId === item.rowId ? { ...i, serviceDate: newDate } : i)
                                        }));
                                      }}
                                    >
                                      {availableServiceDates.map(d => (
                                        <option key={d} value={d}>{d}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Fecha: {itemDate}</span>
                                  )}

                                  <button
                                    type="button"
                                    className="quote-mobile-btn-trash"
                                    title="Eliminar servicio"
                                    onClick={() => removeServiceItem(item.rowId)}
                                  >
                                    <Trash2 size={14} strokeWidth={2.2} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    {/* Tarjeta de Descuentos */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Descuento Comercial</div>
                          <h2 className="quote-mobile-card-title">Aplicar descuento</h2>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <select
                          className="quote-mobile-select-date"
                          value={String(quote.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT'}
                          onChange={e => setQuote(p => ({ ...p, discountType: e.target.value }))}
                        >
                          <option value="AMOUNT">Monto Fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                          <option value="PERCENT">Porcentaje (%)</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step={quote.discountType === 'PERCENT' ? '1' : '10'}
                          className="quote-mobile-search-input"
                          style={{ padding: '0 12px', height: 38, minHeight: 38 }}
                          value={quote.discountValue}
                          onChange={e => setQuote(p => ({ ...p, discountValue: Math.max(0, parseFloat(e.target.value) || 0) }))}
                          placeholder={quote.discountType === 'PERCENT' ? 'Ej. 10%' : 'Ej. 500'}
                        />
                      </div>
                      {totals.discountAmount > 0 && (
                        <div style={{ fontSize: 12, color: '#0f4c81', fontWeight: 700, textAlign: 'right' }}>
                          Descuento aplicado: −{moneyGT(totals.discountAmount, quote.currency)}
                        </div>
                      )}
                      {totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved && (
                        <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fef3c7', padding: '6px 10px', borderRadius: 6, lineHeight: '1.4' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span>Descuento propuesto:</span>
                            <span>−{moneyGT(totals.proposedDiscountAmount, quote.currency)}</span>
                          </div>
                          <div style={{ fontSize: 10, color: '#92400e', marginTop: 2 }}>
                            {totals.discountPendingNotice}
                          </div>
                        </div>
                      )}
                      <QuoteDiscountAuthControl
                        quote={quote}
                        setQuote={setQuote}
                        discountAuth={discountAuth}
                        setDiscountAuth={setDiscountAuth}
                        totals={totals}
                        event={event}
                        curUser={authService.getCurrentUser()}
                        authLoading={authLoading}
                        setAuthLoading={setAuthLoading}
                        isMobile={true}
                      />
                    </div>

                    {/* Tarjeta de Propinas */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Personal de Servicio</div>
                          <h2 className="quote-mobile-card-title">Propina sugerida</h2>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="quote-mobile-tag"
                            style={{ cursor: 'pointer', background: '#f0f9ff', color: '#0284c7', border: '1px solid #bae6fd', fontWeight: 700 }}
                            onClick={() => setQuote(p => ({ ...p, tipType: 'PERCENT', tipValue: tipConfig.defaultPercent || 10 }))}
                          >
                            {tipConfig.defaultPercent || 10}% Sugerido
                          </button>
                          {quote.tipValue > 0 && (
                            <button
                              type="button"
                              className="quote-mobile-tag"
                              style={{ cursor: 'pointer', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontWeight: 700 }}
                              onClick={() => setQuote(p => ({ ...p, tipValue: 0 }))}
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <select
                          className="quote-mobile-select-date"
                          value={quote.tipType}
                          onChange={e => setQuote(p => ({ ...p, tipType: e.target.value }))}
                        >
                          <option value="PERCENT">Porcentaje (%)</option>
                          <option value="AMOUNT">Monto Fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step={quote.tipType === 'PERCENT' ? '1' : '10'}
                          className="quote-mobile-search-input"
                          style={{ padding: '0 12px', height: 38, minHeight: 38 }}
                          value={quote.tipValue}
                          onChange={e => setQuote(p => ({ ...p, tipValue: Math.max(0, parseFloat(e.target.value) || 0) }))}
                          placeholder={quote.tipType === 'PERCENT' ? 'Ej. 10%' : 'Ej. 200'}
                        />
                      </div>
                      {totals.tipAmount > 0 && (
                        <div style={{ fontSize: 12, color: '#0284c7', fontWeight: 700, textAlign: 'right', marginTop: 4 }}>
                          Propina calculada: +{moneyGT(totals.tipAmount, quote.currency)}
                        </div>
                      )}
                    </div>

                    {/* Tarjeta de Resumen Financiero */}
                    <div className="quote-mobile-card">
                      <div className="quote-mobile-card-header">
                        <div>
                          <div className="quote-mobile-card-eyebrow">Control Financiero</div>
                          <h2 className="quote-mobile-card-title">Resumen de liquidación</h2>
                        </div>
                      </div>

                      <div className="quote-mobile-summary-row">
                        <span>Subtotal de servicios:</span>
                        <strong>{moneyGT(totals.subtotal, quote.currency)}</strong>
                      </div>
                      {totals.discountAmount > 0 && (
                        <div className="quote-mobile-summary-row" style={{ color: '#dc2626' }}>
                          <span>Descuento aplicado:</span>
                          <strong>−{moneyGT(totals.discountAmount, quote.currency)}</strong>
                        </div>
                      )}
                      {totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved && (
                        <div className="quote-mobile-summary-row" style={{ color: '#d97706', flexDirection: 'column', alignItems: 'flex-start', gap: 2, background: '#fffbeb', padding: '6px 8px', borderRadius: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontWeight: 700 }}>
                            <span>Descuento propuesto:</span>
                            <span>−{moneyGT(totals.proposedDiscountAmount, quote.currency)}</span>
                          </div>
                          <span style={{ fontSize: 10, color: '#92400e', fontWeight: 500 }}>
                            {totals.discountPendingNotice}
                          </span>
                        </div>
                      )}
                      {totals.tipAmount > 0 && (
                        <div className="quote-mobile-summary-row" style={{ color: '#0284c7' }}>
                          <span>Propina ({quote.tipType === 'PERCENT' ? `${Number(quote.tipValue).toFixed(0)}%` : 'fija'}):</span>
                          <strong>+{moneyGT(totals.tipAmount, quote.currency)}</strong>
                        </div>
                      )}
                      <div className="quote-mobile-summary-row is-total">
                        <span>Total de la Cotización:</span>
                        <strong style={{ color: '#0f4c81' }}>{moneyGT(totals.total, quote.currency)}</strong>
                      </div>
                      <div className="quote-mobile-summary-row">
                        <span>Anticipos / Abonos recibidos:</span>
                        <strong style={{ color: '#166534' }}>{moneyGT(abonosTotal, quote.currency)}</strong>
                      </div>
                      <div className="quote-mobile-summary-row is-balance">
                        <span>Saldo Pendiente por Cobrar:</span>
                        <strong style={{ fontSize: 16 }}>{moneyGT(saldoPendiente, quote.currency)}</strong>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {/* 4. Barra Inferior Fija de Alto Impacto (Sticky Bottom) */}
          <div className="quote-mobile-bottom-bar">
            {/* Resumen Financiero en Vivo */}
            <div className="quote-mobile-bottom-financial-summary">
              <div className="quote-mobile-bottom-total-col">
                <span className="quote-mobile-bottom-total-label">Total Cotización</span>
                <span className="quote-mobile-bottom-total-val">{moneyGT(totals.total, quote.currency)}</span>
              </div>
              <div className="quote-mobile-bottom-balance-col">
                <span className="quote-mobile-bottom-balance-label">Saldo Pendiente</span>
                <span className="quote-mobile-bottom-balance-val">{moneyGT(saldoPendiente, quote.currency)}</span>
              </div>
            </div>

            {/* Fila del Botón Principal */}
            <div className="quote-mobile-bottom-main-row">
              <button
                type="button"
                className="quote-mobile-btn-save-cta"
                onClick={handleSaveQuote}
                disabled={saving}
              >
                <Save size={17} strokeWidth={2.4} />
                <span>{saving ? 'Guardando cotización...' : 'Guardar Cotización'}</span>
              </button>
            </div>

            {/* Fila Secundaria de Píldoras */}
            <div className="quote-mobile-bottom-sub-row">
              <button
                type="button"
                className="quote-mobile-sub-pill-btn is-advances"
                onClick={handleOpenAdvances}
              >
                <CreditCard size={13} strokeWidth={2.2} />
                <span>Anticipos ({quote.advances?.length || 0})</span>
              </button>
              <button
                type="button"
                className="quote-mobile-sub-pill-btn"
                onClick={handleReimprimir}
              >
                <Printer size={13} strokeWidth={2.2} />
                <span>Imprimir</span>
              </button>
              <button
                type="button"
                className="quote-mobile-sub-pill-btn"
                onClick={() => setShowDocPanel(true)}
              >
                <Building2 size={13} strokeWidth={2.2} />
                <span>Datos Empresa</span>
              </button>
            </div>
          </div>

          {/* Modal Móvil: Datos de la Empresa / Titular */}
          {showDocPanel && (
            <div className="quote-mobile-modal-overlay">
              <header className="quote-mobile-modal-header">
                <div className="quote-mobile-modal-title-block">
                  <span className="quote-mobile-brand-tag">Empresa y Titular</span>
                  <h2 className="quote-mobile-modal-title">
                    <Building2 size={18} strokeWidth={2.2} style={{ color: '#0f4c81' }} />
                    <span>Datos de la Empresa</span>
                  </h2>
                  <span className="quote-mobile-modal-subtitle">
                    {quote.companyName || 'Selecciona o registra una empresa'}
                  </span>
                </div>
                <button
                  type="button"
                  className="qp-close-btn"
                  onClick={() => setShowDocPanel(false)}
                  style={{ width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36, padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
              </header>

              <div className="quote-mobile-modal-body">
                {/* Tarjeta 1: Institución / Empresa */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Catálogo de Empresas</div>
                      <h3 className="quote-mobile-card-title">Institución / Organización</h3>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {selectedQuoteCompany && (
                        <button
                          type="button"
                          className="quote-mobile-header-pill-btn"
                          style={{ height: 32, minHeight: 32 }}
                          onClick={() => openEditCompanyModal(selectedQuoteCompany)}
                        >
                          <Pencil size={12} strokeWidth={2} />
                          <span>Editar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="quote-mobile-header-pill-btn"
                        style={{ height: 32, minHeight: 32, background: '#0f4c81', color: '#ffffff', borderColor: '#0b3b64' }}
                        onClick={() => openCreateCompanyModal()}
                      >
                        <Plus size={12} strokeWidth={2.2} />
                        <span>Nueva</span>
                      </button>
                    </div>
                  </div>

                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42, paddingLeft: 12, paddingRight: companySearchQuery ? 68 : 38 }}
                      value={companySearchQuery}
                      onChange={e => {
                        setCompanySearchQuery(e.target.value);
                        if (showCompanyResults) setShowCompanyResults(false);
                      }}
                      onKeyDown={handleCompanySearchKeyDown}
                      placeholder="Buscar empresa (Presiona Enter)..."
                    />
                    <div style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      {companySearchQuery && (
                        <button
                          type="button"
                          onClick={handleClearCompanySearch}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#94a3b8',
                            cursor: 'pointer',
                            padding: 4,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '50%'
                          }}
                          title="Limpiar búsqueda"
                        >
                          <X size={15} strokeWidth={2.4} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => executeCompanySearch()}
                        style={{
                          background: '#0f4c81',
                          border: 'none',
                          color: '#ffffff',
                          cursor: 'pointer',
                          padding: '6px 8px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 6
                        }}
                        title="Buscar en catálogo (Enter)"
                      >
                        <Search size={14} strokeWidth={2.5} />
                      </button>
                    </div>
                    {showCompanyResults && companySearchSubmitted.trim() && (
                      <div className="quote-mobile-company-drop">
                        {filteredCompanies.map(c => (
                          <div
                            key={c.id}
                            className="quote-mobile-company-drop-item"
                            onClick={() => {
                              handleCompanySelect(c);
                            }}
                          >
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>{c.name}</span>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{c.owner ? `Encargado: ${c.owner}` : 'Sin encargado'} {c.nit ? `• NIT: ${c.nit}` : ''}</span>
                          </div>
                        ))}
                        {filteredCompanies.length === 0 && (
                          <div style={{ padding: '10px 14px', fontSize: 12, color: '#64748b' }}>
                            No se encontraron empresas con "{companySearchSubmitted.trim()}"
                          </div>
                        )}
                        <div
                          className="quote-mobile-company-drop-item"
                          style={{ color: '#0f4c81', fontWeight: 800, background: '#e8f1fb' }}
                          onClick={() => {
                            setShowCompanyResults(false);
                            openCreateCompanyModal();
                          }}
                        >
                          + Registrar nueva empresa "{companySearchSubmitted.trim()}"
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedQuoteCompany ? (
                    <div style={{ fontSize: 12, color: '#166534', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f0fdf4', padding: '6px 10px', borderRadius: 6, border: '1px solid #bbf7d0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Check size={14} strokeWidth={2.5} />
                        <span>Vinculada: <strong>{selectedQuoteCompany.name}</strong></span>
                      </div>
                      <button
                        type="button"
                        onClick={handleUnlinkCompany}
                        style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: '2px 4px' }}
                        title="Desvincular institución de esta cotización"
                      >
                        Desvincular
                      </button>
                    </div>
                  ) : quote.companyName ? (
                    <div style={{ fontSize: 12, color: '#b45309', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fffbeb', padding: '6px 10px', borderRadius: 6, border: '1px solid #fde68a' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <AlertTriangle size={14} strokeWidth={2.2} />
                        <span>Asignada: <strong>{quote.companyName}</strong> (No en catálogo)</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleUnlinkCompany}
                        style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: '2px 4px' }}
                        title="Desvincular institución de esta cotización"
                      >
                        Desvincular
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Tarjeta 2: Contacto y Encargado */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Contacto Principal</div>
                      <h3 className="quote-mobile-card-title">Encargado de la Empresa</h3>
                    </div>
                  </div>

                  {selectedQuoteCompany && Array.isArray(selectedQuoteCompany.managers) && selectedQuoteCompany.managers.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Seleccionar de catálogo</span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickManagerDraft({ name: '', phone: '', email: '', address: '' });
                            setShowQuickManagerModal(true);
                          }}
                          style={{ background: 'none', border: 'none', color: '#0f4c81', fontSize: 11, fontWeight: 800, cursor: 'pointer', padding: 0 }}
                        >
                          + Agregar contacto
                        </button>
                      </div>
                      <select
                        className="quote-mobile-pill-select"
                        style={{ width: '100%', height: 40, minHeight: 40, fontSize: 13 }}
                        value={
                          selectedQuoteCompany.managers.some(m => String(m.id || '') === String(quote.managerId || ''))
                            ? String(quote.managerId)
                            : selectedQuoteCompany.managers.some(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
                            ? (selectedQuoteCompany.managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())?.id || '')
                            : (quote.contact ? '__current_custom__' : (selectedQuoteCompany.managers[0]?.id || ''))
                        }
                        onChange={e => {
                          if (e.target.value === '__current_custom__') return;
                          applyCompanyManager(selectedQuoteCompany, e.target.value);
                        }}
                      >
                        {quote.contact && !selectedQuoteCompany.managers.some(m => String(m.name || '').trim().toLowerCase() === String(quote.contact).trim().toLowerCase()) && (
                          <option value="__current_custom__">👤 {quote.contact} (Contacto asignado)</option>
                        )}
                        {selectedQuoteCompany.managers.map(manager => (
                          <option key={manager.id || manager.name} value={manager.id || manager.name}>
                            {manager.name} {manager.phone ? `(${manager.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Nombre del Contacto</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={quote.contact || ''}
                      onChange={e => {
                        const val = e.target.value;
                        setQuote(p => ({ ...p, contact: val, managerName: val }));
                      }}
                      placeholder="Ej: Lic. Mario Estrada"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Teléfono</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.phone || ''}
                        onChange={e => setQuote(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                        placeholder="Ej: 55554444"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Correo</span>
                      <input
                        type="email"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.email || ''}
                        onChange={e => setQuote(p => ({ ...p, email: e.target.value }))}
                        placeholder="correo@empresa.com"
                      />
                    </div>
                  </div>
                </div>

                {/* Tarjeta 3: Facturación Fiscal */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Datos Fiscales</div>
                      <h3 className="quote-mobile-card-title">Facturación</h3>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Facturar A (Razón Social)</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={quote.billTo || ''}
                      onChange={e => setQuote(p => ({ ...p, billTo: e.target.value }))}
                      placeholder="Nombre o razón social para factura"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>NIT</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.nit || ''}
                        onChange={e => setQuote(p => ({ ...p, nit: e.target.value }))}
                        placeholder="NIT o CF"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Dirección Fiscal</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.address || ''}
                        onChange={e => setQuote(p => ({ ...p, address: e.target.value }))}
                        placeholder="Ciudad o dirección"
                      />
                    </div>
                  </div>
                </div>

                {/* Tarjeta 4: Detalles del Evento */}
                <div className="quote-mobile-card">
                  <div className="quote-mobile-card-header">
                    <div>
                      <div className="quote-mobile-card-eyebrow">Parámetros</div>
                      <h3 className="quote-mobile-card-title">Detalles del Evento</h3>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Tipo de Evento</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40, background: '#f1f5f9', cursor: 'not-allowed' }}
                        value={quote.eventType || 'Social'}
                        readOnly
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Salón / Espacio</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.venue || ''}
                        onChange={e => setQuote(p => ({ ...p, venue: e.target.value }))}
                        placeholder="Salón asignado"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Comensales (PAX)</span>
                      <input
                        type="number"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.people || ''}
                        onChange={e => setQuote(p => ({ ...p, people: e.target.value.replace(/\D/g, '') }))}
                        placeholder="Ej: 150"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>No. Folio</span>
                      <input
                        type="text"
                        className="quote-mobile-search-input"
                        style={{ height: 40, minHeight: 40 }}
                        value={quote.folio || ''}
                        onChange={e => setQuote(p => ({ ...p, folio: e.target.value }))}
                        placeholder="Ej: FOL-001"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Observaciones de la Cotización</span>
                    <textarea
                      className="quote-mobile-search-input"
                      style={{ height: 60, minHeight: 60, padding: '8px 12px' }}
                      value={quote.notes || ''}
                      onChange={e => setQuote(p => ({ ...p, notes: e.target.value }))}
                      placeholder="Notas especiales, requerimientos del cliente..."
                    />
                  </div>
                </div>
              </div>

              <footer className="quote-mobile-modal-footer">
                <button
                  type="button"
                  className="quote-mobile-btn-save-cta"
                  onClick={() => setShowDocPanel(false)}
                >
                  <Check size={18} strokeWidth={2.4} />
                  <span>Aplicar y Guardar Datos</span>
                </button>
              </footer>
            </div>
          )}
        </div>
      ) : (
      <div
        id="qp-root"
        style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          zIndex: 999999,
          display: 'flex',
          flexDirection: 'column',
          background: '#f1f5f9',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >

        {/* ── HEADER ── */}
        <div className="qp-header" style={{
          flexShrink: 0,
          background: '#ffffff',
          borderBottom: '1px solid #cbd5e1',
          padding: '12px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          zIndex: 1000
        }}>
          {/* Info Evento (Fila Superior en Móvil / Izquierda en Desktop) */}
          <div className="qp-header-top-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minWidth: 0, flex: 1, gap: 12 }}>
            <div className="qp-header-info" style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
              <img src="/Oficial_JDL_acua.png" alt="Logo" style={{ height: 28, width: 'auto', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="qp-badge-crumb" style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 2 }}>
                  EMS / Reservas / Cotización
                </div>
                <div className="qp-title" style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
                  Cotizar evento
                </div>
                <div className="qp-subtitle" style={{ fontSize: 12, color: '#475569', fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={`${event?.name || 'Nuevo Evento'} — ${quote.venue || '(sin salón)'} — ${quote.eventDate || '---'}`}>
                  {event?.name || 'Nuevo Evento'} — {quote.venue || '(sin salón)'} — {quote.eventDate || '---'}{quote.schedule ? ` — ${quote.schedule}` : ''}
                </div>
              </div>
            </div>

            {/* Botón cerrar exclusivo para móvil */}
            <button className="qp-close-btn qp-mobile-close-btn" style={{ padding: 6, flexShrink: 0 }} onClick={handleRequestClose} aria-label="Cerrar">
              <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="18" height="18">
                <path d="M4 4l10 10M14 4l-10 10" />
              </svg>
            </button>
          </div>

          {/* Controles (Versión, Contrato, Moneda, Acciones) */}
          <div className="qp-header-controls" style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexShrink: 0, flexWrap: 'wrap' }}>
            {/* Versión */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px', whiteSpace: 'nowrap' }}>Versión</div>
              <select 
                style={{ 
                  padding: '6px 10px', 
                  borderRadius: '6px', 
                  border: '1px solid #cbd5e1', 
                  fontSize: '12px', 
                  fontWeight: 600,
                  color: '#0f172a',
                  background: '#ffffff',
                  width: 110, 
                  height: 32,
                  outline: 'none',
                  boxSizing: 'border-box'
                }} 
                value={quote.version} 
                onChange={e => {
                  const selected = Number(e.target.value);
                  const vData = quote.versions?.find(v => Number(v.version) === selected);
                  if (vData) handleLoadVersion(vData);
                }}
              >
                {quote.versions?.length > 0 ? (
                  [...quote.versions]
                    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))
                    .map((v) => {
                      const vNum = Number(v.version || 1);
                      return <option key={vNum} value={vNum}>V{vNum}{vNum === Number(quote.version) ? ' (actual)' : ''}</option>;
                    })
                ) : (
                  <option value={quote.version || 1}>V{quote.version || 1} (actual)</option>
                )}
              </select>
            </div>

            {/* Plantillas */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px', whiteSpace: 'nowrap' }}>Contrato</div>
              <div style={{ display: 'flex', gap: 4 }}>
                {contractTemplates.map(tpl => {
                  const checked = quote.templateIds.includes(tpl.id);
                  return (
                    <button
                      type="button"
                      key={tpl.id}
                      onClick={() => setQuote(p => ({
                        ...p,
                        templateIds: checked ? [] : [tpl.id]
                      }))}
                      style={{
                        padding: '0 10px', borderRadius: 6, cursor: 'pointer', userSelect: 'none', height: 32,
                        border: `1.5px solid ${checked ? '#16a34a' : '#cbd5e1'}`,
                        background: checked ? '#f0fdf4' : '#ffffff',
                        color: checked ? '#166534' : '#334155',
                        transition: 'all 0.12s', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                        boxShadow: checked ? '0 0 0 1px #16a34a' : 'none',
                        boxSizing: 'border-box',
                        fontWeight: 700, fontSize: 11
                      }}
                    >
                      {checked && <Check size={13} strokeWidth={2.5} />}
                      <span>{tpl.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Moneda */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px', whiteSpace: 'nowrap' }}>Moneda</div>
              <select 
                style={{ 
                  padding: '6px 10px', 
                  borderRadius: '6px', 
                  border: '1px solid #cbd5e1', 
                  fontSize: '12px', 
                  fontWeight: 600,
                  color: '#0f172a',
                  background: '#ffffff',
                  width: 120, 
                  height: 32,
                  outline: 'none',
                  boxSizing: 'border-box'
                }} 
                value={quote.currency || 'GTQ'} 
                onChange={e => setQuote(p => ({ ...p, currency: e.target.value }))}
              >
                <option value="GTQ">Quetzales (Q)</option>
                <option value="USD">Dólares ($)</option>
              </select>
              {quote.currency === 'USD' && (
                <div style={{ fontSize: 9.5, color: '#0369a1', background: '#f0f9ff', padding: '1px 6px', borderRadius: 4, border: '1px solid #bae6fd', fontWeight: 700, display: 'inline-block', whiteSpace: 'nowrap' }}>
                  TC Q {Number(exchangeRateValue || 7.75).toFixed(2)}{exchangeRateDate ? ` (${String(exchangeRateDate).slice(8,10)}/${String(exchangeRateDate).slice(5,7)}/${String(exchangeRateDate).slice(0,4)})` : ''}
                </div>
              )}
            </div>

            {/* Acciones */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: 'transparent', userSelect: 'none' }}>&nbsp;</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button 
                  className="qp-btn" 
                  type="button" 
                  style={{ 
                    height: 32, 
                    padding: '0 12px', 
                    fontSize: 12, 
                    fontWeight: 700,
                    background: showDocPanel ? '#3b82f6' : undefined,
                    color: showDocPanel ? '#ffffff' : undefined,
                    borderColor: showDocPanel ? '#2563eb' : undefined,
                    boxSizing: 'border-box',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }} 
                  onClick={() => setShowDocPanel(p => !p)}
                >
                  <Building2 size={13} strokeWidth={2} />
                  <span>Datos empresa</span>
                </button>
                {event?.id && (
                  <button 
                    className="qp-btn" 
                    type="button" 
                    style={{ 
                      height: 32, 
                      padding: '0 12px', 
                      fontSize: 12, 
                      fontWeight: 700,
                      background: '#10b981',
                      color: '#ffffff',
                      borderColor: '#059669',
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }} 
                    onClick={() => {
                      const evDate = event?.date || event?.eventDateStart || new Date().toISOString().split('T')[0];
                      navigate(`/kanban?highlightEvento=${event.id}&date=${evDate.slice(0, 10)}`);
                    }}
                  >
                    <FileText size={13} strokeWidth={2} />
                    <span>Informe</span>
                  </button>
                )}
                <button
                  className="qp-btn"
                  type="button"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    fontSize: 12,
                    fontWeight: 700,
                    boxSizing: 'border-box',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                  onClick={() => setShowJsonBackupModal(true)}
                  title="Descargar o restaurar respaldo JSON"
                >
                  <FileDown size={13} strokeWidth={2} />
                  <span>Respaldo JSON</span>
                </button>
              </div>
            </div>

            {/* Botón cerrar exclusivo para desktop */}
            <button className="qp-close-btn qp-desktop-close-btn" style={{ marginLeft: 8, padding: 6, alignSelf: 'center' }} onClick={handleRequestClose} aria-label="Cerrar">
              <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="18" height="18">
                <path d="M4 4l10 10M14 4l-10 10" />
              </svg>
            </button>
          </div>
        </div>

        {/* ── BANNER DE RECUPERACIÓN DE BORRADOR (DESKTOP) ── */}
        {pendingDraft && (
          <div style={{
            background: 'linear-gradient(90deg, #eff6ff 0%, #f0fdf4 100%)',
            borderBottom: '1px solid #bfdbfe',
            padding: '10px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            zIndex: 999
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: '#dbeafe', display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#2563eb', flexShrink: 0
              }}>
                <Save size={16} strokeWidth={2.2} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1e3a8a' }}>
                  Borrador no guardado disponible ({(pendingDraft.items || []).length} servicio{(pendingDraft.items || []).length === 1 ? '' : 's'})
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>
                  Guardado localmente el {formatDraftDate(pendingDraft.savedAt)}. ¿Deseas restaurar estos cambios al carrito?
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={handleRestoreDraft}
                style={{
                  background: '#2563eb', color: '#ffffff',
                  border: 'none', borderRadius: '6px',
                  padding: '7px 16px', fontSize: '12px', fontWeight: 700,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                  boxShadow: '0 1px 3px rgba(37,99,235,0.2)'
                }}
              >
                <Check size={14} strokeWidth={2.5} />
                <span>Restaurar borrador</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                style={{
                  background: '#ffffff', color: '#64748b',
                  border: '1px solid #cbd5e1', borderRadius: '6px',
                  padding: '7px 14px', fontSize: '12px', fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* ── Panel datos empresa (modal) ── */}
        {showDocPanel && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }} onClick={() => setShowDocPanel(false)}>
            <div 
              style={{
                width: '1050px',
                maxWidth: '95vw',
                maxHeight: '90vh',
                background: '#ffffff',
                borderRadius: '16px',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '16px 24px',
                borderBottom: '1px solid #e2e8f0',
                background: '#f8fafc'
              }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Building2 size={18} strokeWidth={2} style={{ color: '#2563eb' }} />
                  <span>Datos de la Cotización / Empresa</span>
                </div>
                <button 
                  type="button" 
                  className="qp-close-btn" 
                  onClick={() => setShowDocPanel(false)}
                  style={{
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    padding: 4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="16" height="16">
                    <path d="M4 4l10 10M14 4l-10 10" />
                  </svg>
                </button>
              </div>

              {/* Modal Body (Scrollable) */}
              <div style={{
                padding: '24px',
                overflowY: 'auto',
                flex: 1
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px 24px' }}>
                  {/* col 1 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* ── Campo Institución con dropdown ── */}
                    <div ref={institutionFieldRef}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <label style={{ ...fieldLabel, marginBottom: 0 }}>Institución</label>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {selectedQuoteCompany && (
                            <button
                              type="button"
                              onClick={() => openEditCompanyModal(selectedQuoteCompany)}
                              style={{ 
                                minHeight: 28, 
                                padding: '0 10px', 
                                fontSize: 11, 
                                fontWeight: 800, 
                                background: '#f1f5f9', 
                                color: '#334155', 
                                borderRadius: '6px', 
                                border: '1px solid #cbd5e1', 
                                boxShadow: '0 1px 2px rgba(0,0,0,0.05)', 
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                transition: 'all .12s'
                              }}
                              onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                              title="Editar datos de la empresa en el catálogo"
                            >
                              <Pencil size={12} strokeWidth={2} />
                              <span>Editar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openCreateCompanyModal()}
                            style={{ 
                              minHeight: 28, 
                              padding: '0 12px', 
                              fontSize: 11, 
                              fontWeight: 900, 
                              background: '#2563eb', 
                              color: '#ffffff', 
                              borderRadius: '6px', 
                              border: 'none', 
                              boxShadow: '0 2px 4px rgba(37,99,235,0.2)', 
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'background .12s'
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = '#1d4ed8'}
                            onMouseLeave={e => e.currentTarget.style.background = '#2563eb'}
                            title="Crear una nueva empresa única en el catálogo"
                          >
                            <Plus size={12} strokeWidth={2.2} />
                            <span>Nueva</span>
                          </button>
                        </div>
                      </div>
                      <div style={{ position: 'relative' }}>
                        <input
                          style={{ ...fieldInput, paddingRight: companySearchQuery ? 64 : 36 }}
                          value={companySearchQuery}
                          onChange={e => {
                            setCompanySearchQuery(e.target.value);
                            if (showCompanyResults) setShowCompanyResults(false);
                          }}
                          onKeyDown={handleCompanySearchKeyDown}
                          onBlur={() => setTimeout(() => setShowCompanyResults(false), 200)}
                          placeholder="Buscar institución (Presiona Enter)..."
                        />
                        <div style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          {companySearchQuery && (
                            <button
                              type="button"
                              onMouseDown={e => e.preventDefault()}
                              onClick={handleClearCompanySearch}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#94a3b8',
                                cursor: 'pointer',
                                padding: 4,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '50%'
                              }}
                              title="Limpiar búsqueda"
                            >
                              <X size={14} strokeWidth={2.4} />
                            </button>
                          )}
                          <button
                            type="button"
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => executeCompanySearch()}
                            style={{
                              background: '#2563eb',
                              border: 'none',
                              color: '#ffffff',
                              cursor: 'pointer',
                              padding: '5px 7px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 5
                            }}
                            title="Buscar en catálogo (Enter)"
                          >
                            <Search size={13} strokeWidth={2.5} />
                          </button>
                        </div>
                        {showCompanyResults && companySearchSubmitted.trim() && (
                          <div className="qp-company-drop">
                            {filteredCompanies.map(c => (
                              <div
                                key={c.id}
                                onMouseDown={e => e.preventDefault()}
                                onClick={e => { e.stopPropagation(); handleCompanySelect(c); }}
                                style={{ cursor: 'pointer' }}
                              >
                                {c.name}
                              </div>
                            ))}
                            {filteredCompanies.length === 0 && (
                              <div style={{ padding: '10px 14px', fontSize: 12, color: '#64748b' }}>
                                No se encontraron empresas con "{companySearchSubmitted.trim()}"
                              </div>
                            )}
                            <div
                              onMouseDown={e => {
                                e.preventDefault();
                                openCreateCompanyModal();
                              }}
                              style={{ padding: '10px 14px', cursor: 'pointer', color: '#2563eb', fontWeight: 700, fontSize: 13, borderTop: filteredCompanies.length > 0 ? '1px solid #e2e8f0' : 'none', display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                              <Plus size={13} strokeWidth={2.2} />
                              <span>Crear nueva empresa "{companySearchSubmitted.trim()}"</span>
                            </div>
                          </div>
                        )}
                      </div>
                      {selectedQuoteCompany ? (
                        <div style={{ marginTop: 4, fontSize: 11.5, color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Check size={12} strokeWidth={2.5} />
                            <span>Vinculada a:</span>
                            <span style={{ color: '#0f172a' }}>{selectedQuoteCompany.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={handleUnlinkCompany}
                            style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: 0 }}
                            title="Desvincular institución de esta cotización"
                          >
                            (Desvincular)
                          </button>
                        </div>
                      ) : quote.companyName ? (
                        <div style={{ marginTop: 4, fontSize: 11.5, color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <AlertTriangle size={12} strokeWidth={2.2} />
                            <span>Asignada:</span>
                            <span style={{ color: '#0f172a' }}>{quote.companyName}</span>
                            <button
                              type="button"
                              onClick={() => openCreateCompanyModal()}
                              style={{ background: 'none', border: 'none', color: '#2563eb', textDecoration: 'underline', cursor: 'pointer', fontSize: 11, padding: 0 }}
                            >
                              (Registrar en catálogo)
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={handleUnlinkCompany}
                            style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: 0 }}
                            title="Desvincular institución de esta cotización"
                          >
                            (Desvincular)
                          </button>
                        </div>
                      ) : null}
                    </div>

                    {selectedQuoteCompany && Array.isArray(selectedQuoteCompany.managers) && selectedQuoteCompany.managers.length > 0 ? (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <label style={{ ...fieldLabel, marginBottom: 0 }}>Encargado de la empresa</label>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickManagerDraft({ name: '', phone: '', email: '', address: '' });
                              setShowQuickManagerModal(true);
                            }}
                            style={{
                              minHeight: 24, 
                              padding: '0 8px', 
                              fontSize: 11, 
                              fontWeight: 700, 
                              background: '#ecfdf5', 
                              color: '#059669', 
                              borderRadius: '6px', 
                              border: '1px solid #a7f3d0', 
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'all .12s'
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#d1fae5'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#ecfdf5'; }}
                            title="Agregar un nuevo contacto a esta empresa"
                          >
                            + Agregar encargado
                          </button>
                        </div>
                        <select
                          style={fieldSelect}
                          value={
                            selectedQuoteCompany.managers.some(m => String(m.id || '') === String(quote.managerId || ''))
                              ? String(quote.managerId)
                              : selectedQuoteCompany.managers.some(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())
                              ? (selectedQuoteCompany.managers.find(m => String(m.name || '').trim().toLowerCase() === String(quote.contact || quote.managerName || '').trim().toLowerCase())?.id || '')
                              : (quote.contact ? '__current_custom__' : (selectedQuoteCompany.managers[0]?.id || ''))
                          }
                          onChange={e => {
                            if (e.target.value === '__current_custom__') return;
                            applyCompanyManager(selectedQuoteCompany, e.target.value);
                          }}
                        >
                          {quote.contact && !selectedQuoteCompany.managers.some(m => String(m.name || '').trim().toLowerCase() === String(quote.contact).trim().toLowerCase()) && (
                            <option value="__current_custom__">
                              👤 {quote.contact} (Contacto asignado)
                            </option>
                          )}
                          {selectedQuoteCompany.managers.map(manager => (
                            <option key={manager.id || manager.name} value={manager.id || manager.name}>
                              {manager.name || 'Encargado'}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : selectedQuoteCompany ? (
                      <div style={{
                        background: '#fffbeb',
                        border: '1px solid #fde68a',
                        borderRadius: 8,
                        padding: '10px 12px',
                        fontSize: 12,
                        color: '#92400e',
                        lineHeight: 1.5,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8
                      }}>
                        <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
                        <div style={{ flex: 1 }}>
                          Esta empresa no tiene encargados registrados. Escribe el nombre del encargado directamente en el campo <strong>Contacto</strong> debajo.
                          <button
                            type="button"
                            onClick={() => {
                              setQuickManagerDraft({ name: quote.contact || quote.managerName || '', phone: quote.phone || '', email: quote.email || '', address: quote.address || '' });
                              setShowQuickManagerModal(true);
                            }}
                            style={{
                              marginTop: 6,
                              background: '#ffffff',
                              border: '1px solid #d97706',
                              color: '#92400e',
                              fontSize: 11.5,
                              fontWeight: 700,
                              padding: '4px 10px',
                              borderRadius: 6,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <Plus size={12} strokeWidth={2.2} />
                            <span>Agregar encargado a {selectedQuoteCompany.name}</span>
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {[
                      { label: 'Contacto (Encargado de la empresa)', key: 'contact', type: 'text' },
                      { label: 'Email', key: 'email', type: 'email' },
                      { label: 'Teléfono', key: 'phone', type: 'text' },
                      { label: 'NIT', key: 'nit', type: 'text' },
                      { label: 'Facturar a', key: 'billTo', type: 'text' },
                      { label: 'Dirección', key: 'address', type: 'text' },
                    ].map(f => (
                      <div key={f.key}>
                        <label style={fieldLabel}>{f.label}</label>
                        <input 
                          style={fieldInput} 
                          type={f.type} 
                          value={quote[f.key] || ''} 
                          onChange={e => {
                            let val = e.target.value;
                            if (f.key === 'phone') {
                              val = val.replace(/\D/g, '');
                            }
                            setQuote(p => {
                              const next = { ...p, [f.key]: val };
                              // Sincronizar siempre managerName si se edita el contacto
                              if (f.key === 'contact') {
                                next.managerName = val;
                              }
                              return next;
                            });
                          }} 
                        />
                      </div>
                    ))}
                  </div>

                  {/* col 2 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Tipo de evento - Solo lectura */}
                    <div>
                      <label style={fieldLabel}>Tipo de evento</label>
                      <input 
                        style={{ ...fieldInput, background: '#f1f5f9', cursor: 'not-allowed' }} 
                        type="text" 
                        value={quote.eventType || ''} 
                        readOnly
                      />
                    </div>
                    
                    {/* Salón / Venue */}
                    <div>
                      <label style={fieldLabel}>Salón / Venue</label>
                      <input 
                        style={fieldInput} 
                        type="text" 
                        value={quote.venue || ''} 
                        onChange={e => setQuote(p => ({ ...p, venue: e.target.value }))}
                      />
                    </div>
                    
                    {/* Horario */}
                    <div>
                      <label style={fieldLabel}>Horario</label>
                      <input 
                        style={fieldInput} 
                        type="text" 
                        value={quote.schedule || ''} 
                        onChange={e => setQuote(p => ({ ...p, schedule: e.target.value }))}
                      />
                    </div>
                    
                    {/* Código - Solo lectura */}
                    <div>
                      <label style={fieldLabel}>Código</label>
                      <input 
                        style={{ ...fieldInput, background: '#f1f5f9', cursor: 'not-allowed' }} 
                        type="text" 
                        value={quote.code || ''} 
                        readOnly
                      />
                    </div>
                    
                    {/* Número de Folio */}
                    <div>
                      <label style={fieldLabel}>No. Folio</label>
                      <input 
                        style={fieldInput} 
                        type="text" 
                        value={quote.folio || ''} 
                        onChange={e => setQuote(p => ({ ...p, folio: e.target.value }))}
                        placeholder="Ej: FOL-001"
                      />
                    </div>
                    
                    {/* Fecha documento */}
                    <div>
                      <label style={fieldLabel}>Fecha documento</label>
                      <input 
                        style={fieldInput} 
                        type="date" 
                        value={quote.docDate || ''} 
                        onChange={e => setQuote(p => ({ ...p, docDate: e.target.value }))}
                      />
                    </div>
                    
                    {/* No. personas */}
                    <div>
                      <label style={fieldLabel}>No. personas</label>
                      <input 
                        style={fieldInput} 
                        type="number" 
                        value={quote.people || ''} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '');
                          setQuote(p => ({ ...p, people: val }));
                        }}
                      />
                    </div>
                    
                    {/* Fecha evento */}
                    <div>
                      <label style={fieldLabel}>Fecha evento</label>
                      <input
                        style={fieldInput}
                        type="date"
                        value={quote.eventDate || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setQuote(p => {
                            const norm = (s) => String(s || '').slice(0, 10);
                            const oldStart = norm(p.eventDate);
                            const newStart = norm(val);
                            const next = { ...p, eventDate: val };
                            if (val && (p.companyId || p.companyName)) {
                              next.dueDate = calculateDueDate(val);
                            }
                            // Mover los servicios junto con la fecha del evento:
                            // solo se desplazan los ítems cuya fecha estaba dentro
                            // del rango ANTERIOR del evento (los que "siguen" al
                            // evento). Los ítems que ya tenían su propia fecha no
                            // se tocan, y NUNCA se eliminan ítems al cambiar la
                            // fecha — el carrito debe conservarse tal cual.
                            if (Array.isArray(next.items)) {
                              const oldEnd = norm(p.endDate || p.eventDate) || oldStart;
                              const safeOldEnd = oldEnd && oldEnd < oldStart ? oldStart : oldEnd;
                              let dayDiff = 0;
                              if (oldStart && newStart) {
                                const diffMs = Date.parse(newStart) - Date.parse(oldStart);
                                if (!Number.isNaN(diffMs)) dayDiff = Math.round(diffMs / 86_400_000);
                              }
                              if (dayDiff !== 0) {
                                next.items = next.items.map(it => {
                                  const sd = norm(it?.serviceDate || it?.date || it?.eventDate);
                                  if (sd.length !== 10) return it;
                                  if (oldStart && sd < oldStart) return it;
                                  if (safeOldEnd && sd > safeOldEnd) return it;
                                  const shifted = new Date(Date.parse(sd) + dayDiff * 86_400_000);
                                  if (Number.isNaN(shifted.getTime())) return it;
                                  return { ...it, serviceDate: shifted.toISOString().slice(0, 10) };
                                });
                              }
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                    {/* Fecha fin */}
                    <div>
                      <label style={fieldLabel}>Fecha fin</label>
                      <input
                        style={fieldInput}
                        type="date"
                        value={quote.endDate || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setQuote(p => {
                            const norm = (s) => String(s || '').slice(0, 10);
                            const oldEnd = norm(p.endDate || p.eventDate);
                            const rawNewEnd = norm(val || p.eventDate);
                            const next = { ...p, endDate: val };
                            // Al extender la fecha fin, también desplazamos los
                            // items que estuvieran justo en el viejo fin para
                            // que acompañen la nueva extensión. NO se elimina
                            // ningún ítem al cambiar la fecha.
                            if (Array.isArray(next.items)) {
                              let dayDiff = 0;
                              if (oldEnd && rawNewEnd) {
                                const diffMs = Date.parse(rawNewEnd) - Date.parse(oldEnd);
                                if (!Number.isNaN(diffMs)) dayDiff = Math.round(diffMs / 86_400_000);
                              }
                              if (dayDiff !== 0) {
                                next.items = next.items.map(it => {
                                  const sd = norm(it?.serviceDate || it?.date || it?.eventDate);
                                  if (sd.length !== 10) return it;
                                  if (sd !== oldEnd) return it;
                                  const shifted = new Date(Date.parse(sd) + dayDiff * 86_400_000);
                                  if (Number.isNaN(shifted.getTime())) return it;
                                  return { ...it, serviceDate: shifted.toISOString().slice(0, 10) };
                                });
                              }
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                    
                    {/* Fecha límite pago */}
                    <div>
                      <label style={fieldLabel}>Fecha límite pago</label>
                      <input 
                        style={fieldInput} 
                        type="date" 
                        value={quote.dueDate || ''} 
                        onChange={e => setQuote(p => ({ ...p, dueDate: e.target.value }))}
                      />
                    </div>
                    
                    {/* Forma de pago - Selección múltiple */}
                    <div>
                      <label style={fieldLabel}>Forma de pago</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                        {(quote.paymentTypes || []).map((type, idx) => (
                          <span 
                            key={idx}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              background: '#e0f2fe',
                              color: '#0369a1',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: 600,
                            }}
                          >
                            {type}
                            <button
                              type="button"
                              onClick={() => {
                                const newTypes = (quote.paymentTypes || []).filter((_, i) => i !== idx);
                                setQuote(p => ({ ...p, paymentTypes: newTypes, paymentType: newTypes.join(', ') }));
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#0369a1',
                                cursor: 'pointer',
                                padding: '0',
                                fontSize: '14px',
                                lineHeight: 1,
                                fontWeight: 700,
                              }}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <select 
                        style={fieldInput}
                        value=""
                        onChange={e => {
                          if (e.target.value) {
                            const newType = e.target.value;
                            const currentTypes = quote.paymentTypes || [];
                            if (!currentTypes.includes(newType)) {
                              const newTypes = [...currentTypes, newType];
                              setQuote(p => ({ ...p, paymentTypes: newTypes, paymentType: newTypes.join(', ') }));
                            }
                            e.target.value = '';
                          }
                        }}
                      >
                        <option value="">Seleccionar forma de pago...</option>
                        {formasPago.map(fp => (
                          <option key={fp.id} value={fp.nombre}>{fp.nombre}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                padding: '16px 24px',
                borderTop: '1px solid #e2e8f0',
                background: '#f8fafc'
              }}>
                <button 
                  type="button" 
                  className="qp-btn-primary" 
                  onClick={() => setShowDocPanel(false)}
                  style={{ minHeight: 38, padding: '0 20px', borderRadius: 8, fontWeight: 700 }}
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── BODY SCROLLABLE ── */}
        <div id="qp-body" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '14px 18px 24px' }}>

          {/* Selector de pestañas móvil */}
          <div className="qp-mobile-tabs">
            <button
              type="button"
              className={`qp-mobile-tab-btn ${mobileTab === 'carrito' ? 'active' : ''}`}
              onClick={() => setMobileTab('carrito')}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <ShoppingCart size={13} strokeWidth={2} />
              <span>Carrito ({quote.items?.length || 0}) • {moneyGT(totals.total, quote.currency)}</span>
            </button>
            <button
              type="button"
              className={`qp-mobile-tab-btn ${mobileTab === 'agregar' ? 'active' : ''}`}
              onClick={() => setMobileTab('agregar')}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <Plus size={13} strokeWidth={2.2} />
              <span>Catálogo / Plantillas</span>
            </button>
          </div>

          {/* ── Grid principal: izquierda (agregar servicios) + derecha (tabla) ── */}
          <div className="qp-main-grid" style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 12, alignItems: 'start' }}>

            {/* ════ PANEL IZQUIERDO ════ */}
            <div
              className={`qp-sticky-left-panel ${mobileTab !== 'agregar' ? 'qp-mobile-hidden' : ''}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                position: 'sticky',
                top: '10px',
                maxHeight: 'calc(100vh - 120px)',
                overflowY: 'auto',
                scrollbarWidth: 'thin'
              }}
            >

              {!quote.templateIds?.length ? (
                <div style={{ ...card, textAlign: 'center', padding: '36px 16px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', color: '#64748b', margin: '0 auto 10px' }}>
                    <FileText size={22} strokeWidth={1.8} />
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Selecciona un contrato</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>Elige Servihosp o Jardines en la barra superior para comenzar a agregar servicios.</div>
                </div>
              ) : (
              <>
              {/* Buscar servicio */}
              <div style={card}>
                <div className="eyebrow">Catálogo</div>
                <div className="section-title">Agregar servicio</div>
                <div style={{ position: 'relative', marginBottom: 8 }}>
                  <Search size={14} strokeWidth={2} color="#94a3b8" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    id="quoteServiceSearchInput"
                    style={{ ...fieldInput, paddingLeft: '28px', paddingRight: selectedCatalogService ? '30px' : '9px' }}
                    value={serviceSearch}
                    onChange={e => {
                      setServiceSearch(e.target.value);
                      if (selectedCatalogService && selectedCatalogService.name !== e.target.value) {
                        setSelectedCatalogService(null);
                      }
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (selectedCatalogService) {
                          addServiceItem(selectedCatalogService);
                        }
                      }
                    }}
                    placeholder="Buscar servicio..."
                  />
                  {selectedCatalogService && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCatalogService(null);
                        setServiceSearch('');
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 2
                      }}
                      title="Limpiar búsqueda"
                    >
                      <X size={13} strokeWidth={2.2} />
                    </button>
                  )}
                  {filteredServices.length > 0 && (
                    <div className="qp-search-drop" style={{ position: 'absolute', top: 'calc(100% + 2px)', left: 0, right: 0, zIndex: 200, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 7, maxHeight: 180, overflowY: 'auto', boxShadow: '0 6px 18px rgba(0,0,0,.1)' }}>
                      {filteredServices.map(s => (
                        <div
                          key={s.id}
                          onMouseDown={e => {
                            e.preventDefault();
                            setSelectedCatalogService(s);
                            setServiceSearch(s.name);
                            setTimeout(() => {
                              document.getElementById('quoteServiceQtyInput')?.focus();
                            }, 50);
                          }}
                          style={{ padding: '7px 11px', fontSize: 12, cursor: 'pointer', borderBottom: '1px solid #f1f5f9', color: '#334155' }}
                        >
                          <div style={{ fontWeight: 600 }}>{s.name}</div>
                          <div style={{ fontSize: 10, color: '#94a3b8' }}>{s.category} — {moneyGT(s.price, quote.currency)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1 }}>
                    <label style={fieldLabel}>Cantidad</label>
                    <input
                      id="quoteServiceQtyInput"
                      style={{ ...fieldInput, width: 70 }}
                      type="number"
                      min="1"
                      value={serviceQty}
                      onChange={e => {
                        const raw = e.target.value;
                        setServiceQty(raw === '' ? '' : parseInt(raw) || 1);
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (selectedCatalogService) {
                            addServiceItem(selectedCatalogService);
                          }
                        }
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={fieldLabel}>Fecha servicio</label>
                    <select style={fieldSelect} value={selectedServiceDate} onChange={e => setSelectedServiceDate(e.target.value)}>
                      {availableServiceDates.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button 
                    className="qp-btn" 
                    style={{ 
                      flex: 1, 
                      background: selectedCatalogService ? '#10b981' : '#cbd5e1', 
                      color: selectedCatalogService ? '#fff' : '#64748b', 
                      cursor: selectedCatalogService ? 'pointer' : 'not-allowed',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4
                    }} 
                    type="button" 
                    disabled={!selectedCatalogService}
                    onClick={() => addServiceItem(selectedCatalogService)}
                  >
                    <Plus size={13} strokeWidth={2.2} />
                    <span>Agregar servicio</span>
                  </button>
                  <button 
                    className="qp-btn" 
                    style={{ 
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4
                    }} 
                    type="button" 
                    onClick={() => setShowCreateServiceModal(true)}
                  >
                    <Plus size={13} strokeWidth={2.2} />
                    <span>Crear nuevo servicio</span>
                  </button>
                </div>
              </div>
              </>
              )}
              <div style={card}>
                <div className="eyebrow">Plantillas rápidas</div>
                <div className="section-title">Aplicar plantilla</div>
                <select style={{ ...fieldSelect, marginBottom: 8 }} value={quote.templateId} onChange={e => setQuote(p => ({ ...p, templateId: e.target.value }))}>
                  <option value="">— Seleccionar —</option>
                  {quickTemplates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <button 
                  className="qp-btn" 
                  style={{ 
                    width: '100%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5
                  }} 
                  type="button" 
                  onClick={handleApplyTemplate}
                >
                  <Sparkles size={13} strokeWidth={2} />
                  <span>Aplicar plantilla</span>
                </button>
              </div>

              {/* Resumen rápido */}
              <div style={{ ...card, background: '#f8fafc' }}>
                <div className="eyebrow">Resumen</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {[
                    { label: 'Subtotal', val: totals.subtotal },
                    ...(totals.discountAmount > 0 ? [{ label: 'Descuento', val: totals.discountAmount }] : []),
                    ...(totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved ? [{ label: 'Desc. propuesto (pend.)', val: totals.proposedDiscountAmount }] : []),
                  ].map(r => (
                    <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: r.label.includes('propuesto') ? '#b45309' : '#64748b' }}>
                      <span>{r.label}</span><strong>{moneyGT(r.val, quote.currency)}</strong>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 900, color: '#0f172a', paddingTop: 4, borderTop: '1px solid #e2e8f0', marginTop: 2 }}>
                    <span>Total</span><strong>{moneyGT(totals.total, quote.currency)}</strong>
                  </div>
                  <QuoteDiscountAuthControl
                    quote={quote}
                    setQuote={setQuote}
                    discountAuth={discountAuth}
                    setDiscountAuth={setDiscountAuth}
                    totals={totals}
                    event={event}
                    curUser={authService.getCurrentUser()}
                    authLoading={authLoading}
                    setAuthLoading={setAuthLoading}
                    isMobile={false}
                  />
                    </div>
                  </div>
                </div>

            {/* fin panel izquierdo */}

            {/* ════ ZONA TABLA ════ */}
            <div className={`qp-right-table-panel ${mobileTab !== 'carrito' ? 'qp-mobile-hidden' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

              {/* Tabla de servicios */}
              <div style={card}>
                <div className="qp-cart-sticky-header" style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16
                }}>
                  <div>
                    <div className="eyebrow" style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>CARRITO OPERATIVO</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>Servicios y productos agregados</div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Control cronológico, cantidades, precios y cómputo de subtotales.</div>
                  </div>
                </div>

                {menuMontajeSummary.count > 0 && (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto',
                    alignItems: 'center',
                    gap: 12,
                    marginBottom: 12,
                    padding: '10px 12px',
                    borderRadius: 9,
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff'
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#1d4ed8', marginBottom: 2 }}>
                        Menu & Montaje guardado
                      </div>
                      <div style={{ fontSize: 12, color: '#334155', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        V{menuMontajeSummary.version} - {menuMontajeSummary.count} registro(s) - {menuMontajeSummary.datesLabel} - {menuMontajeSummary.salonsLabel}
                      </div>
                    </div>

                  </div>
                )}

                <div className="qp-cart-items-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingRight: 4, paddingBottom: 4 }}>
                  {!quote.templateIds?.length ? (
                    <div style={{ ...card, padding: '36px 16px', textAlign: 'center', background: '#ffffff', flexShrink: 0 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', color: '#64748b', margin: '0 auto 10px' }}>
                        <FileText size={22} strokeWidth={1.8} />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Selecciona un contrato</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>Para agregar servicios, primero elige Servihosp o Jardines en la barra superior.</div>
                    </div>
                  ) : (allCartDates.length === 0 && quote.items.length === 0) ? (
                    <div style={{ ...card, padding: '36px 16px', textAlign: 'center', background: '#ffffff', flexShrink: 0 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 10, background: '#f1f5f9', color: '#94a3b8', margin: '0 auto 10px' }}>
                        <ShoppingCart size={22} strokeWidth={1.8} />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>Tu carrito aún está vacío</div>
                      <div style={{ fontSize: 11, color: '#cbd5e1' }}>Busca un servicio en el panel izquierdo</div>
                    </div>
                  ) : (
                    allCartDates.map(date => {
                      const norm = (s) => String(s || '').trim().slice(0, 10);
                      const fallbackDate = availableServiceDates[0] || norm(quote.eventDate) || 'sin-fecha';
                      const dayItems = quote.items.filter(item => (norm(item.serviceDate || item.date || item.eventDate) || fallbackDate) === date);
                      const isAllDaySelected = dayItems.length > 0 && dayItems.every(i => selectedItemIds.has(i.rowId));
                      const daySubtotal = dayItems.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0);
                      const isOutOfEvent = !availableServiceDates.includes(date);

                      return (
                        <div key={date} style={{
                          flexShrink: 0,
                          border: isOutOfEvent ? '1.5px solid #f59e0b' : '1px solid #e2e8f0',
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: isOutOfEvent ? '#fffdfa' : '#ffffff',
                          boxShadow: isOutOfEvent ? '0 2px 8px rgba(245, 158, 11, 0.12)' : 'none'
                        }}>
                          <div style={{ 
                            background: isOutOfEvent ? '#fffbeb' : '#ffffff', 
                            padding: '10px 14px', 
                            borderBottom: '1px solid #f1f5f9', 
                            display: 'flex', 
                            justifyContent: 'space-between', 
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 13, fontWeight: 800, color: isOutOfEvent ? '#b45309' : '#0f172a', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <Calendar size={14} strokeWidth={2} style={{ color: isOutOfEvent ? '#b45309' : '#64748b' }} />
                                <span>{date}</span>
                              </span>
                              {isOutOfEvent && (
                                <span style={{
                                  background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a',
                                  fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999,
                                  display: 'inline-flex', alignItems: 'center', gap: 4
                                }}>
                                  <AlertTriangle size={11} strokeWidth={2.2} />
                                  <span>Fecha fuera del evento actual</span>
                                </span>
                              )}
                              <span style={{
                                background: dayItems.length > 0 ? '#dcfce7' : '#f1f5f9',
                                color: dayItems.length > 0 ? '#15803d' : '#64748b',
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 999
                              }}>
                                {dayItems.length} {dayItems.length === 1 ? 'servicio' : 'servicios'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                              {isOutOfEvent && dayItems.length > 0 && availableServiceDates.length > 0 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontSize: 11, color: '#92400e', fontWeight: 700 }}>Mover día a:</span>
                                  <select
                                    style={{
                                      fontSize: 11, fontWeight: 800, padding: '4px 8px', borderRadius: 6,
                                      border: '1.5px solid #d97706', background: '#ffffff', color: '#0f172a',
                                      cursor: 'pointer', outline: 'none'
                                    }}
                                    defaultValue=""
                                    onChange={(e) => {
                                      const targetDate = e.target.value;
                                      if (!targetDate) return;
                                      setQuote(prev => ({
                                        ...prev,
                                        items: prev.items.map(it => {
                                          const itDate = norm(it.serviceDate || it.date || it.eventDate);
                                          return itDate === date ? { ...it, serviceDate: targetDate } : it;
                                        })
                                      }));
                                      toast.success(`Servicios movidos a ${targetDate}`);
                                    }}
                                  >
                                    <option value="" disabled>Seleccionar fecha...</option>
                                    {availableServiceDates.map(d => (
                                      <option key={d} value={d}>{d}</option>
                                    ))}
                                  </select>
                                </div>
                              )}
                              <div style={{ fontSize: 12, color: isOutOfEvent ? '#b45309' : '#475569', fontWeight: 600 }}>
                                Subtotal día: <strong style={{ color: isOutOfEvent ? '#b45309' : '#0f172a', fontWeight: 800 }}>{moneyGT(daySubtotal, quote.currency)}</strong>
                              </div>
                            </div>
                          </div>
                          
                          {dayItems.length === 0 ? (
                            <div style={{ padding: '28px 16px', textAlign: 'center', background: '#ffffff' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: '50%', background: '#f1f5f9', color: '#64748b', margin: '0 auto 8px' }}>
                                <PlusCircle size={18} strokeWidth={2} />
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500, marginBottom: 6 }}>
                                Sin servicios asignados a este día.
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedServiceDate(date);
                                  const searchInp = document.getElementById('quoteServiceSearchInput');
                                  if (searchInp) searchInp.focus();
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#0f766e',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  textDecoration: 'underline'
                                }}
                              >
                                + Agregar servicio a este día
                              </button>
                            </div>
                          ) : (
                            <div style={{ overflowX: 'auto' }}>
                              <table className="qp-tbl">
                                <thead>
                                  <tr>
                                    <th style={{ width: 36, textAlign: 'center' }}>
                                      <label className={`qp-checkbox-control ${isAllDaySelected ? 'is-checked' : ''}`}>
                                        <input
                                          type="checkbox"
                                          className="qp-checkbox"
                                          checked={isAllDaySelected}
                                          onChange={() => handleSelectAllDayToggle(date)}
                                          aria-label={`Seleccionar todos los servicios del ${date}`}
                                        />
                                        <span className="qp-checkbox-indicator" aria-hidden="true">
                                          {isAllDaySelected && <Check className="qp-checkbox-check" size={14} strokeWidth={3} />}
                                        </span>
                                      </label>
                                    </th>
                                    <th style={{ width: 135 }}>Fecha</th>
                                    <th style={{ width: 65, textAlign: 'center' }}>Cant.</th>
                                    <th style={{ minWidth: 200 }}>Servicio / Concepto</th>
                                    <th style={{ width: 110, textAlign: 'right' }}>Precio unitario</th>
                                    <th style={{ width: 105, textAlign: 'right' }}>Total</th>
                                    <th style={{ width: 64, textAlign: 'center' }}>Acciones</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {dayItems.map((item, itemIdx) => {
                                    const lineTotal = Number(item.qty || 0) * Number(item.price || 0);
                                    const currentItemDate = norm(item.serviceDate || item.date || item.eventDate || date);
                                    const itemOutOfEvent = !availableServiceDates.includes(currentItemDate);
                                    const isRowHighlighted = highlightedRowIds.has(item.rowId);
                                    return (
                                      <tr
                                        key={item.rowId || `item_${date}_${itemIdx}`}
                                        id={`quote-row-${item.rowId}`}
                                        className={`${selectedItemIds.has(item.rowId) ? 'sel' : ''} ${isRowHighlighted ? 'qp-row-highlight-pulse' : ''}`}
                                        style={{ background: itemOutOfEvent ? '#fffbeb20' : undefined }}
                                        aria-selected={selectedItemIds.has(item.rowId)}
                                      >
                                        <td style={{ textAlign: 'center', width: 36 }}>
                                          <label className={`qp-checkbox-control ${selectedItemIds.has(item.rowId) ? 'is-checked' : ''}`}>
                                            <input
                                              type="checkbox"
                                              className="qp-checkbox"
                                              checked={selectedItemIds.has(item.rowId)}
                                              onChange={() => handleSelectRowToggle(item.rowId)}
                                              aria-label={`Seleccionar servicio ${item.name || `fila ${itemIdx + 1}`}`}
                                            />
                                            <span className="qp-checkbox-indicator" aria-hidden="true">
                                              {selectedItemIds.has(item.rowId) && <Check className="qp-checkbox-check" size={14} strokeWidth={3} />}
                                            </span>
                                          </label>
                                        </td>
                                        <td style={{ width: 135 }}>
                                          <select
                                            className="qp-select-date"
                                            value={currentItemDate}
                                            onChange={e => setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, serviceDate: e.target.value } : i) }))}
                                            style={{
                                              border: itemOutOfEvent ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                                              background: itemOutOfEvent ? '#fef3c7' : '#ffffff',
                                              color: itemOutOfEvent ? '#92400e' : '#0f172a',
                                              fontWeight: itemOutOfEvent ? 700 : 500,
                                              padding: '4px 6px',
                                              borderRadius: 6
                                            }}
                                          >
                                            {itemOutOfEvent && (
                                              <option value={currentItemDate}>{currentItemDate} (Fuera del evento)</option>
                                            )}
                                            {availableServiceDates.map(d => <option key={d} value={d}>{d}</option>)}
                                          </select>
                                        </td>
                                        <td style={{ width: 65, textAlign: 'center' }}>
                                          <input type="number" className="qp-input-qty" value={item.qty} onChange={e => {
                                            const raw = e.target.value;
                                            setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, qty: raw === '' ? '' : parseInt(raw) || 1 } : i) }));
                                          }} />
                                        </td>
                                        <td>
                                          <input type="text" className="qp-input-service" value={item.name} onChange={e => setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, name: e.target.value } : i) }))} />
                                        </td>
                                        <td style={{ width: 110, textAlign: 'right' }}>
                                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>{quote.currency === 'USD' ? '$' : 'Q'}</span>
                                            <input type="number" className="qp-input-price" value={item.price} onChange={e => {
                                              const raw = e.target.value;
                                              setQuote(p => ({ ...p, items: p.items.map(i => i.rowId === item.rowId ? { ...i, price: raw === '' ? '' : parseFloat(raw) || 0 } : i) }));
                                            }} />
                                          </div>
                                        </td>
                                        <td style={{ width: 105, textAlign: 'right', fontWeight: 800, color: '#0f4c81', whiteSpace: 'nowrap' }}>{moneyGT(lineTotal, quote.currency)}</td>
                                        <td style={{ textAlign: 'center', width: 64, whiteSpace: 'nowrap' }}>
                                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                            <button
                                              type="button"
                                              className="qp-row-action-btn btn-del"
                                              onClick={() => removeServiceItem(item.rowId)}
                                              title="Eliminar servicio"
                                              aria-label={`Eliminar servicio ${item.name || `fila ${itemIdx + 1}`}`}
                                            >
                                              <Trash2 className="qp-delete-icon" size={16} strokeWidth={2.4} aria-hidden="true" />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Totales / descuento / propina */}
                <div className="qp-totals" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginTop: 16, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {/* Descuento Comercial */}
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>Tipo Descuento</label>
                        <select style={{ ...fieldSelect, width: 130, height: 38 }} value={String(quote.discountType || '').trim().toUpperCase() === 'PERCENT' ? 'PERCENT' : 'AMOUNT'} onChange={e => setQuote(p => ({ ...p, discountType: e.target.value }))}>
                          <option value="AMOUNT">Monto fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                          <option value="PERCENT">Porcentaje (%)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>Valor Descuento</label>
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                          <span style={{ position: 'absolute', left: 10, fontSize: 12, color: '#64748b', fontWeight: 700 }}>
                            {quote.discountType === 'PERCENT' ? '%' : (quote.currency === 'USD' ? '$' : 'Q')}
                          </span>
                          <input
                            style={{ ...fieldInput, width: 110, height: 38, paddingLeft: 26, fontSize: 13, fontWeight: 700 }}
                            type="number"
                            value={quote.discountValue}
                            onChange={e => {
                              const raw = e.target.value;
                              setQuote(p => ({ ...p, discountValue: raw === '' ? '' : parseFloat(raw) || 0 }));
                            }}
                            min="0"
                            step="0.01"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Propina */}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', paddingLeft: 14, borderLeft: '1px dashed #cbd5e1' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                          <label style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', margin: 0 }}>Propina</label>
                          {quote.tipValue > 0 && (
                            <span style={{ fontSize: 10, padding: '1px 6px', background: '#e0f2fe', color: '#0284c7', borderRadius: 999, fontWeight: 800 }}>Activa</span>
                          )}
                        </div>
                        <select style={{ ...fieldSelect, width: 130, height: 38, borderColor: quote.tipValue > 0 ? '#38bdf8' : undefined }} value={quote.tipType} onChange={e => setQuote(p => ({ ...p, tipType: e.target.value }))}>
                          <option value="PERCENT">Porcentaje (%)</option>
                          <option value="AMOUNT">Monto fijo ({quote.currency === 'USD' ? '$' : 'Q'})</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', display: 'block', marginBottom: 4 }}>Valor Propina</label>
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                          <span style={{ position: 'absolute', left: 10, fontSize: 12, color: '#0284c7', fontWeight: 700 }}>
                            {quote.tipType === 'PERCENT' ? '%' : (quote.currency === 'USD' ? '$' : 'Q')}
                          </span>
                          <input
                            style={{ ...fieldInput, width: 105, height: 38, paddingLeft: 26, fontSize: 13, fontWeight: 700, borderColor: quote.tipValue > 0 ? '#38bdf8' : undefined }}
                            type="number"
                            value={quote.tipValue}
                            onChange={e => {
                              const raw = e.target.value;
                              setQuote(p => ({ ...p, tipValue: raw === '' ? '' : parseFloat(raw) || 0 }));
                            }}
                            min="0"
                            step="0.01"
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          title={`Aplicar ${tipConfig.defaultPercent || 10}% sugerido`}
                          onClick={() => setQuote(p => ({ ...p, tipType: 'PERCENT', tipValue: tipConfig.defaultPercent || 10 }))}
                          style={{ height: 38, padding: '0 9px', fontSize: 11, fontWeight: 700, background: '#f0f9ff', color: '#0284c7', border: '1px solid #bae6fd', borderRadius: 6, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {tipConfig.defaultPercent || 10}% Sugerido
                        </button>
                        {quote.tipValue > 0 && (
                          <button
                            type="button"
                            title="Quitar propina"
                            onClick={() => setQuote(p => ({ ...p, tipValue: 0 }))}
                            style={{ height: 38, padding: '0 8px', fontSize: 11, fontWeight: 700, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, cursor: 'pointer' }}
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end' }}>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Subtotal: <strong style={{ color: '#0f172a', marginLeft: 6 }}>{moneyGT(totals.subtotal, quote.currency)}</strong>
                    </div>
                    {totals.discountAmount > 0 && (
                      <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                        Descuento aplicado: <strong style={{ color: '#dc2626', marginLeft: 6 }}>- {moneyGT(totals.discountAmount, quote.currency)}</strong>
                      </div>
                    )}
                    {totals.proposedDiscountAmount > 0 && !totals.isDiscountApproved && (
                      <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fef3c7', padding: '4px 10px', borderRadius: 6, maxWidth: 360, textAlign: 'right', lineHeight: '1.3' }}>
                        <div>Descuento propuesto: <strong style={{ color: '#d97706' }}>- {moneyGT(totals.proposedDiscountAmount, quote.currency)}</strong></div>
                        <div style={{ fontSize: 10, color: '#92400e', marginTop: 2 }}>{totals.discountPendingNotice}</div>
                      </div>
                    )}
                    {totals.tipAmount > 0 && (
                      <div style={{ fontSize: 12, color: '#0284c7', fontWeight: 600 }}>
                        Propina ({quote.tipType === 'PERCENT' ? `${Number(quote.tipValue).toFixed(0)}%` : 'fija'}): <strong style={{ color: '#0284c7', marginLeft: 6 }}>+ {moneyGT(totals.tipAmount, quote.currency)}</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Total cotización:</span>
                      <span style={{ fontSize: 24, fontWeight: 900, color: '#005954' }}>{moneyGT(totals.total, quote.currency)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Estado de cuenta / Control Financiero */}
              <div className="qp-financial" style={{ ...card, background: '#ffffff', border: '1px solid #e2e8f0', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                  <div>
                    <div className="eyebrow" style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>CONTROL FINANCIERO</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: 0 }}>Estado de cuenta</div>
                  </div>
                  <div>
                    {saldoPendiente > 0 ? (
                      <span style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 999 }}>
                        Pago pendiente
                      </span>
                    ) : saldoAFavor > 0 ? (
                      <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 999 }}>
                        Saldo a favor
                      </span>
                    ) : (
                      <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Check size={12} strokeWidth={2.5} /> Pagado
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>Total Cotizado</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>{moneyGT(totals.total, quote.currency)}</div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>Total Abonado</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#059669' }}>{moneyGT(abonosTotal, quote.currency)}</div>
                  </div>

                  <div style={{
                    background: saldoPendiente > 0 ? '#fffdfd' : '#f0fdf4',
                    border: `1.5px solid ${saldoPendiente > 0 ? '#fee2e2' : '#bbf7d0'}`,
                    borderRadius: 8,
                    padding: '12px 14px'
                  }}>
                    <div style={{ fontSize: 11, color: saldoPendiente > 0 ? '#b91c1c' : '#166534', fontWeight: 700, marginBottom: 4 }}>
                      {saldoAFavor > 0 ? 'Saldo a Favor' : 'Saldo Pendiente'}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: saldoPendiente > 0 ? '#dc2626' : saldoAFavor > 0 ? '#059669' : '#16a34a' }}>
                      {saldoAFavor > 0 ? moneyGT(saldoAFavor, quote.currency) : moneyGT(saldoPendiente, quote.currency)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Notas internas */}
              <div style={card}>
                <label style={fieldLabel}>Notas internas</label>
                <textarea
                  value={quote.internalNotes}
                  onChange={e => setQuote(p => ({ ...p, internalNotes: e.target.value }))}
                  rows={2}
                  placeholder="Observaciones internas..."
                  style={{ ...fieldInput, resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

            </div>
            {/* fin zona tabla */}

          </div>
          {/* fin grid principal */}

        </div>
        {/* fin body */}

        {/* ── FOOTER INFERIOR DOCKADO ── */}
        <div className="qp-docked-footer" style={{
          flexShrink: 0,
          background: '#ffffff',
          borderTop: '1px solid #cbd5e1',
          padding: '10px 20px',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: 12,
          boxShadow: '0 -4px 14px rgba(15, 23, 42, 0.05)',
          zIndex: 30
        }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
            <button
              className="qp-btn"
              type="button"
              onClick={handleOpenAdvances}
              onMouseDown={e => e.stopPropagation()}
              style={{ 
                height: 38,
                padding: '0 16px',
                borderRadius: 8,
                background: '#ecfdf5', 
                borderColor: '#8fd8b4', 
                color: '#0f766e', 
                boxShadow: '0 2px 6px rgba(15,118,110,.08)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                fontSize: 12.5,
                cursor: 'pointer'
              }}
            >
              <CreditCard size={15} strokeWidth={2} />
              <span>Anticipos</span>
            </button>
            <button
              className="qp-btn"
              type="button"
              onClick={handleReimprimir}
              style={{ 
                height: 38,
                padding: '0 16px',
                borderRadius: 8,
                background: '#f8f3ff', 
                borderColor: '#c8b6ea', 
                color: '#5b3b91', 
                boxShadow: '0 2px 6px rgba(91,59,145,.08)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                fontSize: 12.5,
                cursor: 'pointer'
              }}
            >
              <Printer size={15} strokeWidth={2} />
              <span>Imprimir</span>
            </button>
            <button 
              className="qp-btn-primary" 
              type="button" 
              onClick={handleSaveQuote} 
              disabled={saving}
              style={{ 
                height: 38,
                padding: '0 20px',
                borderRadius: 8,
                background: '#0f4c81',
                borderColor: '#0b3b64',
                color: '#ffffff',
                boxShadow: '0 2px 8px rgba(15,76,129,.25)',
                opacity: saving ? 0.5 : 1,
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                fontWeight: 800,
                fontSize: 13
              }}
            >
              <Save size={15} strokeWidth={2.2} />
              <span>{saving ? 'Guardando...' : 'Guardar cotización'}</span>
            </button>
          </div>
        </div>

        {/* Barra flotante de selección para que nunca se pierda de vista al hacer scroll */}
        {selectedItemIds.size > 0 && (
          <div className="qp-floating-selection-bar">
            <span style={{ fontSize: 12, fontWeight: 800, color: '#86efac', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 9px', borderRadius: 999, background: 'rgba(255,255,255,0.08)' }}>
              <CheckCircle2 size={13} strokeWidth={2.5} />
              <span>{selectedItemIds.size} {selectedItemIds.size === 1 ? 'seleccionado' : 'seleccionados'}</span>
            </span>

            <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.2)', margin: '0 2px' }} />

            <button
              type="button"
              onClick={handleDuplicateSelected}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <Copy size={13} strokeWidth={2} />
              <span>Duplicar</span>
            </button>

            <button
              type="button"
              onClick={() => handleMoveSelected('up')}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                padding: '5px 11px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <ArrowUp size={13} strokeWidth={2.2} />
              <span>Subir</span>
            </button>

            <button
              type="button"
              onClick={() => handleMoveSelected('down')}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                padding: '5px 11px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <ArrowDown size={13} strokeWidth={2.2} />
              <span>Bajar</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedItemIds(new Set())}
              style={{
                background: 'rgba(239,68,68,0.22)',
                border: '1px solid rgba(239,68,68,0.4)',
                color: '#fca5a5',
                padding: '5px 11px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}
            >
              <X size={13} strokeWidth={2.2} />
              <span>Limpiar</span>
            </button>
          </div>
        )}

      </div>
      )}



      {/* ── Modal: Nueva / Editar empresa ── */}
      {showCreateCompanyModal && (
        isMobileView ? (
          <div className="quote-mobile-modal-overlay">
            <header className="quote-mobile-modal-header">
              <div className="quote-mobile-modal-title-block">
                <span className="quote-mobile-brand-tag">Catálogo de Empresas</span>
                <h2 className="quote-mobile-modal-title">
                  <Building2 size={18} strokeWidth={2.2} style={{ color: '#0f4c81' }} />
                  <span>{companyDraftId ? 'Editar Empresa' : 'Nueva Empresa'}</span>
                </h2>
                <span className="quote-mobile-modal-subtitle">
                  {companyDraftId
                    ? `Editando: ${companies.find(c => String(c.id) === String(companyDraftId))?.name || ''}`
                    : 'Registra una nueva empresa para usarla en cotizaciones'}
                </span>
              </div>
              <button
                type="button"
                className="qp-close-btn"
                onClick={resetCreateCompanyModal}
                style={{ width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36, padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} strokeWidth={2.4} />
              </button>
            </header>

            <div className="quote-mobile-modal-body">
              {/* Tarjeta 1: Datos Generales */}
              <div className="quote-mobile-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Datos de la Organización</span>
                  <label className="quote-mobile-switch">
                    <span className={`quote-mobile-switch-label ${companyDraftActive ? 'is-active' : ''}`}>
                      {companyDraftActive ? 'Empresa activa' : 'Inactiva'}
                    </span>
                    <div className={`quote-mobile-switch-track ${companyDraftActive ? 'is-active' : ''}`}>
                      <input
                        type="checkbox"
                        checked={companyDraftActive}
                        onChange={e => setCompanyDraftActive(e.target.checked)}
                      />
                      <div className="quote-mobile-switch-thumb" />
                    </div>
                  </label>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Nombre de la Organización *</span>
                  <input
                    type="text"
                    className="quote-mobile-search-input"
                    style={{ height: 42, minHeight: 42 }}
                    value={companyDraft.name}
                    onChange={e => setCompanyDraft(p => ({ ...p, name: e.target.value }))}
                    placeholder="Ej: Eventos del Lago, S.A."
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Encargado Principal</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42 }}
                      value={companyDraft.owner}
                      onChange={e => setCompanyDraft(p => ({ ...p, owner: e.target.value }))}
                      placeholder="Nombre completo"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Tipo de Evento</span>
                    <select
                      className="quote-mobile-pill-select"
                      style={{ width: '100%', height: 42, minHeight: 42, fontSize: 12.5 }}
                      value={companyDraft.eventType}
                      onChange={e => setCompanyDraft(p => ({ ...p, eventType: e.target.value }))}
                    >
                      <option value="Social">Social</option>
                      <option value="Corporativo">Corporativo</option>
                      <option value="Individual">Individual</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Tarjeta 2: Facturación & Contacto */}
              <div className="quote-mobile-card">
                <div className="quote-mobile-card-header">
                  <div>
                    <div className="quote-mobile-card-eyebrow">Datos Fiscales</div>
                    <h3 className="quote-mobile-card-title">Facturación y Contacto</h3>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Facturar A (Razón Social)</span>
                  <input
                    type="text"
                    className="quote-mobile-search-input"
                    style={{ height: 40, minHeight: 40 }}
                    value={companyDraft.businessName}
                    onChange={e => setCompanyDraft(p => ({ ...p, businessName: e.target.value }))}
                    placeholder="Nombre para facturación"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>NIT</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.nit}
                      onChange={e => setCompanyDraft(p => ({ ...p, nit: e.target.value }))}
                      placeholder="NIT"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Teléfono</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.phone}
                      onChange={e => setCompanyDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                      placeholder="Teléfono"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Correo</span>
                    <input
                      type="email"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.email}
                      onChange={e => setCompanyDraft(p => ({ ...p, email: e.target.value }))}
                      placeholder="correo@empresa.com"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Dirección</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={companyDraft.address}
                      onChange={e => setCompanyDraft(p => ({ ...p, address: e.target.value }))}
                      placeholder="Dirección sede"
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Observación</span>
                  <textarea
                    className="quote-mobile-search-input"
                    style={{ height: 50, minHeight: 50, padding: '8px 12px' }}
                    value={companyDraft.notes}
                    onChange={e => setCompanyDraft(p => ({ ...p, notes: e.target.value }))}
                    placeholder="Notas sobre la empresa..."
                  />
                </div>
              </div>

              {/* Tarjeta 3: Encargados Adicionales */}
              <div className="quote-mobile-card">
                <div className="quote-mobile-card-header">
                  <div>
                    <div className="quote-mobile-card-eyebrow">Contactos</div>
                    <h3 className="quote-mobile-card-title">Encargados de la Empresa</h3>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <input
                    type="text"
                    className="quote-mobile-search-input"
                    style={{ height: 38, minHeight: 38 }}
                    value={managerDraft.name}
                    onChange={e => setManagerDraft(p => ({ ...p, name: e.target.value }))}
                    placeholder="Nombre del nuevo encargado *"
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 38, minHeight: 38 }}
                      value={managerDraft.phone}
                      onChange={e => setManagerDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                      placeholder="Teléfono"
                    />
                    <input
                      type="email"
                      className="quote-mobile-search-input"
                      style={{ height: 38, minHeight: 38 }}
                      value={managerDraft.email}
                      onChange={e => setManagerDraft(p => ({ ...p, email: e.target.value }))}
                      placeholder="Correo"
                    />
                  </div>
                  <button
                    type="button"
                    className="quote-mobile-header-pill-btn"
                    style={{ height: 36, minHeight: 36, background: '#e8f1fb', color: '#0f4c81', borderColor: '#c7d8ea', justifyContent: 'center' }}
                    onClick={handleAddOrUpdateManagerDraft}
                  >
                    {editingManagerId ? '✓ Actualizar Encargado' : '+ Agregar Encargado'}
                  </button>
                </div>

                {/* Lista de Encargados Registrados */}
                {companyManagersDraft.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                    {companyManagersDraft.map(manager => (
                      <div key={manager.id || manager.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>{manager.name}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{manager.phone || '-'} • {manager.email || '-'}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="quote-mobile-header-pill-btn"
                            style={{ height: 28, minHeight: 28, padding: '0 8px' }}
                            onClick={() => handleEditManagerDraft(manager)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="quote-mobile-header-pill-btn"
                            style={{ height: 28, minHeight: 28, padding: '0 8px', color: '#dc2626', borderColor: '#fecaca', background: '#fff1f2' }}
                            onClick={() => handleRemoveManagerDraft(manager.id)}
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <footer className="quote-mobile-modal-footer">
              <button
                type="button"
                className="quote-mobile-sub-pill-btn"
                style={{ flex: 1 }}
                onClick={resetCreateCompanyModal}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="quote-mobile-btn-save-cta"
                style={{ flex: 1 }}
                disabled={creatingCompany || !companyDraft.name.trim()}
                onClick={handleCreateCompany}
              >
                <Save size={16} strokeWidth={2.4} />
                <span>{creatingCompany ? 'Guardando...' : 'Guardar Empresa'}</span>
              </button>
            </footer>
          </div>
        ) : (
        <div id="companyCreateBackdrop" onClick={e => e.preventDefault()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1000000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'auto' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#f6f9fd', borderRadius: 16, border: '1px solid #bcd0e8', boxShadow: '0 24px 60px rgba(15,23,42,.28)', width: 'min(1180px, 98vw)', maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '14px 20px', borderBottom: '1px solid #cbdced', background: '#ffffff', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: 8, background: companyDraftId ? '#f1f5f9' : '#eff6ff', color: companyDraftId ? '#475569' : '#2563eb' }}>
                    {companyDraftId ? <Pencil size={17} strokeWidth={2} /> : <Plus size={18} strokeWidth={2.2} />}
                  </span>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a' }}>{companyDraftId ? 'Editar empresa' : 'Nueva empresa'}</div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                      {companyDraftId
                        ? `Editando: ${companies.find(c => String(c.id) === String(companyDraftId))?.name || ''}`
                        : 'Registra una nueva empresa para usarla en la cotización'}
                    </div>
                  </div>
                </div>
                <button className="qp-close-btn" type="button" onClick={resetCreateCompanyModal} aria-label="Cerrar">
                  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="16" height="16">
                    <path d="M4 4l10 10M14 4l-10 10" />
                  </svg>
                </button>
              </div>

              <div style={{ padding: 18, overflow: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(280px, 1fr))', gap: '10px 24px' }}>
                  {companyDraftId && (
                    <label style={{ ...fieldLabel, gridColumn: '1 / -1', fontSize: 12, color: '#64748b', fontStyle: 'italic' }}>
                      Editando: {companies.find(c => String(c.id) === String(companyDraftId))?.name || ''} — los cambios se guardarán sobre esta empresa.
                    </label>
                  )}
                <div style={fieldLabel}>Estado
                  <label className="qp-switch-inline" style={{ color: '#334155', fontSize: 12, fontWeight: 800, textTransform: 'none', letterSpacing: 0 }}>
                    <input type="checkbox" checked={companyDraftActive} onChange={e => setCompanyDraftActive(e.target.checked)} />
                    <span>Empresa activa</span>
                  </label>
                </div>
                <label style={fieldLabel}>Nombre de la Organizacion<input style={fieldInput} value={companyDraft.name} onChange={e => setCompanyDraft(p => ({ ...p, name: e.target.value }))} placeholder="Ej: Eventos del Lago" /></label>
                <label style={fieldLabel}>Encargado de la Organizacion<input style={fieldInput} value={companyDraft.owner} onChange={e => setCompanyDraft(p => ({ ...p, owner: e.target.value }))} placeholder="Nombre del encargado principal" /></label>
                <label style={fieldLabel}>Correo<input style={fieldInput} type="email" value={companyDraft.email} onChange={e => setCompanyDraft(p => ({ ...p, email: e.target.value }))} placeholder="correo@empresa.com" /></label>
                <label style={fieldLabel}>NIT<input style={fieldInput} value={companyDraft.nit} onChange={e => setCompanyDraft(p => ({ ...p, nit: e.target.value }))} placeholder="NIT" /></label>
                <label style={fieldLabel}>Facturar A<input style={fieldInput} value={companyDraft.businessName} onChange={e => setCompanyDraft(p => ({ ...p, businessName: e.target.value }))} placeholder="Nombre para facturacion" /></label>
                <label style={fieldLabel}>Tipo Evento
                  <select style={fieldSelect} value={companyDraft.eventType} onChange={e => setCompanyDraft(p => ({ ...p, eventType: e.target.value }))}>
                    <option value="">Selecciona tipo</option>
                    <option value="Social">Social</option>
                    <option value="Corporativo">Corporativo</option>
                    <option value="Individual">Individual</option>
                  </select>
                </label>
                <label style={fieldLabel}>Direccion<input style={fieldInput} value={companyDraft.address} onChange={e => setCompanyDraft(p => ({ ...p, address: e.target.value }))} placeholder="Direccion" /></label>
                <label style={fieldLabel}>Telefono<input style={fieldInput} value={companyDraft.phone} onChange={e => setCompanyDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))} placeholder="Telefono" /></label>
                <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Observacion<textarea style={{ ...fieldInput, height: 58, paddingTop: 10, resize: 'vertical' }} value={companyDraft.notes} onChange={e => setCompanyDraft(p => ({ ...p, notes: e.target.value }))} placeholder="Alguna observacion" /></label>
              </div>

              <div style={{ marginTop: 12 }}>
                <label style={fieldLabel}>Record de la empresa</label>
                <div className="quoteTableWrap" style={{ maxHeight: 90 }}>
                  <table className="quoteTable">
                    <thead><tr><th>Codigo</th><th>Versiones</th><th>Fecha</th><th>Evento</th><th>Estado</th><th>Total</th></tr></thead>
                    <tbody><tr><td colSpan={6}>Sin movimientos registrados para esta empresa.</td></tr></tbody>
                  </table>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <label style={fieldLabel}>Encargados de la empresa</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(220px, 1fr))', gap: 8 }}>
                  <input style={fieldInput} value={managerDraft.name} onChange={e => setManagerDraft(p => ({ ...p, name: e.target.value }))} placeholder="Nombre del encargado" />
                  <input style={fieldInput} value={managerDraft.phone} onChange={e => setManagerDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))} placeholder="Telefono" />
                  <input style={fieldInput} type="email" value={managerDraft.email} onChange={e => setManagerDraft(p => ({ ...p, email: e.target.value }))} placeholder="Correo" />
                  <input style={fieldInput} value={managerDraft.address} onChange={e => setManagerDraft(p => ({ ...p, address: e.target.value }))} placeholder="Direccion (opcional)" />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button className="qp-btn" type="button" onClick={handleAddOrUpdateManagerDraft}>{editingManagerId ? 'Actualizar encargado' : '+ Encargado'}</button>
                </div>
                <div className="quoteTableWrap" style={{ marginTop: 8, maxHeight: 180 }}>
                  <table className="quoteTable">
                    <thead><tr><th>Nombre</th><th>Telefono</th><th>Correo</th><th>Direccion</th><th></th></tr></thead>
                    <tbody>
                      {!companyManagersDraft.length && <tr><td colSpan={5}>Sin encargados agregados.</td></tr>}
                      {companyManagersDraft.map(manager => (
                        <tr key={manager.id || manager.name}>
                          <td>{manager.name}</td>
                          <td>{manager.phone}</td>
                          <td>{manager.email}</td>
                          <td>{manager.address}</td>
                          <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                            <button className="qp-btn" type="button" style={{ minHeight: 28, padding: '0 8px', marginRight: 4 }} onClick={() => handleEditManagerDraft(manager)}>Editar</button>
                            <button className="qp-btn" type="button" style={{ minHeight: 28, padding: '0 8px', color: '#b91c1c', borderColor: '#fecaca', background: '#fff1f2' }} onClick={() => handleRemoveManagerDraft(manager.id)}>Quitar</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div style={{ padding: '14px 18px', borderTop: '1px solid #cbdced', background: '#f8fbff', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button className="qp-btn" type="button" disabled={!companyDraftId} onClick={() => setCompanyDraftActive(prev => !prev)}>{companyDraftActive ? 'Inhabilitar' : 'Reactivar'}</button>
              <button className="qp-btn-primary" type="button" disabled={creatingCompany} onClick={handleCreateCompany}>{creatingCompany ? 'Guardando...' : 'Guardar empresa'}</button>
            </div>
          </div>
        </div>
        )
      )}


      {/* ── Modal Rápido: + Agregar Encargado a Empresa Existente ── */}
      {showQuickManagerModal && selectedQuoteCompany && (
        <div id="quickManagerBackdrop" onClick={e => e.preventDefault()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000001, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #cbd5e1', boxShadow: '0 20px 50px rgba(0,0,0,0.3)', width: 'min(500px, 96vw)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>+ Agregar Encargado</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Empresa: <strong style={{ color: '#0f172a' }}>{selectedQuoteCompany.name}</strong></p>
              </div>
              <button className="qp-close-btn" type="button" onClick={() => setShowQuickManagerModal(false)} aria-label="Cerrar">✕</button>
            </div>
            <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={fieldLabel}>Nombre completo del encargado / contacto *</label>
                <input
                  style={fieldInput}
                  value={quickManagerDraft.name}
                  onChange={e => setQuickManagerDraft(p => ({ ...p, name: e.target.value }))}
                  placeholder="Ej: Lic. Carlos Hernández"
                  autoFocus
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={fieldLabel}>Teléfono</label>
                  <input
                    style={fieldInput}
                    value={quickManagerDraft.phone}
                    onChange={e => setQuickManagerDraft(p => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                    placeholder="Número directo"
                  />
                </div>
                <div>
                  <label style={fieldLabel}>Correo electrónico</label>
                  <input
                    style={fieldInput}
                    type="email"
                    value={quickManagerDraft.email}
                    onChange={e => setQuickManagerDraft(p => ({ ...p, email: e.target.value }))}
                    placeholder="correo@ejemplo.com"
                  />
                </div>
              </div>
              <div>
                <label style={fieldLabel}>Dirección / Departamento (opcional)</label>
                <input
                  style={fieldInput}
                  value={quickManagerDraft.address}
                  onChange={e => setQuickManagerDraft(p => ({ ...p, address: e.target.value }))}
                  placeholder="Ciudad o sede"
                />
              </div>
            </div>
            <div style={{ padding: '12px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="qp-btn" type="button" onClick={() => setShowQuickManagerModal(false)}>Cancelar</button>
              <button
                className="qp-btn-primary"
                type="button"
                disabled={savingQuickManager || !quickManagerDraft.name.trim()}
                onClick={handleSaveQuickManager}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {savingQuickManager ? 'Guardando...' : (
                  <>
                    <Check size={14} strokeWidth={2.5} />
                    <span>Guardar y asignar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Crear servicio */}
      {showCreateServiceModal && (
        isMobileView ? (
          <div className="quote-mobile-modal-overlay">
            <header className="quote-mobile-modal-header">
              <div className="quote-mobile-modal-title-block">
                <span className="quote-mobile-brand-tag">Catálogo de Servicios</span>
                <h2 className="quote-mobile-modal-title">
                  <Plus size={18} strokeWidth={2.2} style={{ color: '#0f4c81' }} />
                  <span>{serviceDraft.id ? 'Editar Servicio' : 'Nuevo Servicio'}</span>
                </h2>
                <span className="quote-mobile-modal-subtitle">
                  {serviceDraft.id ? `Editando: ${serviceDraft.name}` : 'Se agregará al catálogo de cotización'}
                </span>
              </div>
              <button
                type="button"
                className="qp-close-btn"
                onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }}
                style={{ width: 36, height: 36, minHeight: 36, maxHeight: 36, minWidth: 36, maxWidth: 36, padding: 0, borderRadius: 8, background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} strokeWidth={2.4} />
              </button>
            </header>

            {/* Pestañas Segmentadas: Formulario vs Servicios Registrados */}
            <div style={{ padding: '10px 14px 0 14px', background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
              <div className="quote-mobile-subtabs">
                <button
                  type="button"
                  className={`quote-mobile-subtab-btn ${serviceModalTab === 'nuevo' ? 'is-active' : ''}`}
                  onClick={() => setServiceModalTab('nuevo')}
                >
                  <Plus size={13} strokeWidth={2.4} />
                  <span>{serviceDraft.id ? 'Editar Servicio' : 'Nuevo Servicio'}</span>
                </button>
                <button
                  type="button"
                  className={`quote-mobile-subtab-btn ${serviceModalTab === 'registrados' ? 'is-active' : ''}`}
                  onClick={() => setServiceModalTab('registrados')}
                >
                  <ShoppingCart size={13} strokeWidth={2.2} />
                  <span>Registrados ({catalogServices.length})</span>
                </button>
              </div>
            </div>

            <div className="quote-mobile-modal-body">
              {serviceModalTab === 'nuevo' ? (
                <div className="quote-mobile-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Parámetros del Servicio</span>
                    <label className="quote-mobile-switch">
                      <span className={`quote-mobile-switch-label ${serviceDraft.active ? 'is-active' : ''}`}>
                        {serviceDraft.active ? 'Activo' : 'Inactivo'}
                      </span>
                      <div className={`quote-mobile-switch-track ${serviceDraft.active ? 'is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={serviceDraft.active}
                          onChange={e => setServiceDraft(p => ({ ...p, active: e.target.checked }))}
                        />
                        <div className="quote-mobile-switch-thumb" />
                      </div>
                    </label>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Nombre del Servicio *</span>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42 }}
                      value={serviceDraft.name}
                      onChange={e => setServiceDraft(p => ({ ...p, name: e.target.value }))}
                      placeholder="Ej: Banquete 3 Tiempos Gourmet"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Precio Base ({quote.currency === 'USD' ? '$' : 'Q'}) *</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="quote-mobile-search-input"
                        style={{ height: 42, minHeight: 42 }}
                        value={serviceDraft.price}
                        onChange={e => setServiceDraft(p => ({ ...p, price: e.target.value }))}
                        placeholder="Ej: 150.00"
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Modo Cantidad</span>
                      <select
                        className="quote-mobile-pill-select"
                        style={{ width: '100%', height: 42, minHeight: 42, fontSize: 12.5 }}
                        value={serviceDraft.quantityMode}
                        onChange={e => setServiceDraft(p => ({ ...p, quantityMode: e.target.value }))}
                      >
                        <option value="MANUAL">MANUAL (Editable)</option>
                        <option value="PAX">PAX (Por comensales)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Categoría</span>
                    <input
                      list="quoteServiceCategories"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={serviceDraft.category}
                      onChange={e => setServiceDraft(p => ({ ...p, category: e.target.value, subcategory: '' }))}
                      placeholder="Ej: Alimentos & Bebidas"
                    />
                    <datalist id="quoteServiceCategories">
                      {serviceCategories.map(category => <option key={category} value={category} />)}
                    </datalist>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Subcategoría</span>
                    <input
                      list="quoteServiceSubcategories"
                      className="quote-mobile-search-input"
                      style={{ height: 40, minHeight: 40 }}
                      value={serviceDraft.subcategory}
                      onChange={e => setServiceDraft(p => ({ ...p, subcategory: e.target.value }))}
                      placeholder="Seleccione o escriba subcategoría"
                    />
                    <datalist id="quoteServiceSubcategories">
                      {serviceSubcategories.map(subcategory => <option key={subcategory} value={subcategory} />)}
                    </datalist>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Descripción</span>
                    <textarea
                      className="quote-mobile-search-input"
                      style={{ height: 60, minHeight: 60, padding: '8px 12px' }}
                      value={serviceDraft.description}
                      onChange={e => setServiceDraft(p => ({ ...p, description: e.target.value }))}
                      placeholder="Detalle o especificación técnica del servicio..."
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {/* Buscador de Servicios Registrados */}
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="quote-mobile-search-input"
                      style={{ height: 42, minHeight: 42, paddingLeft: 12 }}
                      value={registeredServiceSearch}
                      onChange={e => setRegisteredServiceSearch(e.target.value)}
                      placeholder="Buscar entre servicios registrados..."
                    />
                  </div>

                  {/* Listado de Tarjetas */}
                  {catalogServices
                    .filter(s => {
                      if (!registeredServiceSearch.trim()) return true;
                      const q = registeredServiceSearch.toLowerCase();
                      return (
                        s.name?.toLowerCase().includes(q) ||
                        s.category?.toLowerCase().includes(q) ||
                        s.subcategory?.toLowerCase().includes(q)
                      );
                    })
                    .map(service => (
                      <div key={service.id} className="quote-mobile-service-item-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                          <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>{service.name}</span>
                          <span style={{
                            fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 4,
                            background: service.active === false ? '#fee2e2' : '#dcfce7',
                            color: service.active === false ? '#991b1b' : '#166534'
                          }}>
                            {service.active === false ? 'Inactivo' : 'Activo'}
                          </span>
                        </div>

                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {service.category || 'Sin categoría'} {service.subcategory ? `• ${service.subcategory}` : ''}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                          <span style={{ fontSize: 14, fontWeight: 900, color: '#0f4c81' }}>
                            {moneyGT(service.price, quote.currency)}
                          </span>
                          <button
                            type="button"
                            className="quote-mobile-header-pill-btn"
                            style={{ height: 30, minHeight: 30, padding: '0 10px', background: '#e8f1fb', color: '#0f4c81', borderColor: '#c7d8ea' }}
                            onClick={() => {
                              handleEditServiceDraft(service);
                              setServiceModalTab('nuevo');
                            }}
                          >
                            <Pencil size={11} strokeWidth={2} />
                            <span>Editar</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <footer className="quote-mobile-modal-footer">
              {serviceModalTab === 'nuevo' ? (
                <>
                  {serviceDraft.id && (
                    <button
                      type="button"
                      className="quote-mobile-sub-pill-btn"
                      style={{ flex: 1, borderColor: serviceDraft.active ? '#fecaca' : '#bbf7d0', color: serviceDraft.active ? '#dc2626' : '#16a34a' }}
                      onClick={handleToggleServiceActive}
                    >
                      {serviceDraft.active ? 'Inhabilitar' : 'Reactivar'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="quote-mobile-sub-pill-btn"
                    style={{ flex: 1 }}
                    onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="quote-mobile-btn-save-cta"
                    style={{ flex: 1 }}
                    onClick={handleSaveServiceDraft}
                  >
                    <Save size={16} strokeWidth={2.4} />
                    <span>Guardar</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="quote-mobile-btn-save-cta"
                  onClick={() => {
                    resetServiceDraft();
                    setServiceModalTab('nuevo');
                  }}
                >
                  <Plus size={16} strokeWidth={2.4} />
                  <span>+ Crear Nuevo Servicio</span>
                </button>
              )}
            </footer>
          </div>
        ) : (
        <div id="serviceCreateBackdrop" onClick={e => e.preventDefault()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1000000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'auto' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#f6f9fd', borderRadius: 16, border: '1px solid #bcd0e8', boxShadow: '0 24px 60px rgba(15,23,42,.28)', width: 'min(900px, 96vw)', maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #cbdced', background: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div><div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a' }}>Nuevo servicio</div><div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>Se agregara al catalogo de cotizacion</div></div>
              <button className="qp-close-btn" type="button" onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }} aria-label="Cerrar">
                <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="16" height="16">
                  <path d="M4 4l10 10M14 4l-10 10" />
                </svg>
              </button>
            </div>
            <div style={{ padding: 18, overflow: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(240px, 1fr))', gap: '10px 14px' }}>
                <label style={fieldLabel}>Servicio existente<select style={fieldSelect} value={serviceDraft.id} onChange={e => { const service = catalogServices.find(item => String(item.id || '') === String(e.target.value || '')); if (service) handleEditServiceDraft(service); else resetServiceDraft(); }}><option value="">Crear nuevo servicio</option>{catalogServices.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
                <div style={fieldLabel}>Estado<label className="qp-switch-inline" style={{ color: '#334155', fontSize: 12, fontWeight: 800, textTransform: 'none', letterSpacing: 0 }}><input type="checkbox" checked={serviceDraft.active} onChange={e => setServiceDraft(p => ({ ...p, active: e.target.checked }))} /><span>Servicio activo</span></label></div>
                <label style={fieldLabel}>Nombre del servicio<input style={fieldInput} value={serviceDraft.name} onChange={e => setServiceDraft(p => ({ ...p, name: e.target.value }))} placeholder="Ej: Catering premium" /></label>
                <label style={fieldLabel}>Precio base<input style={fieldInput} type="number" min="0" step="0.01" value={serviceDraft.price} onChange={e => setServiceDraft(p => ({ ...p, price: e.target.value }))} placeholder="Ej: 150.00" /></label>
                <label style={fieldLabel}>Categoria<input list="quoteServiceCategories" style={fieldInput} value={serviceDraft.category} onChange={e => setServiceDraft(p => ({ ...p, category: e.target.value, subcategory: '' }))} placeholder="Ej: Alimentos & Bebidas" /><datalist id="quoteServiceCategories">{serviceCategories.map(category => <option key={category} value={category} />)}</datalist></label>
                <label style={fieldLabel}>Subcategoria<input list="quoteServiceSubcategories" style={fieldInput} value={serviceDraft.subcategory} onChange={e => setServiceDraft(p => ({ ...p, subcategory: e.target.value }))} placeholder="Seleccione subcategoria" /><datalist id="quoteServiceSubcategories">{serviceSubcategories.map(subcategory => <option key={subcategory} value={subcategory} />)}</datalist></label>
                <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Modo de cantidad<select style={fieldSelect} value={serviceDraft.quantityMode} onChange={e => setServiceDraft(p => ({ ...p, quantityMode: e.target.value }))}><option value="MANUAL">MANUAL (cantidad editable)</option><option value="PAX">PAX (calculado por no. de personas)</option></select></label>
                <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Descripcion<textarea style={{ ...fieldInput, height: 58, paddingTop: 10, resize: 'vertical' }} value={serviceDraft.description} onChange={e => setServiceDraft(p => ({ ...p, description: e.target.value }))} placeholder="Descripcion del servicio" /></label>
              </div>
              <div style={{ marginTop: 12 }}><label style={fieldLabel}>Servicios registrados</label><div className="quoteTableWrap" style={{ maxHeight: 260 }}><table className="quoteTable"><thead><tr><th>Servicio</th><th>Categoria</th><th>Subcategoria</th><th>Precio</th><th>Estado</th><th></th></tr></thead><tbody>{catalogServices.map(service => (<tr key={service.id}><td>{service.name}</td><td>{service.category || '-'}</td><td>{service.subcategory || '-'}</td><td>{Number(service.price || 0).toFixed(2)}</td><td>{service.active === false ? 'Inactivo' : 'Activo'}</td><td style={{ textAlign: 'right' }}><button className="qp-btn" type="button" style={{ minHeight: 28, padding: '0 10px' }} onClick={() => handleEditServiceDraft(service)}>Editar</button></td></tr>))}{!catalogServices.length && <tr><td colSpan={6}>Sin servicios registrados.</td></tr>}</tbody></table></div></div>
            </div>
            <div style={{ padding: '14px 18px', borderTop: '1px solid #cbdced', background: '#f8fbff', display: 'flex', justifyContent: 'space-between', gap: 8 }}><button className="qp-btn" type="button" disabled={!serviceDraft.id} onClick={handleToggleServiceActive}>{serviceDraft.active ? 'Inhabilitar' : 'Reactivar'}</button><div style={{ display: 'flex', gap: 8 }}><button className="qp-btn" type="button" onClick={() => { setShowCreateServiceModal(false); resetServiceDraft(); }}>Cancelar</button><button className="qp-btn-primary" type="button" onClick={handleSaveServiceDraft}>Guardar servicio</button></div></div>
          </div>
        </div>
        )
      )}


      {/* ── Modal: Gestión Ejecutiva de Anticipos ── */}
      {showAdvancesModal && createPortal(
        <div
          className="qav-modal-backdrop"
          id="quoteAdvanceBackdrop"
        >
          <div
            className="qav-modal-container"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quoteAdvanceTitle"
            onClick={e => e.stopPropagation()}
          >
            {renderExecutiveAdvancesContent({ isInline: false })}
          </div>
        </div>,
        document.body
      )}
      {renderPreviewVoucherModal()}

      {/* ── Modal: Respaldo y Restauración JSON de Emergencia ── */}
      {showJsonBackupModal && createPortal(
        <div
          id="quoteJsonBackupBackdrop"
          onClick={() => setShowJsonBackupModal(false)}
        >
          <div
            className="qjb-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quoteJsonBackupTitle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="qjb-header">
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#2563eb' }}>
                  Protección de Cotización
                </div>
                <h3 id="quoteJsonBackupTitle" style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                  Respaldo y Restauración JSON
                </h3>
              </div>
              <button
                type="button"
                className="qjb-btn is-close"
                aria-label="Cerrar"
                onClick={() => setShowJsonBackupModal(false)}
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>

            <div className="qjb-body">
              <div className="qjb-card">
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  1. Exportar respaldo actual
                </div>
                <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                  Guarda una copia exacta de tu carrito ({(quote.items || []).length} servicio{(quote.items || []).length === 1 ? '' : 's'}), descuentos, propina y datos de cliente en caso de pérdida de red.
                </div>
                <div className="qjb-btn-row">
                  <button
                    type="button"
                    className="qjb-btn is-emerald"
                    onClick={() => {
                      if (downloadQuoteJsonBackup(quote)) {
                        toast.success('Archivo .json descargado.');
                      } else {
                        toast.error('No se pudo descargar el archivo .json.');
                      }
                    }}
                  >
                    <FileDown size={14} strokeWidth={2.2} />
                    <span>Descargar archivo (.json)</span>
                  </button>
                  <button
                    type="button"
                    className="qjb-btn"
                    onClick={async () => {
                      try {
                        await copyQuoteJsonBackup(quote);
                        toast.success('Respaldo JSON copiado al portapapeles.');
                      } catch (_) {
                        toast.error('No se pudo copiar al portapapeles.');
                      }
                    }}
                  >
                    <Copy size={14} strokeWidth={2.1} />
                    <span>Copiar al portapapeles</span>
                  </button>
                </div>
              </div>

              <div className="qjb-card" style={{ background: '#ffffff' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                    2. Restaurar desde archivo o texto JSON
                  </div>
                  <button
                    type="button"
                    className="qjb-btn"
                    style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                    onClick={() => restoreFileInputRef.current?.click()}
                  >
                    <UploadCloud size={14} strokeWidth={2.1} />
                    <span>Subir archivo .json</span>
                  </button>
                  <input
                    ref={restoreFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={handleJsonFileChange}
                  />
                </div>

                <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.4 }}>
                  Pega aquí el respaldo JSON que copiaste o sube el archivo <code>.json</code>. Se restaurarán servicios, cantidades, descuentos, propina, moneda, notas y cliente; el <strong>código de cotización, abonos reales e historial</strong> de esta reserva se mantienen protegidos.
                </div>

                <textarea
                  className="qjb-textarea"
                  placeholder='Pega aquí tu respaldo JSON (ej. { "items": [...] })...'
                  value={restoreJsonText ?? ''}
                  onChange={(e) => setRestoreJsonText(e.target.value)}
                />

                {parsedJsonBackup.error && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: 12, fontWeight: 600 }}>
                    <AlertTriangle size={14} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                    <span>{parsedJsonBackup.error}</span>
                  </div>
                )}

                {parsedJsonBackup.summary && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '9px 11px', borderRadius: 9, background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <CheckCircle2 size={14} strokeWidth={2.2} />
                      <span>Respaldo listo para restaurar</span>
                    </div>
                    <div>
                      <strong>{parsedJsonBackup.summary.itemCount}</strong> servicio{parsedJsonBackup.summary.itemCount === 1 ? '' : 's'}
                      {' · '}Subtotal estimado: <strong>{moneyGT(parsedJsonBackup.summary.subtotalEst, parsedJsonBackup.summary.currency)}</strong>
                      {' · '}Cliente: <strong>{parsedJsonBackup.summary.companyName}</strong>
                      {parsedJsonBackup.summary.sourceCode ? ` · Origen: ${parsedJsonBackup.summary.sourceCode}` : ''}
                    </div>
                  </div>
                )}

                <div className="qjb-btn-row" style={{ justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    className="qjb-btn"
                    onClick={() => {
                      setRestoreJsonText('');
                      setShowJsonBackupModal(false);
                    }}
                  >
                    <span>Cancelar</span>
                  </button>
                  <button
                    type="button"
                    className="qjb-btn is-primary"
                    disabled={!parsedJsonBackup.candidate}
                    onClick={handleApplyJsonBackup}
                  >
                    <RotateCcw size={14} strokeWidth={2.2} />
                    <span>Restaurar al carrito</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

    </>
  );
}


