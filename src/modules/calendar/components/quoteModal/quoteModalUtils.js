/**
 * Utilidades puras y estilos base compartidos de QuoteModal.
 */
export const uid = () => `row_${Math.random().toString(36).substr(2, 8)}`;
export const moneyGT = (amount, currency = 'GTQ') => {
  const val = Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'USD' ? `$ ${val}` : `Q ${val}`;
};
export const quoteSnapshot = (quote) => JSON.stringify(quote || {});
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
