import { TIEMPOS_COMIDA, TIEMPO_COMIDA_ORDER } from '../../constants/tiemposComida.js';
export const CATEGORIAS = [
  { id: 'menus',      label: 'Menús',       icon: '📋', color: '#6366f1' },
  { id: 'platillos',  label: 'Platillos',   icon: '🍽️', color: '#ec4899' },
  { id: 'entradas',   label: 'Entradas',    icon: '🍲', color: '#f97316' },
  { id: 'carnes',     label: 'Carnes',      icon: '🥩', color: '#ef4444' },
  { id: 'guarniciones', label: 'Guarniciones', icon: '🥗', color: '#10b981' },
  { id: 'salsas',     label: 'Salsas',      icon: '🫗', color: '#f59e0b' },
  { id: 'postres',    label: 'Postres',     icon: '🍰', color: '#ec4899' },
  { id: 'bebidas',    label: 'Bebidas',     icon: '🥤', color: '#06b6d4' },
  { id: 'refacciones', label: 'Refacciones', icon: '🥪', color: '#8b5cf6' },
  { id: 'boquitas',   label: 'Boquitas',    icon: '🍿', color: '#f43f5e' },
  { id: 'desayunos',  label: 'Desayunos',   icon: '🌅', color: '#f59e0b' },
  { id: 'alertas',    label: 'Alertas',     icon: '⚠️', color: '#ef4444' },
  { id: 'montaje',    label: 'Montaje',     icon: '🔧', color: '#64748b' },
  { id: 'imagenes',    label: 'Imágenes',    icon: '🖼️', color: '#06b6d4' },
];

export const TIPO_LABELS = {
  carne: 'CARNES', guarnición: 'GUARNICIONES', guarnicion: 'GUARNICIONES', guarniciones: 'GUARNICIONES',
  salsa: 'SALSAS', salsas: 'SALSAS', postre: 'POSTRES', postres: 'POSTRES', bebida: 'BEBIDAS', bebidas: 'BEBIDAS',
  proteina: 'PROTEÍNA', proteína: 'PROTEÍNA', proteinas: 'PROTEÍNAS', proteínas: 'PROTEÍNAS',
  entradas: 'ENTRADAS', entrada: 'ENTRADAS',
  refacción: 'REFACCIONES', refaccion: 'REFACCIONES', refacciones: 'REFACCIONES',
  boquita: 'BOQUITAS', boquitas: 'BOQUITAS',
  desayuno: 'DESAYUNOS', desayunos: 'DESAYUNOS',
};

export const METODOS_PREPARACION = [
  'A la plancha', 'Al vapor', 'Frito', 'Parrilla', 'Horneado',
  'Salteado', 'Guisado', 'Crudo/Fresco', 'Término medio', 'Bien cocido', 'Otro'
];

export const ALERTAS_PREDEFINIDAS = [
  { label: 'Sin Gluten', emoji: '🌾' },
  { label: 'Sin Lactosa', emoji: '🥛' },
  { label: 'Vegano', emoji: '🌱' },
  { label: 'Vegetariano', emoji: '🥗' },
  { label: 'Alérgeno', emoji: '⚠️' },
  { label: 'Sin Azúcar', emoji: '🍬' },
  { label: 'Bajo en Sodio', emoji: '🧂' },
];

export const TIPOS_MONTAJE = [
  'Escuela', 'Imperial', 'Banquete', 'Cóctel', 'Auditorio',
  'Mesa redonda', 'Buffet', 'U', 'Presidencial', 'Personalizado'
];



export const buildCustomTiempoComidaOrder = (customOrder) => {
  if (Array.isArray(customOrder) && customOrder.length > 0) {
    const map = {};
    customOrder.forEach((id, idx) => { map[id] = idx + 1; });
    return map;
  }
  return TIEMPO_COMIDA_ORDER;
};

export const sortItemsByTiempoComida = (items, customOrder) => {
  const order = buildCustomTiempoComidaOrder(customOrder);
  return [...items].sort((a, b) => {
    const aTc = order[a.tiempoComida] || 99;
    const bTc = order[b.tiempoComida] || 99;
    if (aTc !== bTc) return aTc - bTc;
    // Mismo tiempo de comida: mantener orden de inserción
    return 0;
  });
};

export const TC_ITEM = TIEMPOS_COMIDA; // alias for per-item use

export const MONTAJE_CAMPOS = [
  { key: 'tipo_montaje', label: 'Tipo de montaje', type: 'select', options: TIPOS_MONTAJE },
  { key: 'num_personas', label: 'Número de personas', type: 'number' },
  { key: 'horario', label: 'Horario', type: 'text' },
  { key: 'equipo_necesario', label: 'Equipo necesario', type: 'config-equipo' },
  { key: 'manteleria', label: 'Mantelería', type: 'text' },
  { key: 'mesas', label: 'Mesas', type: 'config-mesa' },
  { key: 'sillas', label: 'Sillas', type: 'config-silla' },
  { key: 'observaciones', label: 'Comentarios', type: 'textarea' },
];

