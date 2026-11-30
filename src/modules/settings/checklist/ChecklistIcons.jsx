export const XIcon = () => (
  <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M4 4l10 10M14 4l-10 10" />
  </svg>
);

export function HistoryBadge({ history }) {
  if (!history || history.length === 0) return null;
  const last = history[history.length - 1];
  const d = new Date(last.timestamp);
  const dateStr = d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 500, marginLeft: '8px' }}>
      {'\u00daltima edici\u00f3n: '}{last.userName} ({dateStr})
    </span>
  );
}
