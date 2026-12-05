import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import toast from 'react-hot-toast';
import Swal from 'sweetalert2';
import { loadState as loadCrmState, addEventAdvanceApi, updateEventAdvanceApi, deleteEventAdvanceApi } from '../../services/stateService';
import eventService from '../../services/eventService';
import authService from '../../services/authService';
import { STATUS_META } from '../calendar/constants';
import { getEventSeriesFinancialMeta, getQuoteFinancialAmounts } from './components/eventSeriesUtils';
import { compressEvidenceFile } from '../../utils/imageUtils';
import { Download, ArrowLeft } from 'lucide-react';
import BentoSelect from '../../components/BentoSelect';
import { exportContabilidadExcel, printEventStatementDoc, printCompanyStatementDoc } from './contabilidad/contabilidadExportPrint';
import ContabilidadDesktopView from './contabilidad/ContabilidadDesktopView';
import ContabilidadMobileView from './contabilidad/ContabilidadMobileView';
import ContabilidadEventStatementModal from './contabilidad/ContabilidadEventStatementModal';
import ContabilidadSubModals from './contabilidad/ContabilidadSubModals';

export default function ReportsContabilidad({ onClose }) {
  const { events, users, refreshEvent } = useOutletContext();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const [companies, setCompanies] = useState([]);
  
  // ── Búsqueda bajo demanda (con tecla Enter o botón Buscar) ──
  const [searchDraft, setSearchDraft] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  // ── Filtros Secundarios ──
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sellerFilter, setSellerFilter] = useState(''); // ID del vendedor
  const [statusTab, setStatusTab] = useState('ALL'); // ALL, OVERDUE, DUE_SOON, UP_TO_DATE, CREDIT
  const [statusFilter, setStatusFilter] = useState(''); // Estado del evento
  const [salonFilter, setSalonFilter] = useState('');
  const [institutionTypeFilter, setInstitutionTypeFilter] = useState('');

  // ── Paginación y Ordenamiento ──
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('PENDING_DESC'); // PENDING_DESC, PENDING_ASC, NET_DESC, NAME_ASC, DUE_ASC

  // ── Expansión y Modales ──
  const [expandedAccounts, setExpandedAccounts] = useState(new Set());
  const [accountDetailTab, setAccountDetailTab] = useState({});
  const getDetailTab = (key) => accountDetailTab[key] || 'events';
  const setDetailTab = (key, tab) => setAccountDetailTab(prev => ({ ...prev, [key]: tab }));
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const hasActiveFilters = Boolean(appliedSearch || sellerFilter || dateFrom || dateTo || statusTab !== 'ALL' || salonFilter || institutionTypeFilter);
  const [activeStatementCompanyId, setActiveStatementCompanyId] = useState(null);
  const [activeEventStatementRow, setActiveEventStatementRow] = useState(null);
  const [previewVoucher, setPreviewVoucher] = useState(null);

  // ── Gestión de Pagos / Abonos en Modal ──
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const [advanceForm, setAdvanceForm] = useState({
    amount: '',
    date: todayISO(),
    paymentType: 'Transferencia',
    voucherNumber: '',
    description: '',
    userId: '',
    userName: '',
    evidenceName: '',
  });
  const [advanceEvidenceFile, setAdvanceEvidenceFile] = useState(null);
  const [advanceEditingId, setAdvanceEditingId] = useState('');
  const [advanceEvidenceInputKey, setAdvanceEvidenceInputKey] = useState(0);
  const [savingAdvance, setSavingAdvance] = useState(false);
  const [showAdvanceForm, setShowAdvanceForm] = useState(false);
  const advanceFormRef = useRef(null);

  const resetAdvanceForm = useCallback(() => {
    const curUser = authService.getCurrentUser() || {};
    const defaultUserId = curUser.id ? String(curUser.id) : (activeEventStatementRow?.userId ? String(activeEventStatementRow.userId) : '');
    const defaultUserName = curUser.fullName || curUser.name || activeEventStatementRow?.userName || 'Usuario Contabilidad';

    setAdvanceEditingId('');
    setAdvanceEvidenceFile(null);
    setAdvanceEvidenceInputKey(k => k + 1);
    setAdvanceForm({
      amount: '',
      date: todayISO(),
      paymentType: 'Transferencia',
      voucherNumber: '',
      description: '',
      userId: defaultUserId,
      userName: defaultUserName,
      evidenceName: '',
    });
  }, [activeEventStatementRow?.userId, activeEventStatementRow?.userName]);

  // ── Atajos de Teclado (Ctrl+K para buscar, Escape para cerrar modales) ──
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (previewVoucher) {
          setPreviewVoucher(null);
        } else if (activeEventStatementRow) {
          setActiveEventStatementRow(null);
        } else if (activeStatementCompanyId) {
          setActiveStatementCompanyId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewVoucher, activeEventStatementRow, activeStatementCompanyId]);

  // Al abrir una nueva hoja de evento, resetear el formulario de abonos
  useEffect(() => {
    if (activeEventStatementRow) {
      resetAdvanceForm();
    }
  }, [activeEventStatementRow?.id, resetAdvanceForm]);

  const handleStartEditAdvance = (adv) => {
    const curUser = authService.getCurrentUser() || {};
    const defaultUserId = curUser.id ? String(curUser.id) : (activeEventStatementRow?.userId ? String(activeEventStatementRow.userId) : '');
    const defaultUserName = curUser.fullName || curUser.name || activeEventStatementRow?.userName || 'Usuario Contabilidad';

    setAdvanceEditingId(adv.id);
    setAdvanceForm({
      amount: adv.amount ? String(adv.amount) : '',
      date: adv.date || todayISO(),
      paymentType: adv.paymentType || 'Transferencia',
      voucherNumber: adv.voucherNumber || '',
      description: adv.description || '',
      userId: adv.createdByUserId || adv.userId || defaultUserId,
      userName: adv.createdByName || adv.userName || defaultUserName,
      evidenceName: adv.evidenceName || '',
    });
    setAdvanceEvidenceFile(null);
    setShowAdvanceForm(true);
    setTimeout(() => {
      advanceFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const handleFillPendingBalance = () => {
    if (!activeEventStatementRow) return;
    const mFin = getQuoteFinancialAmounts(activeEventStatementRow.quote, activeEventStatementRow.exchangeRate);
    const mTotal = Number(activeEventStatementRow.total) > 0 ? Number(activeEventStatementRow.total) : mFin.totalGtq;
    const mAdvTotal = Number(activeEventStatementRow.advancesTotal) || 0;
    const pending = Math.max(0, mTotal - mAdvTotal);
    if (pending > 0) {
      setAdvanceForm(prev => ({
        ...prev,
        amount: activeEventStatementRow.isUsd
          ? Number((pending / (activeEventStatementRow.exchangeRate || 1)).toFixed(2))
          : Number(pending.toFixed(2)),
        description: prev.description || 'Cancelación de saldo pendiente'
      }));
    }
  };

  const handleSaveAdvanceInModal = async () => {
    if (savingAdvance || !activeEventStatementRow) return;

    const amount = Number(advanceForm.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      toast.error('Ingresa un monto válido mayor a 0');
      return;
    }

    const date = String(advanceForm.date || '').trim();
    if (!date) {
      toast.error('La fecha del abono es requerida');
      return;
    }

    const paymentType = String(advanceForm.paymentType || 'Transferencia').trim();
    const voucherNumber = String(advanceForm.voucherNumber || '').trim();
    const description = String(advanceForm.description || '').trim();

    if (paymentType !== 'Efectivo' && !voucherNumber) {
      toast.error(`El No. de boleta / referencia es requerido para pago por ${paymentType}`);
      return;
    }

    if (!description) {
      toast.error('Ingresa un concepto o descripción del abono');
      return;
    }

    let evidenceDataUrl = '';
    let evidenceName = '';
    let evidenceType = '';

    if (advanceEvidenceFile) {
      if (Number(advanceEvidenceFile.size || 0) > 10 * 1024 * 1024) {
        toast.error('El comprobante supera el límite de 10 MB');
        return;
      }
      try {
        const processed = await compressEvidenceFile(advanceEvidenceFile);
        evidenceDataUrl = processed.dataUrl;
        evidenceName = String(processed.name || '').trim();
        evidenceType = String(processed.type || '').trim();
      } catch (err) {
        console.error('Error al procesar comprobante:', err);
        toast.error('Error al procesar la imagen del comprobante');
        return;
      }
    }

    const user = authService.getCurrentUser() || {};
    const currentActorId = user.id || 'system';
    const currentActorName = user.fullName || user.name || 'Usuario Contabilidad';

    const actorId = String(advanceForm.userId || currentActorId).trim();
    const actorName = String(advanceForm.userName || currentActorName).trim();

    const targetEventId = activeEventStatementRow.actionEventId || activeEventStatementRow.id;
    const targetEvent = events?.find(ev => String(ev.id) === String(targetEventId)) ||
                        events?.find(ev => String(ev.id) === String(activeEventStatementRow.id));

    if (!targetEvent) {
      toast.error('No se encontró el evento en la base de datos');
      return;
    }

    setSavingAdvance(true);

    try {
      // Consolidar todos los anticipos conocidos de todas las fuentes disponibles
      const advancesMap = new Map();
      if (Array.isArray(targetEvent.quote?.advances)) {
        for (const a of targetEvent.quote.advances) {
          if (a && a.id) advancesMap.set(String(a.id), { ...a });
        }
      }
      if (Array.isArray(activeEventStatementRow.advances)) {
        for (const a of activeEventStatementRow.advances) {
          if (a && a.id) advancesMap.set(String(a.id), { ...a });
        }
      }
      if (Array.isArray(activeEventStatementRow.quote?.advances)) {
        for (const a of activeEventStatementRow.quote.advances) {
          if (a && a.id) advancesMap.set(String(a.id), { ...a });
        }
      }

      let currentAdvances = Array.from(advancesMap.values());

      if (advanceEditingId) {
        const idx = currentAdvances.findIndex(a => String(a.id) === String(advanceEditingId));
        if (idx >= 0) {
          const prev = currentAdvances[idx];
          currentAdvances[idx] = {
            ...prev,
            amount,
            paymentType,
            date,
            voucherNumber,
            description,
            createdByUserId: actorId || prev.createdByUserId,
            createdByName: actorName || prev.createdByName,
            evidenceDataUrl: evidenceDataUrl || prev.evidenceDataUrl || '',
            evidenceName: evidenceName || prev.evidenceName || '',
            evidenceType: evidenceType || prev.evidenceType || '',
            updatedAt: new Date().toISOString(),
            updatedByUserId: currentActorId,
            updatedByName: currentActorName,
          };
        } else {
          currentAdvances.push({
            id: String(advanceEditingId),
            amount,
            paymentType,
            date,
            voucherNumber,
            description,
            evidenceDataUrl,
            evidenceName,
            evidenceType,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            createdByUserId: actorId,
            createdByName: actorName,
          });
        }
      } else {
        currentAdvances.push({
          id: `adv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          amount,
          paymentType,
          date,
          voucherNumber,
          description,
          evidenceDataUrl,
          evidenceName,
          evidenceType,
          createdAt: new Date().toISOString(),
          createdByUserId: actorId,
          createdByName: actorName,
        });
      }

      const currentQuote = {
        ...(activeEventStatementRow.quote || {}),
        ...(targetEvent.quote || {})
      };

      const advanceLogs = Array.isArray(currentQuote.advanceLogs) ? [...currentQuote.advanceLogs] : [];
      advanceLogs.push({
        id: `advlog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        actorName: currentActorName,
        actorId: currentActorId,
        tone: advanceEditingId ? 'edited' : 'added',
        label: advanceEditingId ? 'Editado' : 'Agregado',
        change: `${advanceEditingId ? 'Editado' : 'Registrado'} abono de Q ${amount.toFixed(2)} (${paymentType} ${voucherNumber ? '#' + voucherNumber : ''}) - Aplicado por: ${actorName} - ${description}`
      });

      const finAmounts = getQuoteFinancialAmounts(currentQuote, activeEventStatementRow.exchangeRate);
      const effectiveQuoteTotal = finAmounts.rawTotal > 0 ? finAmounts.rawTotal : Number(currentQuote.total || 0);
      const effectiveQuoteTotalGtq = finAmounts.totalGtq > 0 ? finAmounts.totalGtq : Number(currentQuote.totalGtq || 0);
      const effectiveQuoteSubtotal = finAmounts.rawSubtotal > 0 ? finAmounts.rawSubtotal : Number(currentQuote.subtotal || 0);
      const effectiveQuoteSubtotalGtq = finAmounts.subtotalGtq > 0 ? finAmounts.subtotalGtq : Number(currentQuote.subtotalGtq || 0);

      const updatedQuote = {
        ...currentQuote,
        total: effectiveQuoteTotal,
        totalGtq: effectiveQuoteTotalGtq,
        subtotal: effectiveQuoteSubtotal,
        subtotalGtq: effectiveQuoteSubtotalGtq,
        advances: currentAdvances,
        advanceLogs
      };

      try {
        if (advanceEditingId) {
          await updateEventAdvanceApi(targetEvent.id, advanceEditingId, {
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
        } else {
          const newAdvId = currentAdvances[currentAdvances.length - 1]?.id;
          await addEventAdvanceApi(targetEvent.id, {
            id: newAdvId,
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
        }
      } catch (atomicErr) {
        console.warn('Advertencia en endpoint atómico de anticipos:', atomicErr);
      }

      await eventService.saveQuote(targetEvent.id, updatedQuote);
      if (typeof refreshEvent === 'function') {
        refreshEvent(targetEvent.id).catch(() => {});
      }

      const sortedAdvances = currentAdvances.slice().sort((a, b) => {
        const d = String(a.date || "").localeCompare(String(b.date || ""));
        if (d !== 0) return d;
        return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
      });
      const rawAdvTotal = sortedAdvances.reduce((sum, item) => sum + Math.max(0, Number(item.amount || 0)), 0);
      const isUsd = !!activeEventStatementRow.isUsd;
      const rate = activeEventStatementRow.exchangeRate || 1;
      const advTotal = isUsd ? Math.round(rawAdvTotal * rate * 100) / 100 : rawAdvTotal;
      const totalGtq = effectiveQuoteTotalGtq > 0 ? effectiveQuoteTotalGtq : (Number(activeEventStatementRow.total) || 0);
      const delta = totalGtq - advTotal;

      setActiveEventStatementRow(prev => ({
        ...prev,
        quote: updatedQuote,
        total: totalGtq,
        advances: sortedAdvances,
        advancesCount: sortedAdvances.length,
        advancesTotal: advTotal,
        delta,
        balancePending: Math.max(0, delta),
        creditBalance: Math.max(0, -delta),
      }));

      toast.success(advanceEditingId ? 'Abono actualizado exitosamente ✓' : 'Abono registrado exitosamente ✓');
      resetAdvanceForm();
      setShowAdvanceForm(false);
    } catch (err) {
      console.error('Error al guardar abono:', err);
      toast.error('Error al guardar el abono: ' + (err.message || 'Error interno'));
    } finally {
      setSavingAdvance(false);
    }
  };

  const handleDeleteAdvanceInModal = async (advanceId) => {
    if (!activeEventStatementRow) return;

    const result = await Swal.fire({
      title: '¿Eliminar este abono?',
      text: 'Este pago se restará del total cobrado y modificará el saldo pendiente del evento.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b'
    });

    if (!result.isConfirmed) return;

    const targetEventId = activeEventStatementRow.actionEventId || activeEventStatementRow.id;
    const targetEvent = events?.find(ev => String(ev.id) === String(targetEventId)) ||
                        events?.find(ev => String(ev.id) === String(activeEventStatementRow.id)) ||
                        activeEventStatementRow;

    if (!targetEvent) {
      toast.error('No se encontró el evento.');
      return;
    }

    try {
      const user = authService.getCurrentUser() || {};
      const actorId = user.id || 'system';
      const actorName = user.fullName || user.name || 'Usuario Contabilidad';

      // Consolidar todos los anticipos conocidos antes de borrar
      const advancesMap = new Map();
      if (Array.isArray(targetEvent.quote?.advances)) {
        for (const a of targetEvent.quote.advances) {
          if (a && a.id) advancesMap.set(String(a.id), { ...a });
        }
      }
      if (Array.isArray(activeEventStatementRow.advances)) {
        for (const a of activeEventStatementRow.advances) {
          if (a && a.id) advancesMap.set(String(a.id), { ...a });
        }
      }
      if (Array.isArray(activeEventStatementRow.quote?.advances)) {
        for (const a of activeEventStatementRow.quote.advances) {
          if (a && a.id) advancesMap.set(String(a.id), { ...a });
        }
      }

      advancesMap.delete(String(advanceId));
      const currentAdvances = Array.from(advancesMap.values());

      const currentQuote = {
        ...(activeEventStatementRow.quote || {}),
        ...(targetEvent.quote || {})
      };
      const advanceLogs = Array.isArray(currentQuote.advanceLogs) ? [...currentQuote.advanceLogs] : [];

      advanceLogs.push({
        id: `advlog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        actorName,
        actorId,
        tone: 'deleted',
        label: 'Eliminado',
        change: 'Abono eliminado del evento'
      });

      const finAmounts = getQuoteFinancialAmounts(currentQuote, activeEventStatementRow.exchangeRate);
      const effectiveQuoteTotal = finAmounts.rawTotal > 0 ? finAmounts.rawTotal : Number(currentQuote.total || 0);
      const effectiveQuoteTotalGtq = finAmounts.totalGtq > 0 ? finAmounts.totalGtq : Number(currentQuote.totalGtq || 0);
      const effectiveQuoteSubtotal = finAmounts.rawSubtotal > 0 ? finAmounts.rawSubtotal : Number(currentQuote.subtotal || 0);
      const effectiveQuoteSubtotalGtq = finAmounts.subtotalGtq > 0 ? finAmounts.subtotalGtq : Number(currentQuote.subtotalGtq || 0);

      const updatedQuote = {
        ...currentQuote,
        total: effectiveQuoteTotal,
        totalGtq: effectiveQuoteTotalGtq,
        subtotal: effectiveQuoteSubtotal,
        subtotalGtq: effectiveQuoteSubtotalGtq,
        advances: currentAdvances,
        advanceLogs
      };

      try {
        await deleteEventAdvanceApi(targetEvent.id, advanceId, {
          actorId,
          actorName,
          reason: 'Eliminado desde Estado de Cuenta Contable'
        });
      } catch (atomicDelErr) {
        console.warn('Advertencia en eliminación atómica de anticipo:', atomicDelErr);
      }

      await eventService.saveQuote(targetEvent.id, updatedQuote);
      if (typeof refreshEvent === 'function') {
        refreshEvent(targetEvent.id).catch(() => {});
      }

      const sortedAdvances = currentAdvances.slice().sort((a, b) => {
        const d = String(a.date || "").localeCompare(String(b.date || ""));
        if (d !== 0) return d;
        return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
      });
      const rawAdvTotal = sortedAdvances.reduce((sum, item) => sum + Math.max(0, Number(item.amount || 0)), 0);
      const isUsd = !!activeEventStatementRow.isUsd;
      const rate = activeEventStatementRow.exchangeRate || 1;
      const advTotal = isUsd ? Math.round(rawAdvTotal * rate * 100) / 100 : rawAdvTotal;
      const totalGtq = effectiveQuoteTotalGtq > 0 ? effectiveQuoteTotalGtq : (Number(activeEventStatementRow.total) || 0);
      const delta = totalGtq - advTotal;

      setActiveEventStatementRow(prev => ({
        ...prev,
        quote: updatedQuote,
        total: totalGtq,
        advances: sortedAdvances,
        advancesCount: sortedAdvances.length,
        advancesTotal: advTotal,
        delta,
        balancePending: Math.max(0, delta),
        creditBalance: Math.max(0, -delta),
      }));

      if (String(advanceEditingId) === String(advanceId)) {
        resetAdvanceForm();
        setShowAdvanceForm(false);
      }

      toast.success('Abono eliminado correctamente');
    } catch (err) {
      console.error('Error al eliminar abono:', err);
      toast.error('No se pudo eliminar el abono');
    }
  };

  // ── Cargar empresas al montar ──
  useEffect(() => {
    let active = true;
    const loadCompanies = async () => {
      try {
        const response = await loadCrmState({ cacheBust: false });
        if (active) {
          setCompanies(response?.companies || []);
        }
      } catch (err) {
        console.error('Error al cargar empresas:', err);
      }
    };
    loadCompanies();
    return () => { active = false; };
  }, []);

  const normalizeQuoteAdvancesForSnapshot = (rawAdvances) => {
    const list = Array.isArray(rawAdvances) ? rawAdvances : [];
    return list.map((item, index) => {
      const amount = Number(item?.amount || 0);
      return {
        id: String(item?.id || `adv_${index + 1}`),
        amount: Number.isFinite(amount) ? Math.max(0, amount) : 0,
        paymentType: String(item?.paymentType || 'Transferencia'),
        date: String(item?.date || ''),
        voucherNumber: String(item?.voucherNumber || item?.boleta || ''),
        description: String(item?.description || ''),
        createdAt: String(item?.createdAt || ''),
        createdByUserId: String(item?.createdByUserId || item?.userId || ''),
        createdByName: String(item?.createdByName || item?.userName || item?.vendedor || item?.user || ''),
        evidenceName: String(item?.evidenceName || ''),
        evidenceType: String(item?.evidenceType || ''),
        evidenceDataUrl: String(item?.evidenceDataUrl || '')
      };
    }).filter(item => item.amount >= 0);
  };

  const stripTime = (date) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  const fmtDateShort = (d) => {
    if (!d) return '-';
    return d.toLocaleDateString("es-GT", { day: "2-digit", month: "short", year: "numeric" });
  };

  const parseQuoteDate = (raw) => {
    if (!raw) return null;
    let d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return stripTime(d);
    d = new Date(`${raw}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : stripTime(d);
  };

  // ── Clasificación de Estado de Cartera ──
  const summarizeAccountingCollectionState = (account) => {
    const pending = Math.max(0, Number(account?.pendingAmount || 0));
    const credit = Math.max(0, Number(account?.creditAmount || 0));
    const due = parseQuoteDate(String(account?.nextDueDate || "").trim());

    if (credit > 0 && pending <= 0) {
      return {
        label: "Saldo a favor",
        tone: "credit",
        badgeText: "Saldo a Favor",
        eta: "Disponible para aplicación",
        dueLabel: "Sin cobro pendiente",
        sortWeight: 4,
        daysOverdue: 0,
      };
    }
    if (pending <= 0) {
      return {
        label: "Al día",
        tone: "ok",
        badgeText: "Al Día",
        eta: "Sin gestión pendiente",
        dueLabel: "Cuenta al día",
        sortWeight: 3,
        daysOverdue: 0,
      };
    }
    if (!due) {
      return {
        label: "En plazo",
        tone: "neutral",
        badgeText: "En Plazo",
        eta: "Cobro programado",
        dueLabel: "Por definir",
        sortWeight: 2,
        daysOverdue: 0,
      };
    }

    const today = stripTime(new Date());
    const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);

    if (diffDays < 0) {
      const days = Math.abs(diffDays);
      return {
        label: `Vencido ${days} ${days === 1 ? "día" : "días"}`,
        tone: "overdue",
        badgeText: `Vencido ${days} días`,
        eta: "Solicitar pago hoy",
        dueLabel: fmtDateShort(due),
        sortWeight: 0,
        daysOverdue: days,
      };
    }
    if (diffDays <= 15) {
      return {
        label: `Por vencer ${diffDays} ${diffDays === 1 ? "día" : "días"}`,
        tone: "due",
        badgeText: `Por Vencer (${diffDays}d)`,
        eta: diffDays <= 3 ? "Solicitar pago hoy" : "Recordatorio previo",
        dueLabel: fmtDateShort(due),
        sortWeight: 1,
        daysOverdue: 0,
      };
    }
    return {
      label: "Al día",
      tone: "ok",
      badgeText: "Al Día",
      eta: "En plazo pactado",
      dueLabel: fmtDateShort(due),
      sortWeight: 2,
      daysOverdue: 0,
    };
  };

  const calculateEventDueDate = (eventDateStr, quoteDueDate) => {
    if (quoteDueDate) return quoteDueDate;
    if (!eventDateStr) return '';
    try {
      const d = new Date(eventDateStr + 'T00:00:00');
      d.setDate(d.getDate() - 30);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    } catch (_) {
      return eventDateStr;
    }
  };

  const normalizeCleanText = (value) =>
    String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const isMatchingCompanyName = (nameA, nameB) => {
    const a = normalizeCleanText(nameA);
    const b = normalizeCleanText(nameB);
    if (!a || !b) return false;
    if (a === b) return true;
    const partsA = a.split(/[\(\)\-\/–]/).map((s) => s.trim()).filter((s) => s.length >= 3);
    const partsB = b.split(/[\(\)\-\/–]/).map((s) => s.trim()).filter((s) => s.length >= 3);
    if (partsA.some((p) => p === b) || partsB.some((p) => p === a)) return true;
    return false;
  };

  /**
   * Resuelve la empresa legítima de una reserva.
   * Previene la contaminación producida por companyId residual/heredado de plantillas duplicadas
   * (ej. eventos sociales con companyId: 10 de otra empresa).
   */
  const resolveEventCompany = (allCompanies = [], quote = {}, event = {}, primary = {}) => {
    const rawCompanyId = quote?.companyId || event?.companyId || primary?.companyId || '';
    const explicitName = String(
      quote?.companyName || quote?.company || quote?.billTo || ''
    ).trim();
    const fallbackClientName = String(
      event?.clientName || primary?.clientName || ''
    ).trim();

    let matched = null;

    // 1. Si hay un nombre de empresa explícito escrito en la cotización:
    if (explicitName) {
      if (rawCompanyId) {
        const candidateById = allCompanies.find((c) => String(c.id || '') === String(rawCompanyId));
        if (candidateById && isMatchingCompanyName(candidateById.name, explicitName)) {
          matched = candidateById;
        }
      }

      if (!matched) {
        matched = allCompanies.find((c) => isMatchingCompanyName(c.name, explicitName)) || null;
      }

      const finalName = matched ? matched.name : explicitName;
      const finalToken = matched ? `id:${matched.id}` : `name:${normalizeCleanText(explicitName)}`;

      return {
        matchedCompany: matched,
        companyId: matched ? matched.id : '',
        companyName: finalName,
        companyToken: finalToken,
        nit: matched?.nit || quote?.nit || '',
        companyType: matched?.category || matched?.tipo || 'General'
      };
    }

    // 2. Si no hay explicitName pero sí rawCompanyId:
    if (rawCompanyId) {
      const candidate = allCompanies.find((c) => String(c.id || '') === String(rawCompanyId));
      if (candidate) {
        return {
          matchedCompany: candidate,
          companyId: candidate.id,
          companyName: candidate.name,
          companyToken: `id:${candidate.id}`,
          nit: candidate.nit || quote?.nit || '',
          companyType: candidate.category || candidate.tipo || 'General'
        };
      }
    }

    // 3. Si solo hay clientName:
    if (fallbackClientName) {
      const candidate = allCompanies.find((c) => isMatchingCompanyName(c.name, fallbackClientName));
      if (candidate) {
        return {
          matchedCompany: candidate,
          companyId: candidate.id,
          companyName: candidate.name,
          companyToken: `id:${candidate.id}`,
          nit: candidate.nit || quote?.nit || '',
          companyType: candidate.category || candidate.tipo || 'General'
        };
      }

      return {
        matchedCompany: null,
        companyId: '',
        companyName: fallbackClientName,
        companyToken: `name:${normalizeCleanText(fallbackClientName)}`,
        nit: quote?.nit || '',
        companyType: 'Particular'
      };
    }

    // 4. Nombre del evento
    const eventName = String(primary?.name || event?.name || '').trim();
    if (eventName) {
      return {
        matchedCompany: null,
        companyId: '',
        companyName: eventName,
        companyToken: `event:${normalizeCleanText(eventName)}`,
        nit: quote?.nit || '',
        companyType: 'Evento'
      };
    }

    return {
      matchedCompany: null,
      companyId: '',
      companyName: 'Consumidor Final / Sin Empresa',
      companyToken: `single:${event?.id || Math.random()}`,
      nit: quote?.nit || '',
      companyType: 'General'
    };
  };

  const resolveEventContact = (quote = {}, event = {}, primary = {}, matchedCompany = null) => {
    const explicitName = String(
      quote?.managerName || quote?.contact || primary?.contact || event?.contact || ''
    ).trim();
    const explicitPhone = String(
      quote?.phone || quote?.contactPhone || primary?.phone || event?.phone || ''
    ).trim();
    const explicitEmail = String(
      quote?.email || quote?.contactEmail || primary?.email || event?.email || ''
    ).trim();

    if (explicitName) {
      let managerPhone = explicitPhone;
      let managerEmail = explicitEmail;
      if (matchedCompany?.managers?.length) {
        const matchedMgr = matchedCompany.managers.find(
          (m) =>
            String(m.id || '') === String(quote?.managerId || '') ||
            normalizeCleanText(m.name) === normalizeCleanText(explicitName)
        );
        if (matchedMgr) {
          if (!managerPhone) managerPhone = matchedMgr.phone || '';
          if (!managerEmail) managerEmail = matchedMgr.email || '';
        }
      }

      return {
        contact: explicitName,
        contactPhone: managerPhone || matchedCompany?.phone || '',
        contactEmail: managerEmail || matchedCompany?.email || '',
      };
    }

    if (matchedCompany) {
      const specificMgr = quote?.managerId
        ? matchedCompany.managers?.find((m) => String(m.id || '') === String(quote?.managerId))
        : null;
      const fallbackMgr = specificMgr || matchedCompany.managers?.[0];

      const contactName = fallbackMgr?.name || matchedCompany.owner || matchedCompany.name || '';
      if (contactName) {
        return {
          contact: contactName,
          contactPhone: fallbackMgr?.phone || matchedCompany.phone || '',
          contactEmail: fallbackMgr?.email || matchedCompany.email || '',
        };
      }
    }

    return {
      contact: '',
      contactPhone: explicitPhone || '',
      contactEmail: explicitEmail || '',
    };
  };

  // ── 1. Construcción de Filas de Eventos ──
  const reportData = useMemo(() => {
    if (!events) return [];
    const rows = [];
    const seenReservations = new Set();

    for (const ev of events) {
      if (ev.status === 'Cancelado' || ev.status === 'Mantenimiento') continue;
      const reservationKey = ev.groupId || ev.id_grupo || ev.idGroup || ev.id;
      if (reservationKey) {
        if (seenReservations.has(reservationKey)) continue;
        seenReservations.add(reservationKey);
      }
      const financialMeta = getEventSeriesFinancialMeta(ev, events);
      const primaryEvent = financialMeta.primaryEvent || ev;

      // En estados de cuenta contables, la cartera de cobro registra exclusivamente eventos Confirmados
      const statusPrimary = String(primaryEvent?.status || '').trim().toLowerCase();
      const statusEv = String(ev?.status || '').trim().toLowerCase();
      const isConfirmed = statusPrimary === 'confirmado' || statusEv === 'confirmado' ||
        (Array.isArray(financialMeta?.series) && financialMeta.series.some(s => String(s?.status || '').trim().toLowerCase() === 'confirmado'));
      if (!isConfirmed) continue;

      // Descartar registros huérfanos/borradores sin fecha legítima o sin nombre de evento (ej. época Unix 1970-01-01)
      const rawDate = financialMeta.startDate || primaryEvent?.date || ev?.date || '';
      if (!rawDate || rawDate.startsWith('1970') || rawDate <= '1970-01-01') continue;

      const eventName = String(primaryEvent?.name || ev?.name || '').trim();
      if (!eventName || eventName === '(sin nombre)') continue;

      const quote = primaryEvent?.quote || ev?.quote || {};
      const assignedUser = users?.find(u => u.id === (primaryEvent?.userId || ev?.userId));
      const advances = normalizeQuoteAdvancesForSnapshot(quote?.advances);
      const advancesSorted = advances.slice().sort((a, b) => {
        const d = String(a.date || "").localeCompare(String(b.date || ""));
        if (d !== 0) return d;
        return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
      });
      const lastAdvance = advancesSorted.length ? advancesSorted[advancesSorted.length - 1] : null;
      const finAmounts = getQuoteFinancialAmounts(quote);
      const total = finAmounts.totalGtq;
      const rawAdvancesTotal = advancesSorted.reduce((acc, item) => acc + Math.max(0, Number(item.amount || 0)), 0);
      const advancesTotal = finAmounts.isUsd ? Math.round(rawAdvancesTotal * finAmounts.exchangeRate * 100) / 100 : rawAdvancesTotal;
      const delta = total - advancesTotal;
      
      const compInfo = resolveEventCompany(companies, quote, ev, primaryEvent);
      const contactInfo = resolveEventContact(quote, ev, primaryEvent, compInfo.matchedCompany);
      const matchedCompany = compInfo.matchedCompany;
      const companyId = compInfo.companyId;
      const companyName = compInfo.companyName;
      const companyToken = compInfo.companyToken;

      const eventDate = financialMeta.startDate || primaryEvent?.date || ev?.date || '';
      const calculatedDue = calculateEventDueDate(eventDate, quote?.dueDate);

      rows.push({
        id: ev.id,
        actionEventId: primaryEvent?.id || ev?.id,
        companyId,
        companyName,
        companyToken,
        companyType: compInfo.companyType,
        refId: quote?.code || reservationKey || primaryEvent?.id || ev?.id || '',
        name: primaryEvent?.name || ev?.name || '',
        eventDate,
        endDate: financialMeta.endDate || financialMeta.startDate || ev?.date || '',
        startTime: financialMeta.startTime || primaryEvent?.startTime || ev?.startTime || '',
        endTime: financialMeta.endTime || primaryEvent?.endTime || ev?.endTime || '',
        salon: financialMeta.mainSalon || primaryEvent?.salon || ev?.salon || 'Salón Principal',
        salones: financialMeta.salones,
        salonesLabel: financialMeta.salones.join(', '),
        status: primaryEvent?.status || ev?.status || 'Confirmado',
        userId: primaryEvent?.userId || ev?.userId,
        userName: assignedUser?.fullName || assignedUser?.name || 'Sin asignar',
        seller: assignedUser?.fullName || assignedUser?.name || 'Sin asignar',
        clientName: contactInfo.contact || ev.clientName || quote?.companyName || quote?.contact || '',
        manager: contactInfo.contact || quote?.contact || matchedCompany?.owner || '',
        managerPhone: contactInfo.contactPhone || quote?.phone || matchedCompany?.phone || '',
        managerEmail: contactInfo.contactEmail || quote?.email || matchedCompany?.email || '',
        pax: Number(primaryEvent?.pax || ev?.pax || quote?.people || 0),
        quote,
        dueDate: calculatedDue,
        docDate: quote?.docDate || '',
        paymentType: quote?.paymentType || '',
        subtotal: quote?.subtotal || 0,
        discount: quote?.discountValue || 0,
        advances: advancesSorted,
        advancesCount: advancesSorted.length,
        total,
        advancesTotal,
        delta,
        tip: finAmounts.tipGtq,
        rawTip: finAmounts.rawTip,
        clientTotal: finAmounts.clientTotalGtq,
        hasTip: finAmounts.hasTip,
        rawTotal: finAmounts.rawTotal,
        isUsd: finAmounts.isUsd,
        exchangeRate: finAmounts.exchangeRate,
        exchangeRateDate: finAmounts.exchangeRateDate || quote?.exchangeRateDate || null,
        balancePending: Math.max(0, delta),
        creditBalance: Math.max(0, -delta),
        balanceFavor: Math.max(0, -delta),
        lastAdvanceDate: lastAdvance?.date ? String(lastAdvance.date) : '',
        lastAdvancePaymentType: lastAdvance?.paymentType ? String(lastAdvance.paymentType) : '',
        lastAdvanceDescription: lastAdvance?.description ? String(lastAdvance.description) : '',
        folio: quote?.folio || quote?.code || '',
        statusColor: STATUS_META[primaryEvent?.status || ev?.status]?.color || '#64748b'
      });
    }
    return rows;
  }, [events, users, companies]);

  // ── 2. Filtrado de Eventos (LIKE bajo demanda + secundarios) ──
  const filteredData = useMemo(() => {
    let filtered = reportData;

    // Filtro bajo demanda aplicado
    if (appliedSearch) {
      const term = appliedSearch.toLowerCase().trim();
      filtered = filtered.filter(r =>
        r.companyName?.toLowerCase().includes(term) ||
        r.name?.toLowerCase().includes(term) ||
        r.clientName?.toLowerCase().includes(term) ||
        r.refId?.toLowerCase().includes(term) ||
        r.folio?.toLowerCase().includes(term) ||
        r.userName?.toLowerCase().includes(term) ||
        r.managerPhone?.toLowerCase().includes(term) ||
        r.salon?.toLowerCase().includes(term)
      );
    }

    // Filtros de fecha
    if (dateFrom) filtered = filtered.filter(r => (r.eventDate || '') >= dateFrom);
    if (dateTo) filtered = filtered.filter(r => (r.eventDate || '') <= dateTo);

    // Filtro de vendedor
    if (sellerFilter) filtered = filtered.filter(r => String(r.userId || '') === String(sellerFilter));

    // Filtro de estado del evento
    if (statusFilter) filtered = filtered.filter(r => String(r.status || '') === String(statusFilter));

    // Filtro de salón
    if (salonFilter) filtered = filtered.filter(r => r.salon === salonFilter || (Array.isArray(r.salones) && r.salones.includes(salonFilter)));

    // Filtro de tipo de institución
    if (institutionTypeFilter) filtered = filtered.filter(r => String(r.companyType || '').toLowerCase() === institutionTypeFilter.toLowerCase());

    return filtered;
  }, [reportData, appliedSearch, dateFrom, dateTo, sellerFilter, statusFilter, salonFilter, institutionTypeFilter]);

  // ── 3. Agrupación Consolidada por Empresa (Accounts) ──
  const allAccounts = useMemo(() => {
    const groups = new Map();
    for (const row of filteredData) {
      const key = String(
        row?.companyToken ||
        (row?.companyId ? `id:${row.companyId}` : (row?.companyName ? `name:${normalizeCleanText(row.companyName)}` : `row:${row?.id}`))
      );
      const account = groups.get(key) || {
        key,
        companyId: String(row?.companyId || ""),
        companyToken: key,
        companyName: String(row?.companyName || "Sin institución").trim() || "Sin institución",
        companyType: row?.companyType || "General",
        contactPhone: String(row?.managerPhone || "").trim(),
        rows: [],
        netAmount: 0,
        collectedAmount: 0,
        pendingAmount: 0,
        creditAmount: 0,
        eventsCount: 0,
        pendingEventsCount: 0,
        paidEventsCount: 0,
        advancesCount: 0,
        sellerMap: new Map(),
        lastAdvanceDate: "",
        nextDueDate: "",
      };
      account.rows.push(row);
      account.netAmount += Math.max(0, Number(row?.total || 0));
      account.collectedAmount += Math.max(0, Number(row?.advancesTotal || 0));
      account.pendingAmount += Math.max(0, Number(row?.balancePending || 0));
      account.creditAmount += Math.max(0, Number(row?.creditBalance || 0));
      account.eventsCount += 1;
      account.advancesCount += Math.max(0, Number(row?.advancesCount || 0));
      if (Number(row?.balancePending || 0) > 0) account.pendingEventsCount += 1;
      else account.paidEventsCount += 1;

      if (row?.userName) {
        const seller = String(row.userName).trim();
        account.sellerMap.set(seller, Number(account.sellerMap.get(seller) || 0) + Math.max(0, Number(row?.total || 0)));
      }
      if (row?.lastAdvanceDate && (!account.lastAdvanceDate || String(row.lastAdvanceDate).localeCompare(account.lastAdvanceDate) > 0)) {
        account.lastAdvanceDate = String(row.lastAdvanceDate);
      }
      if (Number(row?.balancePending || 0) > 0 && row?.dueDate && (!account.nextDueDate || String(row.dueDate).localeCompare(account.nextDueDate) < 0)) {
        account.nextDueDate = String(row.dueDate);
      }
      groups.set(key, account);
    }

    return Array.from(groups.values()).map((account) => {
      const sellerEntry = Array.from(account.sellerMap.entries()).sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))[0];
      const collection = summarizeAccountingCollectionState(account);
      return {
        ...account,
        primarySeller: sellerEntry?.[0] || "Sin asignar",
        collectionLabel: collection.label,
        collectionTone: collection.tone,
        collectionBadgeText: collection.badgeText,
        collectionEta: collection.eta,
        collectionDueLabel: collection.dueLabel,
        collectionSortWeight: collection.sortWeight,
        daysOverdue: collection.daysOverdue,
      };
    });
  }, [filteredData]);

  // ── 4. Conteo de Pestañas de Estado ──
  const statusCounts = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let upToDate = 0;
    let credit = 0;
    for (const a of allAccounts) {
      if (a.collectionTone === 'overdue') overdue++;
      else if (a.collectionTone === 'due') dueSoon++;
      else if (a.collectionTone === 'credit') credit++;
      else upToDate++;
    }
    return {
      all: allAccounts.length,
      overdue,
      dueSoon,
      upToDate,
      credit,
    };
  }, [allAccounts]);

  // ── 5. Filtrado por Pestaña de Estado y Ordenamiento ──
  const accounts = useMemo(() => {
    let list = allAccounts;

    if (statusTab === 'OVERDUE') list = list.filter(a => a.collectionTone === 'overdue');
    else if (statusTab === 'DUE_SOON') list = list.filter(a => a.collectionTone === 'due');
    else if (statusTab === 'UP_TO_DATE') list = list.filter(a => a.collectionTone === 'ok');
    else if (statusTab === 'CREDIT') list = list.filter(a => a.collectionTone === 'credit');

    return list.slice().sort((a, b) => {
      if (sortBy === 'PENDING_DESC') return Number(b.pendingAmount || 0) - Number(a.pendingAmount || 0);
      if (sortBy === 'PENDING_ASC') return Number(a.pendingAmount || 0) - Number(b.pendingAmount || 0);
      if (sortBy === 'NET_DESC') return Number(b.netAmount || 0) - Number(a.netAmount || 0);
      if (sortBy === 'NAME_ASC') return String(a.companyName || "").localeCompare(String(b.companyName || ""));
      if (sortBy === 'DUE_ASC') return (a.collectionSortWeight - b.collectionSortWeight) || (Number(b.pendingAmount || 0) - Number(a.pendingAmount || 0));
      return 0;
    });
  }, [allAccounts, statusTab, sortBy]);

  // ── 6. Resumen General para KPIs y Diagnóstico ──
  const summary = useMemo(() => {
    const netAmount = allAccounts.reduce((acc, a) => acc + Math.max(0, Number(a.netAmount || 0)), 0);
    const collectedAmount = allAccounts.reduce((acc, a) => acc + Math.max(0, Number(a.collectedAmount || 0)), 0);
    const pendingAmount = allAccounts.reduce((acc, a) => acc + Math.max(0, Number(a.pendingAmount || 0)), 0);
    const creditAmount = allAccounts.reduce((acc, a) => acc + Math.max(0, Number(a.creditAmount || 0)), 0);
    const totalEvents = allAccounts.reduce((acc, a) => acc + Number(a.eventsCount || 0), 0);
    const totalAdvances = allAccounts.reduce((acc, a) => acc + Number(a.advancesCount || 0), 0);
    const overdueCount = statusCounts.overdue;
    const amortizationRate = netAmount > 0 ? (collectedAmount / netAmount) * 100 : 0;

    return {
      netAmount,
      collectedAmount,
      pendingAmount,
      creditAmount,
      totalEvents,
      totalAdvances,
      overdueCount,
      amortizationRate,
    };
  }, [allAccounts, statusCounts]);

  // ── 7. Paginación de Cuentas ──
  const totalPages = Math.max(1, Math.ceil(accounts.length / pageSize));
  const paginatedAccounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return accounts.slice(start, start + pageSize);
  }, [accounts, currentPage, pageSize]);

  const handlePageChange = (p) => {
    if (p >= 1 && p <= totalPages) setCurrentPage(p);
  };

  // ── Manejo de Búsqueda ──
  const handleTriggerSearch = (e) => {
    if (e) e.preventDefault();
    setAppliedSearch(searchDraft.trim().toLowerCase());
    setCurrentPage(1);
  };
  const handleApplySearch = handleTriggerSearch;

  const handleClearSearch = () => {
    setSearchDraft('');
    setAppliedSearch('');
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearchDraft('');
    setAppliedSearch('');
    setDateFrom('');
    setDateTo('');
    setSellerFilter('');
    setStatusTab('ALL');
    setStatusFilter('');
    setSalonFilter('');
    setInstitutionTypeFilter('');
    setCurrentPage(1);
  };

  const handleResetSecondaryFilters = () => {
    setDateFrom('');
    setDateTo('');
    setSellerFilter('');
    setSalonFilter('');
    setInstitutionTypeFilter('');
    setCurrentPage(1);
  };

  const handleDatePreset = (preset) => {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const pad = (n) => String(n).padStart(2, '0');

    if (preset === 'THIS_MONTH') {
      const firstDay = `${y}-${pad(m + 1)}-01`;
      const lastDayObj = new Date(y, m + 1, 0);
      const lastDay = `${y}-${pad(m + 1)}-${pad(lastDayObj.getDate())}`;
      setDateFrom(firstDay);
      setDateTo(lastDay);
    } else if (preset === 'NEXT_30') {
      const fromStr = `${y}-${pad(m + 1)}-${pad(today.getDate())}`;
      const future = new Date(today);
      future.setDate(future.getDate() + 30);
      const toStr = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}`;
      setDateFrom(fromStr);
      setDateTo(toStr);
    } else if (preset === 'THIS_YEAR') {
      setDateFrom(`${y}-01-01`);
      setDateTo(`${y}-12-31`);
    } else if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
    }
  };

  const secondaryFiltersCount = [dateFrom, dateTo, sellerFilter, salonFilter, institutionTypeFilter].filter(Boolean).length;

  const toggleExpandAccount = (key) => {
    setExpandedAccounts(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const activeStatementAccount = useMemo(() => {
    if (!activeStatementCompanyId) return null;
    return allAccounts.find(a => String(a.key) === String(activeStatementCompanyId) || (a.companyId && String(a.companyId) === String(activeStatementCompanyId))) || null;
  }, [allAccounts, activeStatementCompanyId]);

  // ── Exportar a Excel (.xlsx) ──
  const handleExportExcel = () => exportContabilidadExcel({ accounts });

  // ── Imprimir Estado de Cuenta del Evento ──
  const printEventStatement = (row) => printEventStatementDoc(row);

  // ── Imprimir Estado de Cuenta de Empresa ──
  const printCompanyStatement = (account) => printCompanyStatementDoc(account, { companies });

  // Opciones únicas de salones y vendedores para filtros
  const uniqueSalones = useMemo(() => {
    const s = new Set();
    reportData.forEach(r => { if (r.salon) s.add(r.salon); });
    return Array.from(s).sort();
  }, [reportData]);

  const uniqueSellers = useMemo(() => {
    const m = new Map();
    reportData.forEach(r => {
      if (r.userId && r.userName) m.set(String(r.userId), r.userName);
    });
    return Array.from(m.entries()).map(([id, name]) => ({ id, name }));
  }, [reportData]);

  return (
    <div
      className="reports-page-wrapper reports-page-container"
      style={{
        padding: activeEventStatementRow ? '0' : '20px 28px',
        background: '#f8fafc',
        minHeight: '100vh',
      }}
    >
      {!activeEventStatementRow ? (
        <>
          {/* ── TOP HEADER (Barra Institucional) ── */}
          <div className="reports-page-header" style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: '14px', marginBottom: '16px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 900, fontSize: '15px', letterSpacing: '0.05em',
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.28)'
              }}>
                JL
              </div>
              <div>
                <div className="reports-mobile-hide" style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  EMS RESERVAS • Jardines del Lago
                </div>
                <h1 className="reports-title" style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', margin: '2px 0 0', letterSpacing: '-0.02em' }}>
                  Estado de Cuenta Contable
                </h1>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {/* Badge sincronizado */}
              <div className="reports-mobile-hide" style={{
                display: 'inline-flex', alignItems: 'center', gap: '7px',
                background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px',
                padding: '5px 12px', fontSize: '11.5px', color: '#475569', fontWeight: 600,
                boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
              }}>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#16a34a' }}></span>
                <span>Cartera sincronizada con bancos</span>
                <span style={{ color: '#cbd5e1' }}>|</span>
                <span style={{ color: '#64748b' }}>Actualizado hoy</span>
              </div>

              <button
                type="button"
                className="reports-btn-back"
                onClick={onClose}
                title="Volver a la selección de reportes"
              >
                <ArrowLeft size={16} strokeWidth={2.2} />
                <span>Volver a Reportes</span>
              </button>

              <button
                type="button"
                className="reports-btn-excel"
                onClick={handleExportExcel}
              >
                <Download size={14} strokeWidth={2.2} />
                <span>Exportar Excel</span>
              </button>
            </div>
          </div>

          {/* ── SUBHEADER (Visión Consolidada + Vendedor rápido) ── */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: '12px', marginBottom: '16px'
          }}>
            <div>
              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                VISIÓN CONTABLE CONSOLIDADA
              </div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155', marginTop: '2px' }}>
                Estado de cuenta por empresa con saldo pendiente, saldo a favor y propuesta de cobro
              </div>
            </div>

            <div className="reports-section-intro" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', whiteSpace: 'nowrap' }}>Filtrar vista ejecutiva:</span>
              <BentoSelect
                value={sellerFilter}
                onChange={val => { setSellerFilter(val); setCurrentPage(1); }}
                options={uniqueSellers.map(u => ({
                  value: String(u.id),
                  label: u.name,
                  role: 'vendedor'
                }))}
                placeholder="Todos los vendedores"
                allSublabel="Mostrar todos los vendedores"
                searchPlaceholder="Buscar vendedor..."
                headerTitle="VENDEDORES"
                kind="user"
                minWidth={200}
              />
            </div>
          </div>

          {/* ── VISTA DESKTOP (> 850px) ── */}
          <ContabilidadDesktopView accounts={accounts} allAccounts={allAccounts} appliedSearch={appliedSearch} currentPage={currentPage} dateFrom={dateFrom} dateTo={dateTo} expandedAccounts={expandedAccounts} getDetailTab={getDetailTab} handleClearSearch={handleClearSearch} handlePageChange={handlePageChange} handleResetFilters={handleResetFilters} handleTriggerSearch={handleTriggerSearch} institutionTypeFilter={institutionTypeFilter} navigate={navigate} onClose={onClose} pageSize={pageSize} paginatedAccounts={paginatedAccounts} salonFilter={salonFilter} searchDraft={searchDraft} searchInputRef={searchInputRef} sellerFilter={sellerFilter} setActiveEventStatementRow={setActiveEventStatementRow} setActiveStatementCompanyId={setActiveStatementCompanyId} setCurrentPage={setCurrentPage} setDateFrom={setDateFrom} setDateTo={setDateTo} setDetailTab={setDetailTab} setInstitutionTypeFilter={setInstitutionTypeFilter} setPageSize={setPageSize} setPreviewVoucher={setPreviewVoucher} setSalonFilter={setSalonFilter} setSearchDraft={setSearchDraft} setSellerFilter={setSellerFilter} setShowAdvanceForm={setShowAdvanceForm} setSortBy={setSortBy} setStatusTab={setStatusTab} sortBy={sortBy} statusCounts={statusCounts} statusTab={statusTab} summary={summary} toggleExpandAccount={toggleExpandAccount} totalPages={totalPages} uniqueSalones={uniqueSalones} uniqueSellers={uniqueSellers} />

          {/* ── VISTA MÓVIL (≤ 850px) — Idéntica a la Maqueta Móvil de Referencia ── */}
          <ContabilidadMobileView accounts={accounts} allAccounts={allAccounts} currentPage={currentPage} dateFrom={dateFrom} dateTo={dateTo} expandedAccounts={expandedAccounts} getDetailTab={getDetailTab} handleClearSearch={handleClearSearch} handleDatePreset={handleDatePreset} handlePageChange={handlePageChange} handleResetFilters={handleResetFilters} handleResetSecondaryFilters={handleResetSecondaryFilters} handleTriggerSearch={handleTriggerSearch} pageSize={pageSize} paginatedAccounts={paginatedAccounts} salonFilter={salonFilter} searchDraft={searchDraft} secondaryFiltersCount={secondaryFiltersCount} sellerFilter={sellerFilter} setActiveEventStatementRow={setActiveEventStatementRow} setActiveStatementCompanyId={setActiveStatementCompanyId} setCurrentPage={setCurrentPage} setDateFrom={setDateFrom} setDateTo={setDateTo} setDetailTab={setDetailTab} setPreviewVoucher={setPreviewVoucher} setSalonFilter={setSalonFilter} setSearchDraft={setSearchDraft} setSellerFilter={setSellerFilter} setShowAdvanceForm={setShowAdvanceForm} setShowMobileFilters={setShowMobileFilters} setSortBy={setSortBy} setStatusTab={setStatusTab} showMobileFilters={showMobileFilters} sortBy={sortBy} statusCounts={statusCounts} statusTab={statusTab} summary={summary} toggleExpandAccount={toggleExpandAccount} totalPages={totalPages} uniqueSalones={uniqueSalones} uniqueSellers={uniqueSellers} />
        </>
      ) : (
        /* ── VISTA PANTALLA COMPLETA: ESTADO DE CUENTA FORMAL DEL EVENTO (STITCH MCP) ── */
        <ContabilidadEventStatementModal activeEventStatementRow={activeEventStatementRow} advanceEditingId={advanceEditingId} advanceEvidenceFile={advanceEvidenceFile} advanceEvidenceInputKey={advanceEvidenceInputKey} advanceForm={advanceForm} advanceFormRef={advanceFormRef} handleDeleteAdvanceInModal={handleDeleteAdvanceInModal} handleFillPendingBalance={handleFillPendingBalance} handleSaveAdvanceInModal={handleSaveAdvanceInModal} handleStartEditAdvance={handleStartEditAdvance} printEventStatement={printEventStatement} resetAdvanceForm={resetAdvanceForm} savingAdvance={savingAdvance} setActiveEventStatementRow={setActiveEventStatementRow} setAdvanceEvidenceFile={setAdvanceEvidenceFile} setAdvanceEvidenceInputKey={setAdvanceEvidenceInputKey} setAdvanceForm={setAdvanceForm} setPreviewVoucher={setPreviewVoucher} setShowAdvanceForm={setShowAdvanceForm} showAdvanceForm={showAdvanceForm} uniqueSellers={uniqueSellers} users={users} />
      )}

      {/* ── MODAL: VISOR DE BOLETAS DE PAGO (LIGHTBOX) ── */}
      <ContabilidadSubModals activeStatementAccount={activeStatementAccount} previewVoucher={previewVoucher} printCompanyStatement={printCompanyStatement} setActiveEventStatementRow={setActiveEventStatementRow} setActiveStatementCompanyId={setActiveStatementCompanyId} setPreviewVoucher={setPreviewVoucher} />

    </div>
  );
}
