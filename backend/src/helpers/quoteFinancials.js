export function asDate(value) {
  const v = String(value || '').trim();
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function resolveBaseEventId(eventId) {
  return String(eventId || '').trim().replace(/_(s|slot)\d+_\d{6,}$/, '');
}

export function normalizeQuoteFinancials(quote, resolvedRate) {
  if (!quote || typeof quote !== 'object') return quote;

  let rawTotal = Number(quote.total || 0);
  let rawSubtotal = Number(quote.subtotal || 0);
  const rawDiscount = Number(quote.discountAmount ?? quote.discountValue ?? 0);

  // Fallback 1: buscar en historial de versiones guardadas
  if (rawTotal <= 0 && Array.isArray(quote.versions) && quote.versions.length > 0) {
    const latestVersion = quote.versions[quote.versions.length - 1];
    if (latestVersion && Number(latestVersion.total || 0) > 0) {
      rawTotal = Number(latestVersion.total || 0);
      if (rawSubtotal <= 0) rawSubtotal = Number(latestVersion.subtotal || rawTotal);
    }
  }

  // Fallback 2: calcular desde los ítems/servicios
  if (rawTotal <= 0 && Array.isArray(quote.items) && quote.items.length > 0) {
    rawSubtotal = quote.items.reduce((acc, it) => {
      const qty = Number(
        it?.qty || it?.quantity || (it?.quantityMode === 'PAX' ? (quote.people || 1) : 1)
      );
      const price = Number(it?.price || it?.unitPrice || 0);
      return acc + (it?.total ? Number(it.total) : qty * price);
    }, 0);
    rawTotal = Math.max(0, rawSubtotal - rawDiscount);
  }

  if (rawTotal > 0 && (!quote.total || Number(quote.total) <= 0)) {
    quote.total = rawTotal;
  }
  if (rawSubtotal > 0 && (!quote.subtotal || Number(quote.subtotal) <= 0)) {
    quote.subtotal = rawSubtotal;
  }

  const isUsd = String(quote.currency || '').trim().toUpperCase() === 'USD';
  const rate =
    resolvedRate && Number(resolvedRate.rate) > 0
      ? Number(resolvedRate.rate)
      : Number(quote.exchangeRate) || 7.75;

  if (isUsd) {
    quote.exchangeRate = rate;
    if (resolvedRate?.effectiveDate) quote.exchangeRateDate = resolvedRate.effectiveDate;
    quote.totalGtq = Math.round(Number(quote.total || 0) * rate * 100) / 100;
    quote.subtotalGtq = Math.round(Number(quote.subtotal || 0) * rate * 100) / 100;
    if (rawDiscount > 0 || quote.discountAmount !== undefined || quote.discountValue !== undefined) {
      quote.discountAmountGtq = Math.round(Number(quote.discountAmount || 0) * rate * 100) / 100;
    }
  } else {
    quote.totalGtq = Number(quote.total || 0);
    quote.subtotalGtq = Number(quote.subtotal || 0);
    if (rawDiscount > 0 || quote.discountAmount !== undefined || quote.discountValue !== undefined) {
      quote.discountAmountGtq = Number(quote.discountAmount || 0);
    }
  }

  return quote;
}
