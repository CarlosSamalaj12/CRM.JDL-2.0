import { AlertTriangle, BarChart3, Calendar, ChevronDown, ChevronUp, ClipboardList, Clock, Download, Eye, Handshake, Inbox, LayoutGrid, LayoutList, Link as LinkIcon, Loader2, Lock, Mail, MapPin, Pencil, Phone, Plus, RefreshCw, RotateCcw, Search, Trash2, TrendingUp, Trophy, Users, X, XCircle } from 'lucide-react';
import { ESTADO_MAP, formatDiasAsignado, formatDuration, formatFechaCompleta } from './posiblesVentasUtils';
const ICONS = {
  handshake: Handshake,
  clipboard: ClipboardList,
  clock: Clock,
  eye: Eye,
  trophy: Trophy,
  xCircle: XCircle,
  trendingUp: TrendingUp,
  alertTriangle: AlertTriangle,
  calendar: Calendar,
  mapPin: MapPin,
  users: Users,
  phone: Phone,
  mail: Mail,
  refresh: RefreshCw,
  link: LinkIcon,
  rotateCcw: RotateCcw,
  trash: Trash2,
  pencil: Pencil,
  search: Search,
  loader: Loader2,
  inbox: Inbox,
  barChart: BarChart3,
  plus: Plus,
  x: X,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  lock: Lock,
  download: Download,
  layoutList: LayoutList,
  layoutGrid: LayoutGrid,
};

export function Icon({ name, size = 16, color, strokeWidth = 2, style, className }) {
  const Component = ICONS[name];
  if (!Component) return null;
  return (
    <Component
      size={size}
      color={color || 'currentColor'}
      strokeWidth={strokeWidth}
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
      className={className}
    />
  );
}

export function MetricCardClean({ label, value, subtitle, pill, dotColor, isAttention, onClick, active }) {
  return (
    <div
      onClick={onClick}
      style={{
        background: isAttention ? '#fff1f2' : '#ffffff',
        border: isAttention ? '1px solid #fecdd3' : (active ? '1.5px solid #0f766e' : '1px solid #e2e8f0'),
        borderRadius: '10px',
        padding: '8px 14px',
        minWidth: '110px',
        flex: '1 1 auto',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.15s ease',
        boxShadow: active ? '0 2px 6px rgba(15,118,110,0.15)' : '0 1px 2px rgba(0,0,0,0.02)',
      }}
      onMouseEnter={e => {
        if (onClick) {
          e.currentTarget.style.borderColor = isAttention ? '#f43f5e' : '#94a3b8';
          e.currentTarget.style.transform = 'translateY(-1px)';
        }
      }}
      onMouseLeave={e => {
        if (onClick) {
          e.currentTarget.style.borderColor = isAttention ? '#fecdd3' : (active ? '#0f766e' : '#e2e8f0');
          e.currentTarget.style.transform = 'translateY(0)';
        }
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
        <span style={{
          fontSize: '9.5px',
          fontWeight: 800,
          color: isAttention ? '#e11d48' : '#64748b',
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}>
          {label}
        </span>
        {dotColor && (
          <span style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: dotColor,
            flexShrink: 0,
          }} />
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
        <span style={{
          fontSize: '18px',
          fontWeight: 800,
          color: isAttention ? '#e11d48' : '#0f172a',
          lineHeight: 1.1,
        }}>
          {value}
        </span>
        {pill && (
          <span style={{
            background: pill.bg || '#f1f5f9',
            color: pill.color || '#475569',
            border: pill.border ? `1px solid ${pill.border}` : 'none',
            fontSize: '10px',
            fontWeight: 700,
            padding: '1px 6px',
            borderRadius: '4px',
            whiteSpace: 'nowrap',
          }}>
            {pill.text}
          </span>
        )}
        {subtitle && (
          <span style={{
            fontSize: '11px',
            fontWeight: 600,
            color: isAttention ? '#e11d48' : (subtitle.color || '#64748b'),
            whiteSpace: 'nowrap',
          }}>
            {typeof subtitle === 'string' ? subtitle : subtitle.text}
          </span>
        )}
      </div>
    </div>
  );
}

export function EstadoPillClean({ estado }) {
  const est = ESTADO_MAP[estado] || ESTADO_MAP.pendiente;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '5px',
      fontSize: '11px', fontWeight: 700, color: est.color,
      padding: '2px 9px', borderRadius: '999px',
      background: est.softBg || est.bg,
      border: `1px solid ${est.border}`,
      whiteSpace: 'nowrap',
    }}>
      <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: est.color }} />
      {est.label}
    </span>
  );
}

export const EstadoPill = EstadoPillClean;

