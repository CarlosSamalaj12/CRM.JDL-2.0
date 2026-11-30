import { IconBuilding, IconClock } from '../../components/Icons.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { fmtTime, getServiceCounts, statusMap } from './kanbanUtils';
export default function MobileTablaCard({
  event,
  dayNum,
  dayIso,
  highlighted,
  navigate,
  weeklyServices,
}) {
  const toast = useToast();
  const status = statusMap[event.Estatuscotizacion] || { label: 'Confirmado', color: 'green' };
  const statusLabel = status.label.toUpperCase();
  const isConfirmado = event.Estatuscotizacion === 4;
  const isPrereserva = event.Estatuscotizacion === 7;
  const isMantenimiento = event.Estatuscotizacion === 8;

  const statusBg = isConfirmado ? '#ecfdf5' : isPrereserva ? '#fdf2f8' : isMantenimiento ? '#f5f3ff' : '#f1f5f9';
  const statusColor = isConfirmado ? '#059669' : isPrereserva ? '#db2777' : isMantenimiento ? '#7c3aed' : '#475569';
  const statusBorder = isConfirmado ? '#a7f3d0' : isPrereserva ? '#fbcfe8' : isMantenimiento ? '#ddd6fe' : '#cbd5e1';

  // Obtener conteos de alimentos de weeklyServices o del evento
  const targetDate = dayIso || (event.FechaEvento ? String(event.FechaEvento).slice(0, 10) : (event.displayDate || ''));
  const sCounts = (weeklyServices && weeklyServices.length > 0)
    ? getServiceCounts(weeklyServices, event.Idocupacion, targetDate)
    : null;

  const des = sCounts ? (Number(sCounts.desayunos) || 0) : (Number(event.cant_desayunos) || 0);
  const alm = sCounts ? (Number(sCounts.almuerzos) || 0) : (Number(event.cant_almuerzos) || 0);
  const cen = sCounts ? (Number(sCounts.cenas) || 0) : (Number(event.cant_cenas) || 0);
  const refAm = sCounts ? (Number(sCounts.refacciones_am || sCounts.ref_am) || 0) : (Number(event.cant_refacciones_am) || 0);
  const refPm = sCounts ? (Number(sCounts.refacciones_pm || sCounts.ref_pm) || 0) : (Number(event.cant_refacciones_pm) || 0);

  const hasAlertas = (event.tiene_alertas === 1 || event.tiene_alertas === true);
  const hasFood = (des > 0 || alm > 0 || cen > 0 || refAm > 0 || refPm > 0);

  const dateQs = targetDate ? `?date=${String(targetDate).slice(0, 10)}` : '';

  return (
    <div
      id={`evento-${event.Idocupacion}`}
      onClick={() => {
        if (!event.tiene_informe) {
          const fecha = String(targetDate || '').slice(0, 10);
          const salon = event.Salon || event.nombre_salon || '';
          const msg = salon
            ? `No hay informe creado para este día (${fecha} · ${salon})`
            : `No hay informe creado para este día (${fecha})`;
          toast?.info?.(msg, { duration: 3500 });
          return;
        }
        navigate(`/informe/${event.Idocupacion}${dateQs}`);
      }}
      style={{
        background: '#ffffff',
        border: highlighted ? '2px solid #8b5cf6' : '1px solid #e2e8f0',
        borderRadius: '16px',
        padding: '14px 16px',
        boxShadow: highlighted ? '0 0 16px rgba(139, 92, 246, 0.25)' : '0 2px 6px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '9px',
        cursor: 'pointer',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
      }}
    >
      {/* Top Row: Estado pill + Día + Pax */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              background: statusBg,
              color: statusColor,
              border: `1px solid ${statusBorder}`,
              borderRadius: '999px',
              padding: '2px 8px',
              fontSize: '10.5px',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              letterSpacing: '0.02em',
            }}
          >
            <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: statusColor }} />
            {statusLabel}
          </span>

          <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>
            Día {dayNum}
          </span>
        </div>

        <div>
          <span style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>
            {event.Pax || 0}
          </span>
          <span style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', marginLeft: '3px' }}>
            PAX
          </span>
        </div>
      </div>

      {/* Middle: Institución en negrita */}
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: '15px',
            fontWeight: 800,
            color: '#0f172a',
            letterSpacing: '-0.01em',
            textTransform: 'uppercase',
            lineHeight: 1.25,
          }}
        >
          {event.Institucion || event.NombreEvento || 'Evento sin nombre'}
        </h3>
      </div>

      {/* Bottom: Salón con badge + Horario */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '6px',
              background: '#eef2ff',
              color: '#4f46e5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <IconBuilding size={13} color="#4f46e5" strokeWidth={2.3} />
          </div>
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#1e293b' }}>
            {event.Salon || 'Sin salón'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748b', fontSize: '12px', fontWeight: 600 }}>
          <IconClock size={13} color="#64748b" strokeWidth={2.3} />
          <span>{fmtTime(event.HoraI)} - {fmtTime(event.HoraF)}</span>
        </div>
      </div>

      {/* Alimentos / Alertas si aplican - Badges independientes sin 0 suelto */}
      {(hasFood || hasAlertas) ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px',
            paddingTop: '6px',
            borderTop: '1px dashed #f1f5f9',
          }}
        >
          {des > 0 ? (
            <span style={{ fontSize: '11px', color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
              🍳 {des} Des
            </span>
          ) : null}

          {refAm > 0 ? (
            <span style={{ fontSize: '11px', color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
              ☕ {refAm} Ref.AM
            </span>
          ) : null}

          {alm > 0 ? (
            <span style={{ fontSize: '11px', color: '#047857', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
              🍽️ {alm} Alm
            </span>
          ) : null}

          {refPm > 0 ? (
            <span style={{ fontSize: '11px', color: '#7c3aed', background: '#faf5ff', border: '1px solid #e9d5ff', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
              🍪 {refPm} Ref.PM
            </span>
          ) : null}

          {cen > 0 ? (
            <span style={{ fontSize: '11px', color: '#be123c', background: '#fff1f2', border: '1px solid #fecdd3', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
              🍲 {cen} Cen
            </span>
          ) : null}

          {hasAlertas ? (
            <span
              style={{
                fontSize: '10.5px',
                color: '#b45309',
                background: '#fef3c7',
                border: '1px solid #fde68a',
                padding: '2px 7px',
                borderRadius: '6px',
                fontWeight: 700,
              }}
            >
              ⚠️ Alertas
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}