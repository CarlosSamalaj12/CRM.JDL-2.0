import { getQuoteFinancialAmounts } from '../components/eventSeriesUtils.js';
import {
  CATEGORY_DEFINITIONS,
  mapServiceCategoryToBucket,
  round2,
} from '../ingresosCategorias/ingresosCategoriasUtils.js';

export function computeEventCategoryBreakdown(
  quote = null,
  { fallbackTotalGtq = 0, fallbackExchangeRate = 7.75, eventDate = '' } = {}
) {
  const fin = getQuoteFinancialAmounts(quote, fallbackExchangeRate);
  const effectiveTotalGtq = round2(
    Number(fallbackTotalGtq) > 0 ? Number(fallbackTotalGtq) : Math.max(0, fin.totalGtq)
  );
  const rate = fin.isUsd ? fin.exchangeRate : 1;
  const rawItems = Array.isArray(quote?.items) ? quote.items : [];

  const totals = {
    alimentosBebidas: 0,
    hospedajeJdl: 0,
    hospedajeTerceros: 0,
    miscelaneos: 0,
  };
  const grossByCat = {
    alimentosBebidas: 0,
    hospedajeJdl: 0,
    hospedajeTerceros: 0,
    miscelaneos: 0,
  };
  const itemsByCat = {
    alimentosBebidas: [],
    hospedajeJdl: [],
    hospedajeTerceros: [],
    miscelaneos: [],
  };

  const prepared = rawItems
    .map((item, idx) => {
      const qtyRaw = Number(
        item.qty ?? item.quantity ?? (item.quantityMode === 'PAX' ? (quote?.people || 1) : 1)
      );
      const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
      const unitRaw = Number(item.price ?? item.unitPrice ?? 0);
      const safeUnitRaw = Number.isFinite(unitRaw) && unitRaw >= 0 ? unitRaw : 0;
      const explicitTotal =
        item.total !== undefined && item.total !== null && Number(item.total) > 0
          ? Number(item.total)
          : null;
      const rawLineTotal = explicitTotal !== null ? explicitTotal : qty * safeUnitRaw;
      const grossGtq = round2(rawLineTotal * rate);
      const unitPriceGtq = round2(safeUnitRaw * rate);
      const categoryKey = mapServiceCategoryToBucket(
        item.category || '',
        item.name || item.description || '',
        item.subcategory || ''
      );
      const rawDate = String(item.serviceDate || item.date || item.eventDate || '').trim().slice(0, 10);
      const serviceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : String(eventDate || '').slice(0, 10);

      return {
        idx,
        item,
        qty,
        unitPriceGtq,
        grossGtq,
        categoryKey,
        serviceDate,
      };
    })
    .filter((r) => r.grossGtq > 0 || (r.item && (r.item.name || r.item.description)));

  const positiveRows = prepared.filter((r) => r.grossGtq > 0);
  const sumGrossGtq = round2(positiveRows.reduce((acc, r) => acc + r.grossGtq, 0));

  if (positiveRows.length === 0) {
    if (effectiveTotalGtq > 0) {
      totals.miscelaneos = effectiveTotalGtq;
      grossByCat.miscelaneos = effectiveTotalGtq;
    }
  } else {
    const targetTotal = effectiveTotalGtq > 0 ? effectiveTotalGtq : sumGrossGtq;
    const ratio = sumGrossGtq > 0 ? targetTotal / sumGrossGtq : 1;
    const allocated = positiveRows.map((r) => round2(r.grossGtq * ratio));
    const allocatedSum = round2(allocated.reduce((acc, v) => acc + v, 0));
    const diffCents = round2(targetTotal - allocatedSum);
    if (diffCents !== 0 && allocated.length > 0) {
      let maxIdx = 0;
      for (let i = 1; i < allocated.length; i++) {
        if (allocated[i] > allocated[maxIdx]) maxIdx = i;
      }
      allocated[maxIdx] = round2(Math.max(0, allocated[maxIdx] + diffCents));
    }

    positiveRows.forEach((r, i) => {
      const netGtq = allocated[i];
      const discountGtq = round2(Math.max(0, r.grossGtq - netGtq));
      totals[r.categoryKey] = round2(totals[r.categoryKey] + netGtq);
      grossByCat[r.categoryKey] = round2(grossByCat[r.categoryKey] + r.grossGtq);
      itemsByCat[r.categoryKey].push({
        ...r.item,
        name: r.item.name || r.item.description || 'Servicio',
        qty: r.qty,
        price: r.unitPriceGtq,
        unitPriceGtq: r.unitPriceGtq,
        grossGtq: r.grossGtq,
        discountGtq,
        total: netGtq,
        netGtq,
        serviceDate: r.serviceDate,
        categoryKey: r.categoryKey,
      });
    });
  }

  const grandCategoryTotal = round2(
    totals.alimentosBebidas +
      totals.hospedajeJdl +
      totals.hospedajeTerceros +
      totals.miscelaneos
  );

  const sections = CATEGORY_DEFINITIONS.map((cat) => {
    const subtotalGtq = round2(totals[cat.key] || 0);
    return {
      key: cat.key,
      title: cat.label,
      shortLabel: cat.shortLabel,
      color: cat.color,
      softBg: cat.softBg,
      border: cat.border,
      subtotalGtq,
      grossGtq: round2(grossByCat[cat.key] || 0),
      pct: grandCategoryTotal > 0 ? (subtotalGtq / grandCategoryTotal) * 100 : 0,
      items: itemsByCat[cat.key] || [],
    };
  });

  return {
    totals,
    sections,
    totalGtq: grandCategoryTotal || effectiveTotalGtq,
    subtotalGtq: round2(fin.subtotalGtq || sumGrossGtq),
    discountGtq: round2(fin.discountGtq || Math.max(0, sumGrossGtq - grandCategoryTotal)),
    tipGtq: round2(fin.tipGtq || 0),
    isUsd: fin.isUsd,
    exchangeRate: fin.exchangeRate,
    itemCount: positiveRows.length,
  };
}

export function aggregateAccountCategoryTotals(rows = []) {
  const totals = {
    alimentosBebidas: 0,
    hospedajeJdl: 0,
    hospedajeTerceros: 0,
    miscelaneos: 0,
  };

  for (const r of rows || []) {
    const bd = computeEventCategoryBreakdown(r?.quote, {
      fallbackTotalGtq: r?.total,
      fallbackExchangeRate: r?.exchangeRate,
      eventDate: r?.eventDate,
    });
    totals.alimentosBebidas = round2(totals.alimentosBebidas + bd.totals.alimentosBebidas);
    totals.hospedajeJdl = round2(totals.hospedajeJdl + bd.totals.hospedajeJdl);
    totals.hospedajeTerceros = round2(totals.hospedajeTerceros + bd.totals.hospedajeTerceros);
    totals.miscelaneos = round2(totals.miscelaneos + bd.totals.miscelaneos);
  }

  return totals;
}
