import React from 'react';
import { DollarSign, TrendingUp, Bed, Calendar, Star, PieChart } from 'lucide-react';

/**
 * Grilla superior de 5 tarjetas KPI Bento para el módulo de habitaciones.
 */
export default function HabitacionesKpiGrid({
  displayMetricas,
  metricasAvanzadas,
  suitesCount,
  huespedesFrecuentesCount
}) {
  return (
    <div className="hab-kpi-grid-5">
      {/* KPI 1: Ingresos de Habitaciones */}
      <div className="hab-kpi-card-bento">
        <div className="hab-kpi-card-top">
          <div className="hab-kpi-icon emerald" style={{ width: 38, height: 38, borderRadius: 10 }}>
            <DollarSign size={20} strokeWidth={2.5} />
          </div>
          <span className="hab-kpi-pill-badge green">
            <TrendingUp size={11} strokeWidth={2.6} />
            +14.2%
          </span>
        </div>
        <div>
          <div className="hab-kpi-label-bento">Ingresos de Habitaciones</div>
          <div className="hab-kpi-val-bento">
            Q {Number(displayMetricas.totalMonto || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="hab-kpi-sub-bento">
            <span>Total facturado en el período</span>
            <span style={{ fontWeight: 800, color: '#059669' }}>Meta: {metricasAvanzadas.porcentajeMeta}%</span>
          </div>
          <div className="hab-kpi-progress-track">
            <div
              className="hab-kpi-progress-bar"
              style={{ width: `${metricasAvanzadas.porcentajeMeta}%`, background: 'linear-gradient(90deg, #059669, #10b981)' }}
            />
          </div>
        </div>
      </div>

      {/* KPI 2: Habitaciones Vendidas */}
      <div className="hab-kpi-card-bento">
        <div className="hab-kpi-card-top">
          <div className="hab-kpi-icon blue" style={{ width: 38, height: 38, borderRadius: 10 }}>
            <Bed size={20} strokeWidth={2.5} />
          </div>
          <span className="hab-kpi-pill-badge blue">
            100% Confirmado
          </span>
        </div>
        <div>
          <div className="hab-kpi-label-bento">Habitaciones Vendidas</div>
          <div className="hab-kpi-val-bento">{displayMetricas.totalHabitaciones}</div>
          <div className="hab-kpi-sub-bento">
            <span>{displayMetricas.totalReservas} reserva(s) registradas</span>
            <span style={{ fontWeight: 800, color: '#2563eb' }}>{suitesCount} Suites</span>
          </div>
          <div className="hab-kpi-progress-track">
            <div
              className="hab-kpi-progress-bar"
              style={{ width: `${Math.min(100, (displayMetricas.totalHabitaciones / 24) * 100)}%`, background: 'linear-gradient(90deg, #2563eb, #38bdf8)' }}
            />
          </div>
        </div>
      </div>

      {/* KPI 3: Total Noches Vendidas */}
      <div className="hab-kpi-card-bento">
        <div className="hab-kpi-card-top">
          <div className="hab-kpi-icon purple" style={{ width: 38, height: 38, borderRadius: 10 }}>
            <Calendar size={20} strokeWidth={2.5} />
          </div>
          <span className="hab-kpi-pill-badge purple">
            {displayMetricas.totalNoches > 3 ? 'Estancia Media' : 'Estancia Corta'}
          </span>
        </div>
        <div>
          <div className="hab-kpi-label-bento">Total Noches Vendidas</div>
          <div className="hab-kpi-val-bento">{displayMetricas.totalNoches}</div>
          <div className="hab-kpi-sub-bento">
            <span>Ticket prom: Q {displayMetricas.totalNoches > 0 ? (displayMetricas.totalMonto / displayMetricas.totalNoches).toFixed(2) : '0.00'} / noche</span>
          </div>
          <div className="hab-kpi-progress-track">
            <div
              className="hab-kpi-progress-bar"
              style={{ width: `${Math.min(100, displayMetricas.totalNoches * 4)}%`, background: 'linear-gradient(90deg, #7c3aed, #a855f7)' }}
            />
          </div>
        </div>
      </div>

      {/* KPI 4: Huéspedes Recurrentes */}
      <div className="hab-kpi-card-bento">
        <div className="hab-kpi-card-top">
          <div className="hab-kpi-icon amber" style={{ width: 38, height: 38, borderRadius: 10 }}>
            <Star size={20} strokeWidth={2.5} />
          </div>
          <span className="hab-kpi-pill-badge amber">
            Directorio VIP
          </span>
        </div>
        <div>
          <div className="hab-kpi-label-bento">Huéspedes Recurrentes</div>
          <div className="hab-kpi-val-bento">{huespedesFrecuentesCount}</div>
          <div className="hab-kpi-sub-bento">
            <span>Detectados por directorio inteligente</span>
          </div>
          <div className="hab-kpi-progress-track">
            <div
              className="hab-kpi-progress-bar"
              style={{ width: `${Math.min(100, huespedesFrecuentesCount * 25)}%`, background: 'linear-gradient(90deg, #d97706, #f59e0b)' }}
            />
          </div>
        </div>
      </div>

      {/* KPI 5: Tasa de Ocupación */}
      <div className="hab-kpi-card-bento">
        <div className="hab-kpi-card-top">
          <div className="hab-kpi-icon" style={{ width: 38, height: 38, borderRadius: 10, background: '#ecfeff', color: '#0891b2' }}>
            <PieChart size={20} strokeWidth={2.5} />
          </div>
          <span className="hab-kpi-pill-badge cyan">
            Capacidad: 24 Hab
          </span>
        </div>
        <div>
          <div className="hab-kpi-label-bento">Tasa de Ocupación</div>
          <div className="hab-kpi-val-bento">{metricasAvanzadas.tasaOcupacion}%</div>
          <div className="hab-kpi-sub-bento">
            <span>ADR: Q {metricasAvanzadas.adr} / hab</span>
          </div>
          <div className="hab-kpi-progress-track">
            <div
              className="hab-kpi-progress-bar"
              style={{ width: `${metricasAvanzadas.tasaOcupacion}%`, background: 'linear-gradient(90deg, #0891b2, #06b6d4)' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
