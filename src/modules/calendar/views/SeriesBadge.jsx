export default function SeriesBadge({ label, color = '#2563eb', compact = false }) {
  if (!label) return null;
  return (
    <span style={{
      alignSelf: 'flex-start',
      padding: compact ? '2px 6px' : '3px 8px',
      borderRadius: '999px',
      fontSize: compact ? '8px' : '10px',
      fontWeight: '800',
      color,
      background: `${color}12`,
      border: `1px solid ${color}35`,
      whiteSpace: 'nowrap'
    }}>
      {label}
    </span>
  );
}