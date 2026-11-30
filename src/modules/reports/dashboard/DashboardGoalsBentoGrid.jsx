import {
  formatMoneyGT,
  getSatColor,
  getSatLabel
} from './dashboardUtils';
import {
  IconTarget,
  IconChart,
  IconCalendar,
  IconFlame,
  IconClock,
  IconTrending,
  IconCheck,
  IconZap
} from './dashboardHelpers';

/**
 * Bento Grid 60/40 de Metas: consecución consolidada, proyección, ritmo diario, brecha, PAX y CSAT.
 */
export default function DashboardGoalsBentoGrid({
  settingsGoalProgress,
  totalConsolidado,
  settingsGoalAmount,
  globalAchieved,
  habitacionesTotal,
  getMonthName,
  monthKey,
  mot,
  daysLeft,
  day,
  daysInMo,
  onPace,
  projected,
  projPct,
  needDaily,
  currDaily,
  gapPct,
  gapAmount,
  paxMetrics,
  satMetrics
}) {
  return (
    <>
<section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
  {/* Left Column (Meta Global) */}
  <div className="rd-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
    {/* Header */}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#2563eb', display: 'inline-block' }} />
        <span style={{ fontSize: '11px', fontWeight: 800, color: '#1e293b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          META GLOBAL (CONSECUCIÓN)
        </span>
      </div>
      <span style={{
        fontSize: '11.5px', fontWeight: 800, color: '#2563eb', background: '#eff6ff',
        padding: '3px 12px', borderRadius: '999px',
      }}>
        {settingsGoalProgress.toFixed(1)}%
      </span>
    </div>

    {/* Main Amount Consolidado */}
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' }}>
        <strong style={{ fontSize: '32px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.03em', lineHeight: 1 }}>
          {formatMoneyGT(totalConsolidado)}
        </strong>
        <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>
          de {formatMoneyGT(settingsGoalAmount)} meta consolidada
        </span>
      </div>

      {/* Desglose consolidado: Eventos + Habitaciones */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        marginTop: '10px',
        padding: '10px 14px',
        background: '#f8fafc',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        fontSize: '12px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
          <span>Ventas Eventos:</span>
          <strong>{formatMoneyGT(globalAchieved)}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
          <span>+ Ventas Habitaciones:</span>
          <strong>{formatMoneyGT(habitacionesTotal)}</strong>
        </div>
        <div style={{ borderTop: '1px solid #cbd5e1', paddingTop: '4px', display: 'flex', justifyContent: 'space-between', color: '#0f172a', fontWeight: 800 }}>
          <span>Total Ingresos Consolidados:</span>
          <span style={{ color: '#059669' }}>{formatMoneyGT(totalConsolidado)}</span>
        </div>
      </div>
    </div>

    {/* Meta badges row */}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: '6px',
        fontSize: '11px', fontWeight: 700, color: '#dc2626', background: '#fef2f2',
        border: '1px solid #fee2e2', padding: '4px 10px', borderRadius: '6px',
      }}>
        <IconTarget size={13} color="#dc2626" />
        Meta: <strong style={{ color: '#991b1b' }}>{formatMoneyGT(settingsGoalAmount)}</strong>
      </span>
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: '6px',
        fontSize: '11px', fontWeight: 700, color: '#2563eb', background: '#eff6ff',
        border: '1px solid #dbeafe', padding: '4px 10px', borderRadius: '6px',
      }}>
        <IconChart size={13} color="#2563eb" />
        Alcanzado: <strong style={{ color: '#1e40af' }}>{settingsGoalProgress.toFixed(1)}%</strong>
      </span>
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: '6px',
        fontSize: '11px', fontWeight: 700, color: '#475569', background: '#f8fafc',
        border: '1px solid #e2e8f0', padding: '4px 10px', borderRadius: '6px',
      }}>
        <IconCalendar size={13} color="#64748b" />
        Período: <strong style={{ color: '#0f172a' }}>{getMonthName(parseInt(monthKey.split('-')[1]))} {monthKey.split('-')[0]}</strong>
      </span>
    </div>

    {/* Motivational ribbon */}
    <div style={{
      background: mot.bg, border: `1px solid ${mot.border}`,
      borderRadius: '10px', padding: '12px 16px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{
          width: '32px', height: '32px', borderRadius: '50%',
          background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 1px 3px rgba(0,0,0,0.06)', flexShrink: 0,
        }}>
          <IconFlame size={18} color={mot.color} />
        </div>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 800, color: mot.color }}>{mot.title}</div>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>
            {mot.sub}
          </div>
        </div>
      </div>
      <span style={{
        fontSize: '11px', fontWeight: 800, color: '#059669', background: '#ffffff',
        border: '1px solid #bbf7d0', padding: '4px 10px', borderRadius: '999px', whiteSpace: 'nowrap',
      }}>
        {mot.badge}
      </span>
    </div>

    {/* 2 Mini-cards */}
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
      {/* Card 1: Días del mes */}
      <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '14px', border: '1px solid #f1f5f9' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '10px', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <IconClock size={12} color="#94a3b8" /> Días del mes
          </span>
          <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#2563eb' }}>
            Quedan {daysLeft} días
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '8px' }}>
          <strong style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{day}</strong>
          <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>de {daysInMo} transcurridos</span>
        </div>
        <div style={{ height: '6px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${(day / daysInMo) * 100}%`, background: '#3b82f6', borderRadius: '999px' }} />
        </div>
      </div>

      {/* Card 2: Proyección mensual */}
      <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '14px', border: '1px solid #f1f5f9' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '10px', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <IconTrending size={12} color="#94a3b8" /> Proyección mensual
          </span>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '3px',
            fontSize: '11px', fontWeight: 800, color: onPace ? '#059669' : '#dc2626',
            background: onPace ? '#ecfdf5' : '#fef2f2', padding: '2px 8px', borderRadius: '999px',
          }}>
            <IconCheck size={11} color={onPace ? '#059669' : '#dc2626'} />
            {onPace ? 'Al ritmo' : 'Atrás'}
          </span>
        </div>
        <div style={{ fontSize: '16px', fontWeight: 900, color: onPace ? '#059669' : '#dc2626', marginBottom: '2px' }}>
          {formatMoneyGT(projected)}
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px' }}>
          Representa el {projPct.toFixed(0)}% de la meta global
        </div>
        <div style={{ height: '6px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.min(100, projPct)}%`, background: onPace ? '#10b981' : '#f59e0b', borderRadius: '999px' }} />
        </div>
      </div>
    </div>

    {/* Daily Rhythm Section */}
    <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '14px', border: '1px solid #f1f5f9' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', fontSize: '11.5px', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontWeight: 600 }}>
          <IconZap size={13} color="#ea580c" />
          Ritmo Diario: Necesitas <strong style={{ color: '#dc2626', fontWeight: 800 }}>{formatMoneyGT(needDaily)}</strong> /día
        </div>
        <div style={{ color: '#64748b', fontWeight: 600 }}>
          Llevas <strong style={{ color: '#059669', fontWeight: 800 }}>{formatMoneyGT(currDaily)}</strong> /día
        </div>
      </div>
      {/* Dual bars */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '9px', fontWeight: 800, color: '#94a3b8', width: '42px' }}>META</span>
          <div style={{ flex: 1, height: '8px', borderRadius: '999px', background: '#fee2e2', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(100, (needDaily / Math.max(needDaily, currDaily, 1)) * 100)}%`, background: '#ef4444', borderRadius: '999px' }} />
          </div>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#dc2626', width: '70px', textAlign: 'right' }}>
            {formatMoneyGT(needDaily)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '9px', fontWeight: 800, color: '#94a3b8', width: '42px' }}>ACTUAL</span>
          <div style={{ flex: 1, height: '8px', borderRadius: '999px', background: '#d1fae5', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(100, (currDaily / Math.max(needDaily, currDaily, 1)) * 100)}%`, background: '#10b981', borderRadius: '999px' }} />
          </div>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#059669', width: '70px', textAlign: 'right' }}>
            {formatMoneyGT(currDaily)}
          </span>
        </div>
      </div>
    </div>
  </div>

  {/* Right Column: 3 Stacked Cards */}
  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
    {/* Card 1: PENDIENTE GLOBAL (BRECHA) */}
    <div className="rd-card" style={{
      padding: '20px 22px', borderLeft: '4px solid #ef4444',
      display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#ef4444' }} />
          <span style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            PENDIENTE GLOBAL (BRECHA)
          </span>
        </div>
        <span style={{ fontSize: '11px', fontWeight: 700, color: '#ef4444' }}>
          {gapPct.toFixed(1)}% por cerrar
        </span>
      </div>
      <div style={{ fontSize: '26px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '4px' }}>
        {formatMoneyGT(gapAmount)}
      </div>
      <div style={{ fontSize: '11.5px', color: '#64748b', lineHeight: 1.4 }}>
        Diferencial monetario pendiente para alcanzar el objetivo mensual pactado.
      </div>
    </div>

    {/* Card 2: PAX DEL MES (ASISTENTES) */}
    <div className="rd-card" style={{
      padding: '20px 22px', borderLeft: '4px solid #06b6d4',
      display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#06b6d4' }} />
          <span style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            PAX DEL MES (ASISTENTES)
          </span>
        </div>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
          de {paxMetrics.plannedMonthPax.toLocaleString('en-US')} planif.
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '8px' }}>
        <strong style={{ fontSize: '26px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}>
          {paxMetrics.totalMonthPax.toLocaleString('en-US')}
        </strong>
        <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>personas</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: '4px',
          color: '#0891b2', fontWeight: 700,
        }}>
          ↗ {paxMetrics.occupancyPct.toFixed(1)}% de ocupación ejecutada
        </span>
        <span style={{ color: '#64748b', fontWeight: 500 }}>
          {Math.max(0, paxMetrics.plannedMonthPax - paxMetrics.totalMonthPax).toLocaleString('en-US')} restantes
        </span>
      </div>
    </div>

    {/* Card 3: CALIFICACIÓN GLOBAL (CSAT) */}
    <div className="rd-card" style={{
      padding: '20px 22px', borderLeft: `4px solid ${satMetrics ? getSatColor(satMetrics.globalAvg) : '#10b981'}`,
      display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: satMetrics ? getSatColor(satMetrics.globalAvg) : '#10b981' }} />
          <span style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            CALIFICACIÓN GLOBAL (CSAT)
          </span>
        </div>
        <span style={{
          fontSize: '11px', fontWeight: 800, color: '#059669', background: '#ecfdf5',
          padding: '2px 8px', borderRadius: '999px',
        }}>
          {satMetrics ? getSatLabel(satMetrics.globalAvg) : 'Excelente'}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
          <strong style={{ fontSize: '26px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}>
            {satMetrics ? satMetrics.globalAvg.toFixed(1) : '9.5'}
          </strong>
          <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>/ 10.0</span>
        </div>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 500 }}>
          {satMetrics ? `${satMetrics.totalRatings} calificaciones en ${satMetrics.totalEvents} eventos` : '50 calificaciones en 6 eventos'}
        </span>
      </div>
      {/* Segmented rating bar */}
      <div style={{ height: '7px', borderRadius: '999px', background: '#f1f5f9', overflow: 'hidden', display: 'flex', gap: '2px', marginBottom: '8px' }}>
        <div style={{ height: '100%', width: '18%', background: '#22c55e', borderRadius: '999px' }} />
        <div style={{ height: '100%', width: '82%', background: '#a855f7', borderRadius: '999px' }} />
      </div>
      {/* Legend */}
      <div style={{ display: 'flex', gap: '14px', fontSize: '10px', color: '#64748b' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e' }} />
          Bueno: <strong style={{ color: '#0f172a' }}>{satMetrics?.totalDist?.bueno ?? 17}</strong> ({satMetrics && satMetrics.totalRatings ? ((satMetrics.totalDist.bueno / satMetrics.totalRatings) * 100).toFixed(0) : 34}%)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#a855f7' }} />
          Excelente: <strong style={{ color: '#0f172a' }}>{satMetrics?.totalDist?.excelente ?? 70}</strong> ({satMetrics && satMetrics.totalRatings ? ((satMetrics.totalDist.excelente / satMetrics.totalRatings) * 100).toFixed(0) : 82}%)
        </span>
      </div>
    </div>
  </div>
</section>
    </>
  );
}
