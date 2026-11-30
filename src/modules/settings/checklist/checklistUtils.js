export const SECTION_TYPE_OPTIONS = [
  { value: 'operativa', label: '⚙️ Operativa', desc: 'Pendiente / Cumplido' },
  { value: 'evaluacion', label: '⭐ Evaluación', desc: 'Malo / Regular / Bueno / Excelente' },
];

export const RATING_LEVELS = [
  { value: 'muy_malo', label: 'Muy malo', score: 1, dot: '#991b1b' },
  { value: 'malo', label: 'Malo', score: 2.5, dot: '#dc2626' },
  { value: 'regular', label: 'Regular', score: 5, dot: '#d97706' },
  { value: 'bueno', label: 'Bueno', score: 7.5, dot: '#16a34a' },
  { value: 'excelente', label: 'Excelente', score: 10, dot: '#7c3aed' },
  { value: 'no_aplica', label: 'N/A', score: 0, dot: '#94a3b8' },
];

// Helper: asegurar que cualquier link público use el origin actual (http://localhost:5173 en local)
export function formatChecklistPublicUrl(rawUrl, token) {
  if (typeof window !== 'undefined' && window.location?.origin) {
    if (token) return `${window.location.origin}/checklist-public/${token}`;
    if (rawUrl && (rawUrl.includes(':4000') || rawUrl.includes('127.0.0.1:4000') || rawUrl.includes('localhost:4000'))) {
      return rawUrl.replace(/https?:\/\/[^/]+/, window.location.origin);
    }
  }
  return rawUrl || '';
}

// PIN de Admin para autorizar re-edición de la Evaluación después de guardada.
export const EVALUATION_UNLOCK_PIN = '20273131';

export function normalizeRole(role) {
  const raw = String(role || '').trim().toLowerCase();
  if (raw === 'admin') return 'Admin';
  if (raw === 'frontoffice' || raw === 'front_office' || raw === 'recepcionista') return 'FrontOffice';
  if (raw === 'vendedor' || raw === 'sales') return 'Vendedor';
  if (raw === 'coordinador') return 'Coordinador';
  if (raw === 'eventos') return 'Eventos';
  return role || '';
}

export function buildHistoryEntry(user) {
  return {
    userId: user?.id || '',
    userName: user?.fullName || user?.name || user?.username || 'Desconocido',
    userRole: normalizeRole(user?.role),
    timestamp: new Date().toISOString(),
    action: 'edit',
  };
}

export const TAB_OPERATIVA = 'operativa';
export const TAB_EVALUACION = 'evaluacion';
