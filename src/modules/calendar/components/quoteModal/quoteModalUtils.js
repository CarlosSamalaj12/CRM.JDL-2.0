/**
 * Utilidades puras y estilos base compartidos de QuoteModal.
 */
export const uid = () => `row_${Math.random().toString(36).substr(2, 8)}`;
export const moneyGT = (amount, currency = 'GTQ') => {
  const val = Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'USD' ? `$ ${val}` : `Q ${val}`;
};
export const sanitizeQuoteVersionSnapshot = (versionObj) => {
  if (!versionObj || typeof versionObj !== 'object') return {};
  const clean = { ...versionObj };
  delete clean.versions;
  delete clean.advances;
  delete clean.advanceLogs;
  delete clean.contractTemplates;
  delete clean.catalogServices;
  delete clean.menuMontajeVersions;
  return clean;
};

export const sanitizeQuoteForStorage = (quote) => {
  if (!quote || typeof quote !== 'object') return {};
  const clean = { ...quote };
  delete clean.advances;
  delete clean.advanceLogs;
  delete clean.contractTemplates;
  delete clean.catalogServices;
  if (Array.isArray(quote.versions)) {
    const byVersion = new Map();
    for (const v of quote.versions) {
      if (!v || typeof v !== 'object') continue;
      const vNum = Math.max(1, Number(v.version || 1));
      byVersion.set(vNum, { ...sanitizeQuoteVersionSnapshot(v), version: vNum });
    }
    clean.versions = Array.from(byVersion.values()).sort(
      (a, b) => Number(a.version || 0) - Number(b.version || 0)
    );
  }
  return clean;
};

export const quoteSnapshot = (quote) => {
  if (!quote || typeof quote !== 'object') return '{}';
  const clean = { ...quote };
  delete clean.versions;
  delete clean.advances;
  delete clean.advanceLogs;
  delete clean.contractTemplates;
  delete clean.catalogServices;
  delete clean.menuMontajeVersions;
  return JSON.stringify(clean);
};

export const formatQuoteSaveErrorMessage = (err) => {
  const raw = String(err?.responseBody?.detail || err?.responseBody?.message || err?.message || '').trim();
  const code = String(err?.code || err?.responseBody?.code || '').trim();
  const status = Number(err?.status ?? -1);

  if (code === 'OFFLINE_ERROR' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return 'Sin conexión a internet. Verifica tu red Wi-Fi o datos móviles y presiona "Reintentar guardar".';
  }
  if (code === 'TIMEOUT_ERROR') {
    return 'El servidor tardó demasiado en responder (tiempo de espera agotado). Verifica tu conexión y presiona "Reintentar guardar".';
  }
  if (status === 413 || code === 'PAYLOAD_TOO_LARGE') {
    return 'La cotización superó el tamaño permitido por el servidor. Descarga un respaldo JSON e intenta guardar nuevamente.';
  }
  if (status === 503 || status === 502 || status === 504 || code === 'DB_BUSY') {
    return raw || 'El servidor estuvo temporalmente ocupado o reiniciándose. Espera unos segundos y presiona "Reintentar guardar".';
  }
  if (status === 401 || code === 'AUTH_ERROR' || code === 'VERSION_MISMATCH') {
    return raw || 'Tu sesión expiró o se actualizó la aplicación. Descarga un respaldo JSON antes de volver a iniciar sesión.';
  }
  if (
    code === 'NETWORK_ERROR' ||
    status === 0 ||
    /^failed to fetch$/i.test(raw) ||
    /networkerror|load failed/i.test(raw)
  ) {
    return 'No se pudo conectar con el servidor (se interrumpió la conexión de red o el servidor no respondió). Verifica tu internet y presiona "Reintentar guardar".';
  }
  return raw || 'Error inesperado al guardar la cotización.';
};
export const todayISO = () => new Date().toISOString().split('T')[0];
export const calculateDueDate = (eventDateStr) => {
  if (!eventDateStr) return '';
  const d = new Date(eventDateStr + 'T00:00:00');
  d.setDate(d.getDate() - 30);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
export const normalizeAdvancePaymentType = (rawType) => {
  const value = String(rawType || '').trim().toLowerCase();
  if (value === 'credito') return 'Credito';
  if (value === 'deposito' || value === 'depósito') return 'Deposito';
  if (value === 'efectivo') return 'Efectivo';
  if (value === 'tarjeta') return 'Tarjeta';
  if (value === 'transferencia') return 'Transferencia';
  if (value === 'cheque') return 'Cheque';
  return rawType || 'Efectivo';
};
export const normalizeAdvance = (rawAdvance, index = 0) => {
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
export const formatAdvanceDetail = (advanceLike) => {
  const paymentType = String(advanceLike?.paymentType || 'Anticipo').trim() || 'Anticipo';
  const voucher = String(advanceLike?.voucherNumber || '').trim();
  const description = String(advanceLike?.description || '').trim();
  return [paymentType, voucher ? `Boleta ${voucher}` : '', description].filter(Boolean).join(' | ');
};
export const readFileAsDataUrl = (file) => new Promise((resolve) => {
  if (!file) return resolve('');
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ''));
  reader.onerror = () => resolve('');
  reader.readAsDataURL(file);
});
export const emptyCompanyDraft = {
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
export const emptyManagerDraft = { id: '', name: '', phone: '', email: '', address: '' };
export const emptyServiceDraft = {
  id: '',
  name: '',
  price: '',
  category: '',
  subcategory: '',
  quantityMode: 'MANUAL',
  description: '',
  active: true
};

export const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export const fieldLabel = { display: 'block', fontSize: 10, fontWeight: 700, color: '#475569', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '.3px' };
export const fieldInput = { width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '6px 9px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#0f172a', outline: 'none' };
export const fieldSelect = { width: '100%', padding: '6px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px' };
export const card = { background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '14px 16px' };
