import Swal from 'sweetalert2';
export const swalBase = {
  background: '#ffffff',
  color: '#0f172a',
  customClass: {
    popup: 'pv-swal-popup',
    title: 'pv-swal-title',
    htmlContainer: 'pv-swal-html',
    confirmButton: 'pv-swal-confirm',
    cancelButton: 'pv-swal-cancel',
  },
  buttonsStyling: false,
  reverseButtons: true,
  heightAuto: false,
};

export function swalConfirmDelete(nombreCliente) {
  return Swal.fire({
    ...swalBase,
    icon: 'warning',
    iconColor: '#dc2626',
    title: '¿Eliminar evento asignado?',
    html: `Vas a eliminar el evento asignado de <strong>"${nombreCliente}"</strong>.<br>Esta acción no se puede deshacer.`,
    showCancelButton: true,
    confirmButtonText: '🗑️ Sí, eliminar',
    cancelButtonText: 'Cancelar',
  });
}

export function swalError(title, message) {
  return Swal.fire({
    ...swalBase,
    icon: 'error',
    iconColor: '#dc2626',
    title,
    text: message,
    confirmButtonText: 'Entendido',
  });
}

export function swalConfirmRestore(nombreCliente) {
  return Swal.fire({
    ...swalBase,
    icon: 'question',
    iconColor: '#0f766e',
    title: '¿Restaurar evento asignado?',
    html: `El evento asignado de <strong>"${nombreCliente}"</strong> volverá a estar activo y visible en la lista principal.`,
    showCancelButton: true,
    confirmButtonText: '↩️ Sí, restaurar',
    cancelButtonText: 'Cancelar',
  });
}

export const SERVICIOS_FIJOS = ['Comida', 'Montaje', 'Decoración', 'Sonido', 'Iluminación', 'Habitaciones', 'Coordinación'];

export const ESTADOS = [
  { key: 'pendiente', label: 'Pendiente', color: '#d97706', bg: '#fffbeb', border: '#fde68a', softBg: '#fef3c7' },
  { key: 'en_proceso', label: 'En proceso', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', softBg: '#dbeafe' },
  { key: 'ganada', label: 'Ganada', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0', softBg: '#d1fae5' },
  { key: 'perdida', label: 'Perdida', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', softBg: '#fee2e2' },
];

export const ESTADO_MAP = Object.fromEntries(ESTADOS.map(e => [e.key, e]));

// ─── Componentes auxiliares ─────────────────────────────────

export const AVATAR_PALETTES = [
  { bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' },
  { bg: '#ecfdf5', color: '#059669', border: '#a7f3d0' },
  { bg: '#f5f3ff', color: '#7c3aed', border: '#ddd6fe' },
  { bg: '#fff1f2', color: '#e11d48', border: '#fecdd3' },
  { bg: '#fffbeb', color: '#d97706', border: '#fde68a' },
  { bg: '#f0fdfa', color: '#0d9488', border: '#99f6e4' },
];

export function getInitials(name) {
  if (!name) return '?';
  const clean = String(name).replace(/\(.*?\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function getAvatarStyle(name, estado) {
  if (estado === 'perdida') {
    return { bg: '#fff1f2', color: '#e11d48', border: '#fecdd3' };
  }
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
  }
  const idx = Math.abs(hash) % (AVATAR_PALETTES.length - 1);
  return AVATAR_PALETTES[idx];
}

export function formatDiaSeguimientoShort(val) {
  const d = toDateObj(val);
  if (!d) return null;
  const diaSemana = d.toLocaleDateString('es-ES', { weekday: 'short' });
  const diaNum = d.getDate();
  const mes = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  const hora = d.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: true });
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  return `${cap(diaSemana)}, ${diaNum} ${mes} · ${hora}`;
}

export function btnAction(color, bg, border) {
  return {
    fontSize: '11.5px', fontWeight: 700, height: '30px', padding: '0 10px', borderRadius: '8px',
    border: `1.5px solid ${border}`, background: bg, color, cursor: 'pointer',
    whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
    boxSizing: 'border-box',
  };
}

// ─── Helpers de fecha ──────────────────────────────────────
export function parseServicios(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(String).filter(Boolean);
}
export function toDateObj(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const d = new Date(String(val).replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}
export function formatFechaCompleta(val) {
  const d = toDateObj(val);
  if (!d) return '—';
  const fecha = d.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const hora = d.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${fecha} a las ${hora}`;
}
export function formatDiaSeguimiento(val) {
  const d = toDateObj(val);
  if (!d) return '—';

  const hoy = new Date();
  const esMismoDia = (a, b) => (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );

  const ayer = new Date(hoy);
  ayer.setDate(ayer.getDate() - 1);

  const hora = d.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: true });

  if (esMismoDia(d, hoy)) {
    return `Hoy a las ${hora}`;
  }
  if (esMismoDia(d, ayer)) {
    return `Ayer a las ${hora}`;
  }

  const weekdayRaw = d.toLocaleDateString('es-ES', { weekday: 'short' });
  const weekday = weekdayRaw ? weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1).replace('.', '') : '';
  const diaMes = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const año = d.getFullYear() !== hoy.getFullYear() ? ` ${d.getFullYear()}` : '';

  return `${weekday}, ${diaMes}${año} · ${hora}`;
}
export function formatDuration(ms) {
  if (!ms || ms < 0 || isNaN(ms)) return '—';
  const minutos = Math.floor(ms / 60000);
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `${horas}h ${minutos % 60}m`;
  const dias = Math.floor(horas / 24);
  return `${dias}d ${horas % 24}h`;
}
export function formatDiasAsignado(val) {
  const d = toDateObj(val);
  if (!d) return '—';
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 0) return '< 1 día';
  const dias = Math.floor(diffMs / 86400000);
  if (dias === 0) {
    const horas = Math.floor(diffMs / 3600000);
    return horas > 0 ? `${horas}h` : '< 1h';
  }
  return dias === 1 ? '1 día' : `${dias} días`;
}

export function formatTiempoTranscurrido(val) {
  const d = toDateObj(val);
  if (!d) return '0m';
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 0) return '0m';
  const minTotales = Math.floor(diffMs / 60000);
  const dias = Math.floor(minTotales / (24 * 60));
  const horas = Math.floor((minTotales % (24 * 60)) / 60);
  const minutos = minTotales % 60;

  if (dias > 0) {
    return `${dias}d ${horas}h ${minutos}m`;
  } else if (horas > 0) {
    return `${horas}h ${minutos}m`;
  } else {
    return `${minutos}m`;
  }
}