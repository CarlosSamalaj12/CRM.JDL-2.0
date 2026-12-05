import { Home, Hotel, Package, Utensils } from 'lucide-react';
import { computeEventCategoryBreakdown } from './contabilidadCategoryTotals';


export function formatMoney(amount) {
  return new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' }).format(amount || 0);
}

export function formatCompactMoney(amount) {
  const num = Number(amount || 0);
  if (num >= 1000000) return `Q ${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `Q ${(num / 1000).toFixed(1)}K`;
  return `Q ${num.toFixed(2)}`;
}

export function renderFormattedParts(amount, qColor) {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const parts = formatted.split('.');
  const intPart = parts[0];
  const decPart = parts[1] || '00';
  return (
    <>
      <span style={{ color: qColor || 'inherit', marginRight: '2px', fontWeight: 800 }}>Q</span>
      <span style={{ fontWeight: 900 }}>{intPart}</span>
      <span style={{ fontSize: '0.72em', fontWeight: 700, opacity: 0.85 }}>.{decPart}</span>
    </>
  );
}

export function formatDateEs(dateStr) {
  if (!dateStr) return '-';
  try {
    const parts = String(dateStr).split('T')[0].split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
      return `${day} ${months[monthIdx] || ''} ${year}`;
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' });
    }
  } catch (_) {}
  return String(dateStr);
}

export function getAccountInitials(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'JL';

  const stripped = clean
    .replace(/^boda\s+de\s+/i, '')
    .replace(/^boda\s+/i, '')
    .replace(/^evento\s+de\s+/i, '')
    .replace(/^evento\s+/i, '')
    .replace(/^cumplea[ñn]os\s+/i, '')
    .replace(/^xv\s+a[ñn]os\s+/i, '')
    .trim();

  const words = stripped
    .split(/\s+/)
    .filter(w => w.length > 0 && !['de', 'la', 'el', 'los', 'las', 'y', 'del', 'en'].includes(w.toLowerCase()));

  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function getAccountToneStyles(tone) {
  switch (tone) {
    case 'overdue':
      return {
        bg: '#fee2e2',
        color: '#dc2626',
        borderColor: '#fca5a5',
        borderTop: '#ef4444',
        btnBg: '#f59e0b',
        btnText: '#ffffff',
      };
    case 'due':
      return {
        bg: '#fef3c7',
        color: '#b45309',
        borderColor: '#fde68a',
        borderTop: '#f59e0b',
        btnBg: '#fffbeb',
        btnText: '#b45309',
      };
    case 'credit':
      return {
        bg: '#f5f3ff',
        color: '#6d28d9',
        borderColor: '#ddd6fe',
        borderTop: '#8b5cf6',
        btnBg: '#f5f3ff',
        btnText: '#6d28d9',
      };
    case 'ok':
    default:
      return {
        bg: '#dcfce7',
        color: '#15803d',
        borderColor: '#bbf7d0',
        borderTop: '#10b981',
        btnBg: '#ecfdf5',
        btnText: '#065f46',
      };
  }
}

const SECTION_ICON_MAP = {
  alimentosBebidas: Utensils,
  hospedajeJdl: Hotel,
  hospedajeTerceros: Home,
  miscelaneos: Package,
};

export function categorizeQuoteItems(items = [], quoteOrOptions = null) {
  const quote = quoteOrOptions && Array.isArray(quoteOrOptions.items)
    ? quoteOrOptions
    : { ...(quoteOrOptions || {}), items: Array.isArray(items) ? items : [] };
  const breakdown = computeEventCategoryBreakdown(quote, {
    fallbackTotalGtq: quoteOrOptions?.fallbackTotalGtq || 0,
    fallbackExchangeRate: quoteOrOptions?.exchangeRate || 7.75,
    eventDate: quoteOrOptions?.eventDate || '',
  });

  const sections = {};
  for (const sec of breakdown.sections) {
    sections[sec.key] = {
      key: sec.key,
      title: sec.title,
      items: sec.items,
      subtotal: sec.subtotalGtq,
      grossSubtotal: sec.grossGtq,
      pct: sec.pct,
      Icon: SECTION_ICON_MAP[sec.key] || Package,
      color: sec.color,
      softBg: sec.softBg,
      border: sec.border,
    };
  }
  return sections;
}

