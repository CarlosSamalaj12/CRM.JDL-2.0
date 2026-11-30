import { TIEMPOS_COMIDA } from '../../constants/tiemposComida.js';
export const ALERTAS_PREDEFINIDAS = [
  { label: 'Sin Gluten', emoji: '🌾' },
  { label: 'Sin Lactosa', emoji: '🥛' },
  { label: 'Vegano', emoji: '🌱' },
  { label: 'Vegetariano', emoji: '🥗' },
  { label: 'Alérgeno', emoji: '⚠️' },
  { label: 'Sin Azúcar', emoji: '🍬' },
  { label: 'Bajo en Sodio', emoji: '🧂' },
];

export function formatQty(qty) {
  const n = Number(qty);
  if (isNaN(n)) return qty;
  return n % 1 === 0 ? String(Math.round(n)) : String(n);
}

export function isProteina(item) {
  const tipo = String(item.ingrediente_tipo || '').toLowerCase().trim();
  if (['proteina', 'proteína', 'carne', 'carnes', 'aves', 'plato fuerte', 'platillo'].includes(tipo)) return true;
  const cat = String(item.categoria_nombre || '').toLowerCase();
  if (cat.includes('carne') || cat.includes('prote') || cat.includes('plato fuerte') || cat.includes('aves')) return true;
  return false;
}

export function agruparItemsPorTiempoComida(items, itemsTc, order) {
  const grupos = {};
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const tcId = itemsTc && i < itemsTc.length ? itemsTc[i] : null;
    const key = tcId && TIEMPOS_COMIDA.some(t => t.id === tcId) ? tcId : '__sin_asignar';
    if (!grupos[key]) grupos[key] = [];
    grupos[key].push(item);
  }
  const resultado = [];
  const orderedIds = Array.isArray(order) && order.length > 0 ? order : TIEMPOS_COMIDA.map(t => t.id);
  for (const id of orderedIds) {
    const tc = TIEMPOS_COMIDA.find(t => t.id === id);
    if (!tc || !grupos[id] || grupos[id].length === 0) continue;
    resultado.push({ grupoLabel: tc.label, grupoColor: tc.color, items: grupos[id] });
    delete grupos[id];
  }
  for (const tc of TIEMPOS_COMIDA) {
    if (grupos[tc.id] && grupos[tc.id].length > 0) {
      resultado.push({ grupoLabel: tc.label, grupoColor: tc.color, items: grupos[tc.id] });
      delete grupos[tc.id];
    }
  }
  if (grupos['__sin_asignar'] && grupos['__sin_asignar'].length > 0) {
    resultado.push({ grupoLabel: 'Sin asignar', grupoColor: '#94a3b8', items: grupos['__sin_asignar'] });
  }
  return resultado;
}

// ─── Ayudantes de paginación del PDF ───

// Elementos que no deben dividirse entre páginas al generar el PDF
// (equivalente a los `page-break-inside: avoid` del CSS de impresión).
export const PDF_AVOID_SPLIT_SELECTOR = [
  '.iv-header',
  '.iv-sheet-header',
  '.iv-meta-grid-full',
  '.iv-meta-bar-compact',
  '.iv-day-ribbon',
  '.iv-col-header',
  '.iv-col-footer',
  '.iv-card-alertas',
  '.iv-menu-grupo-pill',
  '.iv-menu-item-card',
  '.iv-menu-subitem',
  '.iv-montaje-top-box',
  '.iv-montaje-chips-box',
  '.iv-montaje-mantel-box',
  '.iv-montaje-subcard',
  '.iv-montaje-obs-callout',
  '.iv-empty-service-box',
  '.iv-empty-service-box-wide',
  '.iv-imagen-item',
].join(',');

// Mide los intervalos verticales de contenido (en px CSS, relativos al
// inicio de `root`): cada línea de texto (fuera de elementos no-divisibles)
// y los límites de los elementos que no deben dividirse. El paginador usa
// estos intervalos para que el corte de página nunca caiga dentro de una
// línea de texto ni parta un elemento (fila, cuadro de montaje, imagen,
// etc.) a la mitad.
export function measureSafeBreakPositions(root, avoidSelector) {
  const doc = root.ownerDocument;
  const rootTop = root.getBoundingClientRect().top;
  const intervals = [];

  // Límites (inicio/fin) de los elementos que no deben dividirse
  root.querySelectorAll(avoidSelector).forEach((n) => {
    const r = n.getBoundingClientRect();
    if (r.height <= 0) return;
    intervals.push({ t: r.top - rootTop, b: r.bottom - rootTop });
  });

  // Líneas de texto (solo fuera de elementos no-divisibles; dentro de ellos
  // solo se permite cortar en sus propios límites). Se usa el documento del
  // clon (root.ownerDocument) porque createRange/createTreeWalker exigen
  // operar sobre el mismo documento del nodo.
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  let node;
  while ((node = walker.nextNode())) {
    const text = (node.textContent || '').trim();
    if (!text) continue;
    let p = node.parentElement;
    let insideAvoid = false;
    while (p && p !== root) {
      if (p.matches(avoidSelector)) { insideAvoid = true; break; }
      p = p.parentElement;
    }
    if (insideAvoid) continue;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const lineRects = range.getClientRects();
    for (let i = 0; i < lineRects.length; i++) {
      const r = lineRects[i];
      if (r.height > 0) intervals.push({ t: r.top - rootTop, b: r.bottom - rootTop });
    }
  }

  return intervals.sort((a, b) => a.t - b.t);
}