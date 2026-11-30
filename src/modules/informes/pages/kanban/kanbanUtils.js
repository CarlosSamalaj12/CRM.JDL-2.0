export const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const dayShortNames = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

export const statusMap = {
  4: { label: 'Confirmado', color: 'green' },
  7: { label: 'Pre-reserva', color: 'fucsia' },
  8: { label: 'Mantenimiento', color: 'purple' },
};
export const mobileStatusMap = {
  4: { label: 'C', color: 'green' },
  7: { label: 'PR', color: 'fucsia' },
  8: { label: 'MNT', color: 'purple' },
};

export function formatDateShort(iso) {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-ES', { day:'numeric', month:'short' });
}
export const toLocalIsoDate = (d) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};
export const fmtTime = (t) => (t || '').slice(0, 5) || '??:??';

export const getDayLabelFull = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T12:00:00');
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const weekday = cap(d.toLocaleDateString('es-ES', { weekday: 'long' }));
  const day = d.getDate();
  const month = d.toLocaleDateString('es-ES', { month: 'long' });
  return `${weekday}, ${day} de ${month}`;
};

// Helper para normalizar el ID base de eventos multi-slot (ej. "evt_123_s2_20260728" -> "evt_123")
export const getEventGroupId = (idOcupacion) =>
  String(idOcupacion || '').replace(/_s\d+_\d{6,}$/, '');

// Obtener cantidades de comida por evento+fecha desde weeklyServices
export const getServiceCounts = (services, idOcupacion, fecha) => {
  if (!services || services.length === 0 || !idOcupacion || !fecha) return null;
  const baseId = getEventGroupId(idOcupacion);
  const dayServices = services.filter(s => {
    const rawDate = String(s.FechaServicio || '');
    const cleanDate = rawDate.includes('T') ? rawDate.split('T')[0] : rawDate.slice(0, 10);
    const sBaseId = getEventGroupId(s.Idocupacion);
    return cleanDate === fecha && (String(s.Idocupacion) === String(idOcupacion) || sBaseId === baseId);
  });
  if (dayServices.length === 0) return null;
  const result = {
    desayunos: 0,
    refacciones_am: 0,
    ref_am: 0,
    almuerzos: 0,
    refacciones_pm: 0,
    ref_pm: 0,
    cenas: 0,
  };
  for (const s of dayServices) {
    const tipo = s.TipoServicio;
    const cantidad = Number(s.cantidad) || 0;
    if (tipo === 'desayunos') {
      result.desayunos += cantidad;
    } else if (tipo === 'refacciones_am' || tipo === 'ref_am') {
      result.refacciones_am += cantidad;
      result.ref_am += cantidad;
    } else if (tipo === 'almuerzos') {
      result.almuerzos += cantidad;
    } else if (tipo === 'refacciones_pm' || tipo === 'ref_pm') {
      result.refacciones_pm += cantidad;
      result.ref_pm += cantidad;
    } else if (tipo === 'cenas') {
      result.cenas += cantidad;
    } else if (tipo in result) {
      result[tipo] += cantidad;
    }
  }
  return result;
};