import DOMPurify from 'dompurify';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapa texto plano antes de interpolarlo en plantillas HTML (tablas, reportes, impresiones).
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Sanitiza fragmentos HTML permitidos en UI evitando scripts, iframes y atributos on*.
 */
export function sanitizeHtml(html) {
  const raw = String(html ?? '');
  if (!raw) return '';
  if (typeof window === 'undefined' || typeof DOMPurify?.sanitize !== 'function') {
    return escapeHtml(raw);
  }
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
  });
}
