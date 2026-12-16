import { addEventAdvanceApi, deleteEventAdvanceApi, getEventAdvancesApi, updateEventAdvanceApi } from '../../../../../services/stateService';
import authService from '../../../../../services/authService';
import { compressEvidenceFile } from '../../../../../utils/imageUtils';
import { formatAdvanceDetail, moneyGT, normalizeAdvance, todayISO } from '../../quoteModal/quoteModalUtils';
import { generateQuotePrintDocument } from '../../../../../utils/printUtils';
import toast from 'react-hot-toast';
import { useMemo } from 'react';

export default function useQuoteAdvances({ advanceEditingId, advanceEvidenceFile, buildPrintableQuote, event, eventData, eventProp, localSwal, newAdvance, onSave, quote, setAdvanceEditingId, setAdvanceEvidenceFile, setAdvanceEvidenceInputKey, setNewAdvance, setQuote, setShowAdvanceForm, setShowAdvancesModal, totals }) {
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
        const resolvedEvidenceUrl = targetEventId && evidenceDataUrl
          ? `/api/anticipos/${advanceEditingId}/evidencia`
          : (evidenceDataUrl || '');
        updatedAdvances = currentAdvances.map(item => {
          if (String(item?.id || '') !== String(advanceEditingId)) return item;
          return {
            ...item,
            amount,
            paymentType,
            date,
            voucherNumber,
            description,
            evidenceDataUrl: resolvedEvidenceUrl || item.evidenceDataUrl || '',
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
        const resolvedEvidenceUrl = savedAdvance?.evidenceDataUrl
          || (targetEventId && evidenceDataUrl ? `/api/anticipos/${newId}/evidencia` : evidenceDataUrl);
        const advanceEntry = {
          id: newId,
          amount,
          paymentType,
          date,
          voucherNumber,
          description,
          evidenceDataUrl: resolvedEvidenceUrl || '',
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

      setQuote(prev => ({
        ...prev,
        advances: updatedAdvances,
        advanceLogs: updatedLogs
      }));

      // Solo invocar onSave si la reserva aún no existe en BD; para eventos guardados
      // addEventAdvanceApi/updateEventAdvanceApi ya persiste atómicamente en anticipos_evento.
      if (!targetEventId && typeof onSave === 'function') {
        try {
          await onSave({ ...quote, advances: updatedAdvances, advanceLogs: updatedLogs }, { keepOpen: true });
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

      setQuote(prev => ({
        ...prev,
        advances: updatedAdvances,
        advanceLogs: updatedLogs
      }));

      if (!targetEventId && typeof onSave === 'function') {
        try {
          await onSave({ ...quote, advances: updatedAdvances, advanceLogs: updatedLogs }, { keepOpen: true });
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

  return { advanceRows, advanceLogRows, resetAdvanceForm, handleOpenAdvances, handleStartEditAdvance, handleSaveAdvanceEntry, handleDeleteAdvanceEntry, handleExportStatementPdf };
}
