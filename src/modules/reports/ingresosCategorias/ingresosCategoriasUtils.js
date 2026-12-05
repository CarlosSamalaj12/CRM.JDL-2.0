import { getEventSeriesFinancialMeta, getQuoteFinancialAmounts } from '../components/eventSeriesUtils.js';

export const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export const CATEGORY_DEFINITIONS = [
  {
    key: 'alimentosBebidas',
    label: 'Alimentos & Bebidas',
    shortLabel: 'Alimentos',
    color: '#2563eb',
    softBg: '#eff6ff',
    border: '#bfdbfe',
  },
  {
    key: 'hospedajeJdl',
    label: 'Hospedaje JDL',
    shortLabel: 'Hospedaje JDL',
    color: '#7c3aed',
    softBg: '#f5f3ff',
    border: '#ddd6fe',
  },
  {
    key: 'hospedajeTerceros',
    label: 'Hospedaje de Terceros',
    shortLabel: 'Hosp. Terceros',
    color: '#d97706',
    softBg: '#fffbeb',
    border: '#fde68a',
  },
  {
    key: 'miscelaneos',
    label: 'Misceláneos',
    shortLabel: 'Misceláneos',
    color: '#059669',
    softBg: '#ecfdf5',
    border: '#a7f3d0',
  },
];

const CATEGORY_MAP = new Map(CATEGORY_DEFINITIONS.map((c) => [c.key, c]));

export function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function getLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMonthName(m) {
  return MONTH_NAMES[m] || '';
}