export const compressImage = (file, maxW = 1200, maxH = 1200) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxW || height > maxH) {
          const ratio = Math.min(maxW / width, maxH / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Intentar compresión a WebP (calidad 0.75 para máxima nitidez y poco peso)
        canvas.toBlob(
          (blob) => {
            if (blob && (blob.type === 'image/webp' || blob.type.includes('webp'))) {
              const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
                type: 'image/webp',
                lastModified: Date.now()
              });
              resolve(compressedFile);
            } else {
              // Fallback automático a JPEG si el navegador no soporta codificación WebP en canvas
              canvas.toBlob(
                (jpegBlob) => {
                  if (jpegBlob) {
                    const compressedFile = new File([jpegBlob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", {
                      type: 'image/jpeg',
                      lastModified: Date.now()
                    });
                    resolve(compressedFile);
                  } else {
                    reject(new Error('Canvas compression failed'));
                  }
                },
                'image/jpeg',
                0.7
              );
            }
          },
          'image/webp',
          0.75
        );
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
};

export const dataURLtoFile = (dataurl, filename) => {
  try {
    const arr = dataurl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
  } catch (err) {
    console.error('Error converting base64 to file:', err);
    return null;
  }
};

export function crearDiaVacio(fecha) {
  return {
    id: null, fecha: fecha || new Date().toISOString().slice(0, 10),
    platillo: null, platilloDetalle: null,
    selectedItems: [], menuAsignado: null, montaje: [], alertas: [], alertaCustom: '', comentarioMenu: '',
    tiempoComida: null,
    salon: '', horario: '',
  };
}

export function mapCategoriaToTiempoComida(categoriaNombre) {
  if (!categoriaNombre) return null;
  const n = categoriaNombre.toLowerCase().trim();
  if (n.includes('desayuno')) return 'desayuno';
  if (n.includes('refacción') || n.includes('refaccion')) return 'refaccion_am';
  if (n.includes('almuerzo')) return 'almuerzo';
  if (n.includes('cena')) return 'cena';
  return null;
}

