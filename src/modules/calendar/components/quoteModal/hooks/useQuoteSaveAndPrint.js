import { useRef } from 'react';
import authService from '../../../../../services/authService';
import { clearDraft, saveDraft } from '../../../../../hooks/useAutoSave';
import {
  escapeHtml,
  formatQuoteSaveErrorMessage,
  moneyGT,
  quoteSnapshot,
  sanitizeQuoteForStorage,
  sanitizeQuoteVersionSnapshot,
} from '../../quoteModal/quoteModalUtils';
import { generateQuotePrintDocument } from '../../../../../utils/printUtils';
import toast from 'react-hot-toast';

export default function useQuoteSaveAndPrint({ buildPrintableQuote, copyQuoteJsonBackup, downloadQuoteJsonBackup, event, exchangeRateDate, exchangeRateValue, hasUnsavedQuoteChanges, institutionFieldRef, lastSavedQuoteRef, localSwal, onClose, onSave, promptPrintFormatModal, promptQuoteSavedModal, quote, savedQuoteSnapshotRef, selectedQuoteCompany, setQuote, setSaving, setShowDocPanel, showOverlayAlert, totals }) {
  const savingLockRef = useRef(false);
  const latestQuoteRef = useRef(quote);
  const latestTotalsRef = useRef(totals);
  latestQuoteRef.current = quote;
  latestTotalsRef.current = totals;

  const handleSaveQuote = async () => {
    if (savingLockRef.current) return;
    const activeQuote = latestQuoteRef.current || quote;
    const activeTotals = latestTotalsRef.current || totals;

    if (!activeQuote.companyId) {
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
    if (!activeQuote.templateIds?.length) {
      showOverlayAlert('warning', 'Falta empresa', 'Selecciona un contrato (Servihosp o Jardines) en la barra superior antes de guardar la cotización.');
      return;
    }
    const missing = [];
    if (!activeQuote.contact) missing.push('Contacto (Encargado de la empresa)');
    // Encargado (managerId) solo es obligatorio si la empresa tiene managers
    // registrados. Si no los tiene, el usuario captura el nombre directamente
    // en el campo "Contacto" y basta con eso.
    const companyHasManagers = Array.isArray(selectedQuoteCompany?.managers) && selectedQuoteCompany.managers.length > 0;
    if (companyHasManagers && !activeQuote.managerId) missing.push('Encargado de la empresa');
    if (!activeQuote.email) missing.push('Email');
    if (!activeQuote.phone) missing.push('Teléfono');
    if (!activeQuote.nit) missing.push('NIT');
    if (!activeQuote.billTo) missing.push('Facturar a');
    if (!activeQuote.address) missing.push('Dirección');
    if (!activeQuote.venue) missing.push('Salón / Venue');
    if (!activeQuote.schedule) missing.push('Horario');
    if (!activeQuote.folio) missing.push('No. Folio');
    if (!activeQuote.people) missing.push('No. personas');
    if (!activeQuote.eventDate) missing.push('Fecha del evento');
    if (!activeQuote.paymentType && (!activeQuote.paymentTypes || activeQuote.paymentTypes.length === 0)) missing.push('Forma de pago');
    if (missing.length > 0) {
      setShowDocPanel(true);
      const list = missing.map(f => `• ${f}`).join('<br>');
      showOverlayAlert('warning', 'Campos obligatorios', `Completa los siguientes campos de <strong>Datos de empresa</strong>:<br><br>${list}`);
      return;
    }
    if (!activeQuote.items?.length) {
      showOverlayAlert('warning', 'Carrito vacío', 'Agrega al menos un servicio al carrito antes de guardar.');
      return;
    }

    try {
      savingLockRef.current = true;
      setSaving(true);
      const existingVersions = Array.isArray(activeQuote.versions) ? activeQuote.versions : [];
      const newVersions = existingVersions.map((v) => sanitizeQuoteVersionSnapshot(v));
      let newVersionNum = Number(activeQuote.version || 1);

      const currentQuoteSnapshot = quoteSnapshot(activeQuote);
      const hasChanges = currentQuoteSnapshot !== savedQuoteSnapshotRef.current;

      if (lastSavedQuoteRef.current && hasChanges) {
        const prevSnapshot = {
          ...sanitizeQuoteVersionSnapshot(lastSavedQuoteRef.current),
          savedAt: lastSavedQuoteRef.current.quotedAt || new Date().toISOString(),
        };
        if (!newVersions.some(v => Number(v.version) === Number(prevSnapshot.version))) {
          newVersions.push(prevSnapshot);
        }
        newVersionNum = Math.max(0, ...newVersions.map(v => Number(v.version || 0)), newVersionNum) + 1;
      }

      const isUsd = String(activeQuote.currency || '').toUpperCase() === 'USD';
      const effectiveRate = isUsd ? (Number(activeQuote.exchangeRate || exchangeRateValue) || 7.75) : 1;
      const effectiveRateDate = isUsd ? (activeQuote.exchangeRateDate || exchangeRateDate || null) : null;
      const totalGtq = isUsd ? Math.round(Number(activeTotals.total || 0) * effectiveRate * 100) / 100 : Number(activeTotals.total || 0);
      const subtotalGtq = isUsd ? Math.round(Number(activeTotals.subtotal || 0) * effectiveRate * 100) / 100 : Number(activeTotals.subtotal || 0);
      const discountAmountGtq = isUsd ? Math.round(Number(activeTotals.discountAmount || 0) * effectiveRate * 100) / 100 : Number(activeTotals.discountAmount || 0);
      const tipAmountGtq = isUsd ? Math.round(Number(activeTotals.tipAmount || 0) * effectiveRate * 100) / 100 : Number(activeTotals.tipAmount || 0);
      const companyTotalGtq = isUsd ? Math.round(Number(activeTotals.companyTotal || 0) * effectiveRate * 100) / 100 : Number(activeTotals.companyTotal || 0);

      const currentSnapshot = {
        ...sanitizeQuoteVersionSnapshot(activeQuote),
        version: newVersionNum,
        subtotal: activeTotals.subtotal,
        discountAmount: activeTotals.discountAmount,
        isDiscountApproved: activeTotals.isDiscountApproved,
        discountPendingNotice: activeTotals.discountPendingNotice,
        proposedDiscountAmount: activeTotals.proposedDiscountAmount,
        tipType: activeQuote.tipType,
        tipValue: activeQuote.tipValue,
        tipAmount: activeTotals.tipAmount,
        tipAmountGtq,
        companyTotal: activeTotals.companyTotal,
        companyTotalGtq,
        total: activeTotals.total,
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

      const finalQuoteForStorage = sanitizeQuoteForStorage({
        ...activeQuote,
        versions: newVersions,
        version: newVersionNum,
        subtotal: activeTotals.subtotal,
        discountAmount: activeTotals.discountAmount,
        isDiscountApproved: activeTotals.isDiscountApproved,
        discountPendingNotice: activeTotals.discountPendingNotice,
        proposedDiscountAmount: activeTotals.proposedDiscountAmount,
        tipType: activeQuote.tipType,
        tipValue: activeQuote.tipValue,
        tipAmount: activeTotals.tipAmount,
        tipAmountGtq,
        companyTotal: activeTotals.companyTotal,
        companyTotalGtq,
        total: activeTotals.total,
        totalGtq,
        subtotalGtq,
        discountAmountGtq,
        exchangeRate: isUsd ? effectiveRate : undefined,
        exchangeRateDate: isUsd ? (effectiveRateDate || undefined) : undefined,
        quotedAt: new Date().toISOString(),
        templateIds: (() => {
          const ids = Array.isArray(activeQuote.templateIds) && activeQuote.templateIds.length > 0
            ? activeQuote.templateIds
            : (activeQuote.templateId ? [activeQuote.templateId] : []);
          const mapped = ids.map(id => {
            if (id === "contrato_corp" || id === "contrato_social") return "ctpl_jardines";
            if (id === "contrato_hosp") return "ctpl_servihosp";
            return id;
          });
          return Array.from(new Set(mapped));
        })(),
      });

      const finalQuote = {
        ...finalQuoteForStorage,
        advances: Array.isArray(activeQuote.advances) ? activeQuote.advances : [],
        advanceLogs: Array.isArray(activeQuote.advanceLogs) ? activeQuote.advanceLogs : [],
      };

      saveDraft(event, finalQuoteForStorage);

      if (typeof onSave === 'function') {
        await onSave(finalQuoteForStorage, { keepOpen: true });
      }
      setQuote((prev) => ({
        ...finalQuoteForStorage,
        advances: Array.isArray(prev?.advances) ? prev.advances : finalQuote.advances,
        advanceLogs: Array.isArray(prev?.advanceLogs) ? prev.advanceLogs : finalQuote.advanceLogs,
      }));
      savedQuoteSnapshotRef.current = quoteSnapshot(finalQuoteForStorage);
      lastSavedQuoteRef.current = sanitizeQuoteVersionSnapshot(finalQuoteForStorage);
      clearDraft(event);

      savingLockRef.current = false;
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
      savingLockRef.current = false;
      setSaving(false);
      saveDraft(event, sanitizeQuoteForStorage(latestQuoteRef.current || quote));

      const errorMsg = formatQuoteSaveErrorMessage(err);
      const technicalCode = err?.status
        ? `HTTP ${err.status}${err?.code ? ` · ${err.code}` : ''}`
        : (err?.code || 'NETWORK_ERROR');

      const errorResult = await localSwal({
        icon: 'error',
        title: 'Error al guardar cotización',
        html: `
          <div style="text-align: left; font-size: 13px; line-height: 1.5; color: #334155;">
            <p style="margin-bottom: 6px;"><strong>Detalle del error:</strong></p>
            <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px; color: #991b1b; font-size: 12px; word-break: break-word; margin-bottom: 12px;">
              <div>${escapeHtml(errorMsg)}</div>
              <div style="margin-top: 6px; font-family: monospace; font-size: 11px; color: #b91c1c; opacity: 0.85;">
                Diagnóstico: ${escapeHtml(technicalCode)}
              </div>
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

  return { handleSaveQuote, handleReimprimir };
}