export function formatDisplayDate(isoDate) {
  const clean = String(isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean || '—';
  const [y, m, d] = clean.split('-');
  return `${d}/${m}/${y}`;
}

export function getMonthList(fromDate, toDate) {
  const months = [];
  if (!fromDate || !toDate || fromDate > toDate) return months;
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return months;

  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  let guard = 0;
  while (cur <= end && guard < 120) {
    const y = cur.getFullYear();
    const m = cur.getMonth();
    months.push({
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      year: y,
      month: m,
      monthName: getMonthName(m),
      monthShort: getMonthName(m).substring(0, 3),
    });
    cur.setMonth(cur.getMonth() + 1);
    guard++;
  }
  return months;
}

export function mapServiceCategoryToBucket(category = '', itemName = '', subcategory = '') {
  const c = normalizeText(category);
  const sub = normalizeText(subcategory);
  const n = normalizeText(itemName);
  const combinedCat = `${c} ${sub}`.trim();

  // 1. Hospedaje de Terceros siempre tiene prioridad si menciona terceros / 3ros
  if (
    combinedCat.includes('terceros') ||
    combinedCat.includes('3ros') ||
    ((n.includes('hospedaje') || n.includes('habitacion') || n.includes('hotel') || n.includes('alojamiento')) &&
      (n.includes('terceros') || n.includes('3ros')))
  ) {
    return 'hospedajeTerceros';
  }

  // 2. Alimentos & Bebidas
  const foodKeywords = [
    'alimento', 'bebida', 'comida', 'catering', 'menu', 'bar', 'coctel',
    'desayuno', 'almuerzo', 'cena', 'coffee', 'refaccion', 'banquete',
    'descorche', 'buffet', 'bocadillo', 'postre',
  ];
  if (c && foodKeywords.some((k) => combinedCat.includes(k))) {
    return 'alimentosBebidas';
  }

  // 3. Hospedaje JDL / Habitaciones
  const roomKeywords = [
    'hospedaje', 'habitacion', 'alojamiento', 'hotel', 'suite', 'bungalow', 'villa',
  ];
  if (c && roomKeywords.some((k) => combinedCat.includes(k))) {
    return 'hospedajeJdl';
  }

  // 4. Inferencia desde nombre del ítem si la categoría viene vacía o genérica
  if (roomKeywords.some((k) => n.includes(k)) || n.includes('noche de hospedaje')) {
    return 'hospedajeJdl';
  }
  if (foodKeywords.some((k) => n.includes(k))) {
    return 'alimentosBebidas';
  }

  return 'miscelaneos';
}

export function buildIngresosCategoriasReport({
  events = [],
  users = [],
  fromDate,
  toDate,
  sellerId = 'all',
  fallbackExchangeRate = 7.75,
}) {
  const monthList = getMonthList(fromDate, toDate);
  // Solo eventos confirmados para reflejar ingresos reales cerrados (nunca Pre reserva)
  const allowedStatuses = new Set(['Confirmado']);

  const usersMap = new Map();
  for (const u of users || []) {
    usersMap.set(String(u.id), u.fullName || u.name || u.username || 'Sin asignar');
  }

  const catTotals = {
    alimentosBebidas: 0,
    hospedajeJdl: 0,
    hospedajeTerceros: 0,
    miscelaneos: 0,
  };
  const catEventSets = {
    alimentosBebidas: new Set(),
    hospedajeJdl: new Set(),
    hospedajeTerceros: new Set(),
    miscelaneos: new Set(),
  };
  const catItemCounts = {
    alimentosBebidas: 0,
    hospedajeJdl: 0,
    hospedajeTerceros: 0,
    miscelaneos: 0,
  };

  const monthlyCatTotals = {};
  const monthlyEventSets = {};
  const seenReservations = new Set();
  const includedEventKeys = new Set();
  const lineItems = [];
  let grandTotal = 0;

  // Ordenar eventos cronológicamente para dedup estable por fecha más temprana en el rango
  const sortedEvents = [...(events || [])].sort((a, b) =>
    String(a?.date || '').localeCompare(String(b?.date || ''))
  );

  for (const ev of sortedEvents) {
    const status = String(ev?.status || '').trim();
    if (!allowedStatuses.has(status)) continue;

    if (sellerId && sellerId !== 'all' && String(ev?.userId || '') !== String(sellerId)) {
      continue;
    }

    const groupKey = String(ev.groupId || ev.id);
    if (seenReservations.has(groupKey)) continue;

    // Atribuir toda la serie de un evento multi-día estrictamente a su fecha de ingreso (startDate)
    // para que un evento del 30 al 2 del mes siguiente NO se cuente en ambos meses.
    const meta = getEventSeriesFinancialMeta(ev, events);
    const primaryDate = String(meta?.startDate || ev?.date || '').trim().slice(0, 10);
    if (!primaryDate || primaryDate < fromDate || primaryDate > toDate) continue;

    seenReservations.add(groupKey);

    const fin = getQuoteFinancialAmounts(ev.quote, fallbackExchangeRate);
    const quoteNetGtq = round2(Math.max(0, fin.totalGtq));
    if (quoteNetGtq <= 0) continue;

    const monthKey = primaryDate.slice(0, 7);
    const sellerName = usersMap.get(String(ev.userId || '')) || ev.sellerName || ev.seller || 'Sin asignar';
    const clientName = String(ev.quote?.companyName || ev.quote?.clientName || ev.clientName || '').trim();
    const salonName = String(meta?.mainSalon || ev.salon || 'Sin salón').trim();
    const quoteCode = String(ev.quote?.code || ev.quote?.quoteNumber || '').trim();
    const rawItems = Array.isArray(ev.quote?.items) ? ev.quote.items : [];

    includedEventKeys.add(groupKey);
    grandTotal = round2(grandTotal + quoteNetGtq);

    if (!monthlyCatTotals[monthKey]) {
      monthlyCatTotals[monthKey] = {
        alimentosBebidas: 0,
        hospedajeJdl: 0,
        hospedajeTerceros: 0,
        miscelaneos: 0,
      };
      monthlyEventSets[monthKey] = new Set();
    }
    monthlyEventSets[monthKey].add(groupKey);

    // Calcular línea por línea con prorrateo exacto de descuentos al centavo
    const prepared = rawItems
      .map((item, idx) => {
        const qty = Number(
          item.qty ?? item.quantity ?? (item.quantityMode === 'PAX' ? (ev.quote?.people || ev.pax || 1) : 1)
        );
        const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
        const unitPriceRaw = Number(item.price ?? item.unitPrice ?? 0);
        const safeUnitPriceRaw = Number.isFinite(unitPriceRaw) && unitPriceRaw >= 0 ? unitPriceRaw : 0;
        const explicitTotal = item.total !== undefined && item.total !== null && Number(item.total) > 0
          ? Number(item.total)
          : null;
        const rawLineTotal = explicitTotal !== null ? explicitTotal : safeQty * safeUnitPriceRaw;
        const rate = fin.isUsd ? fin.exchangeRate : 1;
        const grossGtq = round2(rawLineTotal * rate);
        const unitPriceGtq = round2(safeUnitPriceRaw * rate);
        const bucketKey = mapServiceCategoryToBucket(item.category || '', item.name || '', item.subcategory || '');
        const rawItemDate = String(item.serviceDate || item.date || item.eventDate || '').trim().slice(0, 10);
        const serviceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawItemDate) ? rawItemDate : primaryDate;

        return {
          idx,
          item,
          qty: safeQty,
          unitPriceGtq,
          grossGtq,
          bucketKey,
          serviceDate,
        };
      })
      .filter((row) => row.grossGtq > 0);

    if (prepared.length === 0) {
      // Cotización legacy con total pero sin ítems detallados
      const bucketKey = 'miscelaneos';
      const catMeta = CATEGORY_MAP.get(bucketKey);
      catTotals[bucketKey] = round2(catTotals[bucketKey] + quoteNetGtq);
      catEventSets[bucketKey].add(groupKey);
      catItemCounts[bucketKey] += 1;
      monthlyCatTotals[monthKey][bucketKey] = round2(monthlyCatTotals[monthKey][bucketKey] + quoteNetGtq);

      lineItems.push({
        id: `${groupKey}_legacy`,
        eventId: ev.id,
        groupKey,
        eventName: ev.name || '(Sin nombre)',
        clientName,
        eventDate: primaryDate,
        serviceDate: primaryDate,
        monthKey,
        salon: salonName,
        status,
        sellerId: String(ev.userId || ''),
        sellerName,
        serviceName: 'Servicio cotizado (sin desglose de ítems)',
        originalCategory: 'Sin categoría',
        subcategory: '',
        categoryKey: bucketKey,
        categoryLabel: catMeta.label,
        categoryColor: catMeta.color,
        qty: 1,
        unitPriceGtq: quoteNetGtq,
        grossGtq: quoteNetGtq,
        discountGtq: 0,
        netGtq: quoteNetGtq,
        isUsd: fin.isUsd,
        exchangeRate: fin.exchangeRate,
        quoteCode,
      });
      continue;
    }

    const sumGrossGtq = prepared.reduce((acc, r) => acc + r.grossGtq, 0);
    const ratio = sumGrossGtq > 0 ? quoteNetGtq / sumGrossGtq : 1;

    // Prorrateo con ajuste de centavos en el ítem de mayor monto
    const allocated = prepared.map((r) => round2(r.grossGtq * ratio));
    const allocatedSum = round2(allocated.reduce((acc, v) => acc + v, 0));
    const diffCents = round2(quoteNetGtq - allocatedSum);
    if (diffCents !== 0 && allocated.length > 0) {
      let maxIdx = 0;
      for (let i = 1; i < allocated.length; i++) {
        if (allocated[i] > allocated[maxIdx]) maxIdx = i;
      }
      allocated[maxIdx] = round2(Math.max(0, allocated[maxIdx] + diffCents));
    }

    prepared.forEach((r, i) => {
      const netGtq = allocated[i];
      const discountGtq = round2(Math.max(0, r.grossGtq - netGtq));
      const catMeta = CATEGORY_MAP.get(r.bucketKey) || CATEGORY_MAP.get('miscelaneos');

      catTotals[r.bucketKey] = round2(catTotals[r.bucketKey] + netGtq);
      catEventSets[r.bucketKey].add(groupKey);
      catItemCounts[r.bucketKey] += 1;
      monthlyCatTotals[monthKey][r.bucketKey] = round2(
        monthlyCatTotals[monthKey][r.bucketKey] + netGtq
      );

      lineItems.push({
        id: `${groupKey}_${r.idx}`,
        eventId: ev.id,
        groupKey,
        eventName: ev.name || '(Sin nombre)',
        clientName,
        eventDate: primaryDate,
        serviceDate: r.serviceDate,
        monthKey,
        salon: salonName,
        status,
        sellerId: String(ev.userId || ''),
        sellerName,
        serviceName: String(r.item.name || 'Servicio sin nombre').trim(),
        originalCategory: String(r.item.category || '').trim() || 'Sin categoría',
        subcategory: String(r.item.subcategory || '').trim(),
        categoryKey: r.bucketKey,
        categoryLabel: catMeta.label,
        categoryColor: catMeta.color,
        qty: r.qty,
        unitPriceGtq: r.unitPriceGtq,
        grossGtq: r.grossGtq,
        discountGtq,
        netGtq,
        isUsd: fin.isUsd,
        exchangeRate: fin.exchangeRate,
        quoteCode,
      });
    });
  }

  const categoryData = CATEGORY_DEFINITIONS.map((cat) => {
    const totalAmount = round2(catTotals[cat.key] || 0);
    return {
      ...cat,
      totalAmount,
      pct: grandTotal > 0 ? (totalAmount / grandTotal) * 100 : 0,
      eventCount: catEventSets[cat.key].size,
      itemCount: catItemCounts[cat.key],
    };
  }).sort((a, b) => b.totalAmount - a.totalAmount);

  const monthlyData = monthList.map((m) => {
    const mTotals = monthlyCatTotals[m.key] || {
      alimentosBebidas: 0,
      hospedajeJdl: 0,
      hospedajeTerceros: 0,
      miscelaneos: 0,
    };
    const monthTotal = round2(Object.values(mTotals).reduce((s, v) => s + v, 0));
    return {
      monthKey: m.key,
      monthName: m.monthName,
      monthShort: m.monthShort,
      year: m.year,
      total: monthTotal,
      eventCount: monthlyEventSets[m.key]?.size || 0,
      categories: CATEGORY_DEFINITIONS.map((cat) => ({
        key: cat.key,
        label: cat.label,
        color: cat.color,
        amount: round2(mTotals[cat.key] || 0),
        pct: monthTotal > 0 ? ((mTotals[cat.key] || 0) / monthTotal) * 100 : 0,
      })),
    };
  });

  const totalEvents = includedEventKeys.size;
  const totalItems = lineItems.length;
  const avgPerEvent = totalEvents > 0 ? round2(grandTotal / totalEvents) : 0;
  const avgPerMonth = monthList.length > 0 ? round2(grandTotal / monthList.length) : 0;

  return {
    categoryData,
    monthlyData,
    lineItems,
    grandTotal,
    totalEvents,
    totalItems,
    avgPerEvent,
    avgPerMonth,
    monthCount: monthList.length,
  };
}