export function sumarDias(fechaStr, dias) {
  if (!fechaStr) return new Date().toISOString().slice(0, 10);
  const d = new Date(fechaStr + 'T12:00:00');
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

const MAX_DECIMAL_10_2 = 99999999.99;

export function isValidIsoCalendarDate(dateStr) {
  const clean = String(dateStr || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

export function hasPendingMontajeDraft(montajeData) {
  if (!montajeData || typeof montajeData !== 'object') return false;
  return Object.values(montajeData).some((val) => {
    if (val === null || val === undefined) return false;
    return String(val).trim().length > 0;
  });
}

export function mergePendingMontajeIntoDias(
  dias,
  activeDay,
  montajeData,
  montajeEditIdx = null,
  fallbackSalon = ''
) {
  if (!Array.isArray(dias) || dias.length === 0 || !hasPendingMontajeDraft(montajeData)) {
    return { dias, merged: false };
  }
  const safeDayIdx =
    Number.isInteger(activeDay) && activeDay >= 0 && activeDay < dias.length ? activeDay : 0;
  const targetDay = dias[safeDayIdx];
  if (!targetDay) return { dias, merged: false };

  const resolvedSalon =
    String(montajeData.salon || '').trim() ||
    String(targetDay.salon || '').trim() ||
    String(fallbackSalon || '').trim() ||
    'Sin salón';

  const entry = {
    ...montajeData,
    salon: resolvedSalon,
  };

  const nextDias = [...dias];
  const currentMontajes = [...(targetDay.montaje || [])];
  if (
    montajeEditIdx !== null &&
    montajeEditIdx !== undefined &&
    montajeEditIdx >= 0 &&
    montajeEditIdx < currentMontajes.length
  ) {
    currentMontajes[montajeEditIdx] = entry;
  } else {
    currentMontajes.push(entry);
  }

  nextDias[safeDayIdx] = {
    ...targetDay,
    montaje: currentMontajes,
  };
  return { dias: nextDias, merged: true };
}

function dayHasAnyContent(dia) {
  if (!dia || typeof dia !== 'object') return false;
  if (Array.isArray(dia.selectedItems) && dia.selectedItems.length > 0) return true;
  if (dia.menuAsignado && dia.menuAsignado.id) return true;
  if (Array.isArray(dia.montaje) && dia.montaje.length > 0) return true;
  if (Array.isArray(dia.alertas) && dia.alertas.length > 0) return true;
  if (typeof dia.alertaCustom === 'string' && dia.alertaCustom.trim().length > 0) return true;
  if (typeof dia.comentarioMenu === 'string' && dia.comentarioMenu.trim().length > 0) return true;
  return false;
}

/**
 * Valida y normaliza días e ítems antes de enviar a POST /api/informes/completo.
 * Retorna { ok: true, diasPayload } o { ok: false, error }.
 */
export function prepareInformeCompletoDias(dias, buildDayMeta) {
  if (!Array.isArray(dias) || dias.length === 0) {
    return { ok: false, error: 'Debes configurar al menos un día con fecha válida antes de guardar.' };
  }

  const diasPayload = [];
  for (let i = 0; i < dias.length; i++) {
    const dia = dias[i];
    const rawFecha = String(dia?.fecha || '').trim();
    if (!rawFecha) {
      if (dayHasAnyContent(dia)) {
        return {
          ok: false,
          error: `El Día ${i + 1} tiene contenido pero no tiene fecha asignada. Selecciona una fecha antes de guardar.`,
        };
      }
      continue;
    }

    const fechaIso = rawFecha.slice(0, 10);
    if (!isValidIsoCalendarDate(fechaIso)) {
      return { ok: false, error: `La fecha del Día ${i + 1} (${rawFecha}) no es válida.` };
    }

    const rawItems = Array.isArray(dia.selectedItems) ? dia.selectedItems : [];
    const normalizedItems = [];

    for (let j = 0; j < rawItems.length; j++) {
      const item = rawItems[j];
      const itemLabel = item?.ingrediente_nombre || `ítem #${j + 1}`;
      const ingId = Number(item?.ingrediente_id);
      if (!Number.isSafeInteger(ingId) || ingId <= 0) {
        return {
          ok: false,
          error: `Día ${i + 1}: el elemento "${itemLabel}" no tiene un ingrediente válido.`,
        };
      }

      let opcId = null;
      if (item?.opcion_id !== null && item?.opcion_id !== undefined && String(item.opcion_id).trim() !== '') {
        const parsedOpc = Number(item.opcion_id);
        if (!Number.isSafeInteger(parsedOpc) || parsedOpc <= 0) {
          return {
            ok: false,
            error: `Día ${i + 1}: la opción seleccionada para "${itemLabel}" no es válida.`,
          };
        }
        opcId = parsedOpc;
      }

      const rawQty = item?.cantidad;
      let cantidad = 1;
      if (rawQty !== '' && rawQty !== null && rawQty !== undefined) {
        const parsedQty = Number(rawQty);
        if (!Number.isFinite(parsedQty) || parsedQty < 0) {
          return {
            ok: false,
            error: `Día ${i + 1}: la cantidad de "${itemLabel}" debe ser un número válido mayor o igual a 0.`,
          };
        }
        if (parsedQty > MAX_DECIMAL_10_2) {
          return {
            ok: false,
            error: `Día ${i + 1}: la cantidad de "${itemLabel}" excede el límite permitido.`,
          };
        }
        cantidad = Math.round(parsedQty * 100) / 100;
      }

      const metodo = item?.metodo_preparacion ? String(item.metodo_preparacion).trim() : '';
      if (metodo.length > 100) {
        return {
          ok: false,
          error: `Día ${i + 1}: el método de preparación de "${itemLabel}" no puede exceder 100 caracteres.`,
        };
      }

      normalizedItems.push({
        menu_item_id: null,
        ingrediente_id: ingId,
        ingrediente_nombre: item?.ingrediente_nombre || null,
        opcion_id: opcId,
        opcion_nombre: item?.opcion_nombre || null,
        metodo_preparacion: metodo || null,
        cantidad_total: cantidad,
        notas: item?.notas ? String(item.notas) : '',
      });
    }

    const meta = buildDayMeta(dia, i);
    const menuIdRaw = meta.menu_id;
    const menuId =
      menuIdRaw !== null && menuIdRaw !== undefined && String(menuIdRaw).trim() !== ''
        ? Number(menuIdRaw)
        : null;
    if (menuId !== null && (!Number.isSafeInteger(menuId) || menuId <= 0)) {
      return { ok: false, error: `Día ${i + 1}: el menú asignado no es válido.` };
    }

    diasPayload.push({
      fecha_evento: fechaIso,
      menu_id: menuId,
      menu_nombre: meta.menu_nombre || null,
      descripcion_montaje: meta.descripcion_montaje ?? null,
      comentario_menu: meta.comentario_menu ?? null,
      items: normalizedItems,
    });
  }

  if (diasPayload.length === 0) {
    return { ok: false, error: 'Debes configurar al menos un día con fecha válida antes de guardar.' };
  }

  return { ok: true, diasPayload };
}