import authService from '../../../../services/authService';
import toast from 'react-hot-toast';
import api from '../../../../services/api';
import { AlertTriangle, CheckCircle2, Clock, Lock, RefreshCw, XCircle } from 'lucide-react';

export default function QuoteDiscountAuthControl({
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
  const isAuthorizer =
    curUser?.canAuthorizeDiscount === true ||
    String(curUser?.role || curUser?.rol || '').trim().toLowerCase() === 'admin';
  const hasDiscount = Number(quote.discountValue || 0) > 0;
  if (!hasDiscount && !discountAuth) return null;
  if (isAuthorizer && !discountAuth) {
    return (
      <div style={{ marginTop: isMobile ? 6 : 8, paddingTop: isMobile ? 6 : 8, borderTop: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 8px', borderRadius: 6, background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: 11, fontWeight: 700 }}>
          <CheckCircle2 size={13} strokeWidth={2.2} />
          <span>Descuento autorizado automáticamente por tu perfil</span>
        </div>
      </div>
    );
  }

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