export function QuickFilterChip({ active, count, label, color, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '6px',
        padding: '5px 12px', borderRadius: '999px',
        border: active ? `1.5px solid ${color}` : '1px solid #cbd5e1',
        background: active ? `${color}15` : '#ffffff',
        color: active ? color : '#475569',
        fontSize: '12px', fontWeight: 700, cursor: 'pointer',
        transition: 'all 0.12s',
      }}
    >
      {label}
      <span style={{
        background: active ? color : '#f1f5f9',
        color: active ? '#ffffff' : '#64748b',
        padding: '1px 6px', borderRadius: '999px',
        fontSize: '10.5px', fontWeight: 800, minWidth: '18px', textAlign: 'center',
      }}>{count}</span>
    </button>
  );
}

export function ViewSegmented({ value, onChange, adminCount }) {
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center',
      background: '#f1f5f9', borderRadius: '10px', padding: '3px',
      border: '1px solid #cbd5e1',
    }}>
      <button
        onClick={() => onChange('activas')}
        style={{
          padding: '5px 14px', borderRadius: '7px', border: 'none',
          background: value === 'activas' ? '#ffffff' : 'transparent',
          color: value === 'activas' ? '#0f172a' : '#64748b',
          fontWeight: value === 'activas' ? 800 : 600,
          fontSize: '12px', cursor: 'pointer',
          boxShadow: value === 'activas' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
          transition: 'all 0.12s',
          display: 'inline-flex', alignItems: 'center', gap: '5px',
        }}
      >
        <Icon name="clipboard" size={13} color={value === 'activas' ? '#0f172a' : '#64748b'} strokeWidth={2.3} />
        Activas
      </button>
      <button
        onClick={() => onChange('eliminadas')}
        style={{
          padding: '5px 14px', borderRadius: '7px', border: 'none',
          background: value === 'eliminadas' ? '#ffffff' : 'transparent',
          color: value === 'eliminadas' ? '#dc2626' : '#64748b',
          fontWeight: value === 'eliminadas' ? 800 : 600,
          fontSize: '12px', cursor: 'pointer',
          boxShadow: value === 'eliminadas' ? '0 1px 3px rgba(220,38,38,0.15)' : 'none',
          transition: 'all 0.12s',
          display: 'inline-flex', alignItems: 'center', gap: '5px',
        }}
      >
        <Icon name="trash" size={13} color={value === 'eliminadas' ? '#dc2626' : '#64748b'} strokeWidth={2.3} />
        Eliminadas
        {adminCount > 0 && (
          <span style={{
            background: '#dc2626', color: '#ffffff',
            padding: '1px 6px', borderRadius: '999px',
            fontSize: '10px', fontWeight: 800, minWidth: '18px', textAlign: 'center',
          }}>{adminCount}</span>
        )}
      </button>
    </div>
  );
}

