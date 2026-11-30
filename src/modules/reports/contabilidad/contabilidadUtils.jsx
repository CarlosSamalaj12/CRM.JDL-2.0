import { Hotel, Layers, Package, Utensils } from 'lucide-react';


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

export function categorizeQuoteItems(items = []) {
  const sections = {
    alimentosBebidas: { title: 'Alimentos & Bebidas', items: [], subtotal: 0, Icon: Utensils, color: '#0284c7' },
    habitaciones: { title: 'Habitaciones / Hospedaje', items: [], subtotal: 0, Icon: Hotel, color: '#7c3aed' },
    miscelaneos: { title: 'Misceláneos & Servicios del Evento', items: [], subtotal: 0, Icon: Package, color: '#16a34a' },
    otros: { title: 'Otros Servicios', items: [], subtotal: 0, Icon: Layers, color: '#64748b' }
  };

  const normalizeText = (str) => String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  for (const item of items) {
    const cat = normalizeText(item.category);
    const name = normalizeText(item.name);
    const qty = Number(item.qty || item.quantity || 1);
    const price = Number(item.price || item.unitPrice || 0);
    const total = Number(item.total || (qty * price));

    const itemObj = { ...item, qty, price, total };

    if (
      cat.includes('alimento') || cat.includes('bebida') || cat.includes('comida') ||
      cat.includes('menu') || cat.includes('catering') || cat.includes('bar') || cat.includes('coctel') ||
      name.includes('alimento') || name.includes('bebida') || name.includes('menu') || name.includes('comida') ||
      name.includes('descorche') || name.includes('plato') || name.includes('cena') || name.includes('almuerzo')
    ) {
      sections.alimentosBebidas.items.push(itemObj);
      sections.alimentosBebidas.subtotal += total;
    } else if (
      cat.includes('habitacion') || cat.includes('hospedaje') || cat.includes('hotel') || cat.includes('alojamiento') ||
      name.includes('habitacion') || name.includes('hospedaje') || name.includes('hotel') || name.includes('noche')
    ) {
      sections.habitaciones.items.push(itemObj);
      sections.habitaciones.subtotal += total;
    } else if (
      cat.includes('miscelaneo') || cat.includes('salon') || cat.includes('mobiliario') ||
      cat.includes('audio') || cat.includes('decoracion') || cat.includes('montaje') ||
      name.includes('salon') || name.includes('silla') || name.includes('mesa') || name.includes('audio') ||
      name.includes('luces') || name.includes('dj') || name.includes('decoracion')
    ) {
      sections.miscelaneos.items.push(itemObj);
      sections.miscelaneos.subtotal += total;
    } else {
      sections.otros.items.push(itemObj);
      sections.otros.subtotal += total;
    }
  }

  return sections;
}