export function filterAndGroupServiceItems(
  lineItems = [],
  { categoryKey = 'all', monthKey = 'all', search = '', sortBy = 'date_asc' } = {}
) {
  const q = normalizeText(search);

  const filtered = (lineItems || []).filter((item) => {
    if (categoryKey && categoryKey !== 'all' && item.categoryKey !== categoryKey) return false;
    if (monthKey && monthKey !== 'all' && item.monthKey !== monthKey) return false;
    if (q) {
      const hay = normalizeText(
        `${item.serviceName} ${item.eventName} ${item.clientName} ${item.salon} ${item.sellerName} ${item.originalCategory} ${item.subcategory} ${item.quoteCode}`
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortedItems = [...filtered].sort((a, b) => {
    if (sortBy === 'amount_desc') return b.netGtq - a.netGtq || a.serviceDate.localeCompare(b.serviceDate);
    if (sortBy === 'amount_asc') return a.netGtq - b.netGtq || a.serviceDate.localeCompare(b.serviceDate);
    if (sortBy === 'date_desc') return b.serviceDate.localeCompare(a.serviceDate) || b.netGtq - a.netGtq;
    if (sortBy === 'event_asc') return a.eventName.localeCompare(b.eventName, 'es') || a.serviceDate.localeCompare(b.serviceDate);
    return a.serviceDate.localeCompare(b.serviceDate) || a.eventName.localeCompare(b.eventName, 'es');
  });

  // Agrupar por evento
  const groupsMap = new Map();
  for (const item of sortedItems) {
    let grp = groupsMap.get(item.groupKey);
    if (!grp) {
      grp = {
        groupKey: item.groupKey,
        eventId: item.eventId,
        eventName: item.eventName,
        clientName: item.clientName,
        eventDate: item.eventDate,
        salon: item.salon,
        status: item.status,
        sellerName: item.sellerName,
        quoteCode: item.quoteCode,
        totalNetGtq: 0,
        totalGrossGtq: 0,
        totalDiscountGtq: 0,
        itemCount: 0,
        items: [],
      };
      groupsMap.set(item.groupKey, grp);
    }
    grp.totalNetGtq = round2(grp.totalNetGtq + item.netGtq);
    grp.totalGrossGtq = round2(grp.totalGrossGtq + item.grossGtq);
    grp.totalDiscountGtq = round2(grp.totalDiscountGtq + item.discountGtq);
    grp.itemCount += 1;
    grp.items.push(item);
  }

  for (const grp of groupsMap.values()) {
    grp.items.sort((a, b) => a.serviceDate.localeCompare(b.serviceDate) || b.netGtq - a.netGtq);
  }

  const groupedByEvent = Array.from(groupsMap.values()).sort((a, b) => {
    if (sortBy === 'amount_desc') return b.totalNetGtq - a.totalNetGtq || a.eventDate.localeCompare(b.eventDate);
    if (sortBy === 'amount_asc') return a.totalNetGtq - b.totalNetGtq || a.eventDate.localeCompare(b.eventDate);
    if (sortBy === 'date_desc') return b.eventDate.localeCompare(a.eventDate) || b.totalNetGtq - a.totalNetGtq;
    if (sortBy === 'event_asc') return a.eventName.localeCompare(b.eventName, 'es');
    return a.eventDate.localeCompare(b.eventDate) || a.eventName.localeCompare(b.eventName, 'es');
  });

  const filteredTotalGtq = round2(sortedItems.reduce((acc, it) => acc + it.netGtq, 0));

  return {
    items: sortedItems,
    groupedByEvent,
    filteredTotalGtq,
    filteredEventCount: groupedByEvent.length,
    filteredItemCount: sortedItems.length,
  };
}