export function DeletedLeadCard({ lead, restoring, onRestore }) {
  return (
    <div style={{
      display: 'flex', background: '#ffffff',
      border: '1px solid #fecaca', borderRadius: '12px',
      overflow: 'hidden', opacity: 0.95,
    }}>
      <div style={{ width: '4px', background: '#dc2626', flexShrink: 0 }} />
      <div style={{ flex: 1, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{
            width: '34px', height: '34px', borderRadius: '50%',
            background: '#fef2f2', color: '#dc2626',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 800, fontSize: '13px', flexShrink: 0,
          }}>
            {(lead.nombreCliente || '?').trim().charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a' }}>{lead.nombreCliente}</span>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '4px',
                fontSize: '10.5px', fontWeight: 800, color: '#dc2626',
                padding: '2px 8px', borderRadius: '999px',
                background: '#fef2f2', border: '1px solid #fecaca',
              }}>
                <Icon name="trash" size={11} color="#dc2626" strokeWidth={2.5} />
                Eliminada
              </span>
              {lead.estado && (
                <EstadoPill estado={lead.estado} />
              )}
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', fontWeight: 600, display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {lead.vendedorNombre ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Icon name="users" size={12} color="#94a3b8" strokeWidth={2.2} />
                  <span>Asignado: {lead.vendedorNombre}</span>
                  {lead.creadoPorNombre && (
                    <span style={{ color: '#64748b' }}> · por {lead.creadoPorNombre}</span>
                  )}
                  {(lead.asignadoEn || lead.creadoEn) && (
                    <span style={{ color: '#94a3b8', fontSize: '10.5px' }} title={`Asignado el ${formatFechaCompleta(lead.asignadoEn || lead.creadoEn)}`}>
                      (hace {formatDiasAsignado(lead.asignadoEn || lead.creadoEn)})
                    </span>
                  )}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#d97706' }}>
                  <Icon name="alertTriangle" size={12} color="#d97706" strokeWidth={2.3} />
                  <span>Sin vendedor asignado</span>
                  {lead.creadoPorNombre && (
                    <span style={{ color: '#64748b' }}> · registrado por {lead.creadoPorNombre}</span>
                  )}
                </span>
              )}
              {lead.tomadoPorOtro && lead.atendidoPorNombre && (
                <span style={{
                  fontSize: '10.5px', color: '#0369a1', fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                  background: '#e0f2fe', padding: '1px 5px', borderRadius: '4px', border: '1px solid #bae6fd', width: 'fit-content'
                }}>
                  <Icon name="alertTriangle" size={10} color="#0284c7" strokeWidth={2.5} />
                  Reserva atendida por: {lead.atendidoPorNombre}
                </span>
              )}
            </div>
          </div>
        </div>

        {(lead.fechaEvento || (lead.salones || []).length > 0 || lead.pax) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', fontSize: '11.5px', color: '#334155', fontWeight: 600 }}>
            {lead.fechaEvento && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Icon name="calendar" size={13} color="#94a3b8" strokeWidth={2.2} />
                {lead.fechaEvento}
              </span>
            )}
            {(lead.salones || []).length > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Icon name="mapPin" size={13} color="#94a3b8" strokeWidth={2.2} />
                {(lead.salones || []).join(', ')}
              </span>
            )}
            {lead.pax ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Icon name="users" size={13} color="#94a3b8" strokeWidth={2.2} />
                {lead.pax} pax
              </span>
            ) : null}
          </div>
        )}

        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexWrap: 'wrap', gap: '8px', paddingTop: '4px',
          borderTop: '1px dashed #fecaca',
        }}>
          <div style={{ fontSize: '11px', color: '#7f1d1d', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Icon name="trash" size={12} color="#7f1d1d" strokeWidth={2.3} />
            Eliminada {lead.deletedAt ? `el ${new Date(String(lead.deletedAt).replace(' ', 'T')).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
            {lead.deletedPorNombre ? ` por ${lead.deletedPorNombre}` : ''}
          </div>
          <button
            onClick={onRestore}
            disabled={restoring}
            style={{
              fontSize: '11.5px', fontWeight: 800, padding: '6px 12px', borderRadius: '7px',
              border: '1.5px solid #0f766e', background: restoring ? '#a7f3d0' : '#ccfbf1',
              color: '#0f766e', cursor: restoring ? 'default' : 'pointer',
              whiteSpace: 'nowrap', opacity: restoring ? 0.7 : 1,
              display: 'inline-flex', alignItems: 'center', gap: '5px',
            }}
          >
            {restoring ? (
              <>
                <Icon name="loader" size={12} color="#0f766e" className="pv-spin" strokeWidth={2.3} />
                Restaurando...
              </>
            ) : (
              <>
                <Icon name="rotateCcw" size={12} color="#0f766e" strokeWidth={2.3} />
                Restaurar
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function VendedorCard({ row }) {
  const initial = (row.nombre || '?').trim().charAt(0).toUpperCase();
  const hue = (row.nombre || 'x').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const convColor = row.pctConversion >= 50 ? '#059669' : row.pctConversion >= 25 ? '#f59e0b' : '#ef4444';
  const isSinAsignar = !row.vendedorId;
  return (
    <div style={{
      background: '#ffffff', border: `1px solid ${isSinAsignar ? '#fde68a' : '#cbd5e1'}`, borderRadius: '10px',
      padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '10px',
    }}>
      <div style={{
        width: '32px', height: '32px', borderRadius: '50%',
        background: isSinAsignar ? '#fef3c7' : `hsl(${hue}, 65%, 88%)`,
        color: isSinAsignar ? '#b45309' : `hsl(${hue}, 50%, 35%)`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 800, fontSize: '13px', flexShrink: 0,
      }}>
        {isSinAsignar ? (
          <Icon name="alertTriangle" size={16} color="#b45309" strokeWidth={2.4} />
        ) : initial}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {row.nombre}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '3px',
            fontSize: '10.5px', fontWeight: 800, color: isSinAsignar ? '#b45309' : '#0f766e',
            padding: '2px 7px', borderRadius: '999px',
            background: isSinAsignar ? '#fef3c7' : '#f0fdfa',
            border: `1px solid ${isSinAsignar ? '#fde68a' : '#99f6e4'}`,
          }}>
            <Icon name={isSinAsignar ? 'inbox' : 'handshake'} size={10} color={isSinAsignar ? '#b45309' : '#0f766e'} strokeWidth={2.4} />
            Asignados: {row.total}
          </span>
          <span style={{ fontSize: '10.5px', color: '#d97706', fontWeight: 700 }}>{row.pendiente} pend.</span>
          <span style={{ fontSize: '10.5px', color: '#047857', fontWeight: 700 }}>{row.ganada} gan.</span>
          <span style={{ fontSize: '10.5px', color: '#b91c1c', fontWeight: 700 }}>{row.perdida} perd.</span>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: '13px', fontWeight: 900, color: convColor }}>{row.pctConversion}%</div>
        <div
          style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}
        >
          {row.respuestaPromedioMs ? (
            <>
              <Icon name="clock" size={10} color="#94a3b8" strokeWidth={2.5} />
              {formatDuration(row.respuestaPromedioMs)}
            </>
          ) : '—'}
        </div>
      </div>
    </div>
  );
}