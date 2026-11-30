import React from 'react';
import { Target, Save } from 'lucide-react';

/**
 * Pestaña de metas globales y por vendedor para el módulo de habitaciones.
 */
export default function SettingsHabitacionesMetasTab({
  handleSaveMetas,
  selectedMonth,
  setSelectedMonth,
  globalMonto,
  setGlobalMonto,
  vendedoresMetas,
  setVendedoresMetas,
  savingMetas,
  currentTab
}) {
  return (
    <form onSubmit={handleSaveMetas} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Selector de Mes */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: '#f8fafc',
        padding: '14px 18px',
        borderRadius: 12,
        border: '1px solid #e2e8f0'
      }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Mes de Facturación</div>
          <div style={{ fontSize: 11, color: '#64748b' }}>Selecciona el período para consultar y fijar metas</div>
        </div>
        <input
          type="month"
          className="hab-input"
          value={selectedMonth}
          onChange={e => setSelectedMonth(e.target.value)}
          style={{ fontWeight: 700 }}
        />
      </div>

      {/* Meta Global de Habitaciones */}
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        padding: '18px 20px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <Target size={18} color="#059669" />
          <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
            Meta Global Mensual de Hospedaje (Habitaciones)
          </span>
        </div>
        <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 12px 0' }}>
          Este objetivo suma al total global consolidado del recinto junto con la meta tradicional de eventos.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: '#64748b' }}>Q</span>
          <input
            type="number"
            step="0.01"
            min="0"
            className="hab-input"
            value={globalMonto ?? ''}
            onFocus={e => e.target.select()}
            onChange={e => setGlobalMonto(e.target.value)}
            onBlur={e => setGlobalMonto(e.target.value === '' ? 0 : (parseFloat(e.target.value) || 0))}
            style={{
              width: 220,
              fontSize: 16,
              fontWeight: 800,
              color: '#059669'
            }}
          />
        </div>
      </div>

      {/* Metas por Vendedor */}
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        padding: '18px 20px'
      }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
          Metas Individuales de Habitaciones por Vendedor
        </div>
        <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 14px 0' }}>
          Asigna las metas de ventas de hospedaje a cada vendedor del equipo.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {vendedoresMetas.map((vm, idx) => (
            <div
              key={vm.id_usuario}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: '#f8fafc',
                borderRadius: 8,
                border: '1px solid #f1f5f9'
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                {vm.nombre}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>Q</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="hab-input"
                  value={vm.monto ?? ''}
                  onFocus={e => e.target.select()}
                  onChange={e => {
                    const val = e.target.value;
                    setVendedoresMetas(prev => {
                      const next = [...prev];
                      next[idx] = { ...next[idx], monto: val };
                      return next;
                    });
                  }}
                  onBlur={e => {
                    const val = e.target.value === '' ? 0 : (parseFloat(e.target.value) || 0);
                    setVendedoresMetas(prev => {
                      const next = [...prev];
                      next[idx] = { ...next[idx], monto: val };
                      return next;
                    });
                  }}
                  style={{
                    width: 140,
                    fontWeight: 700,
                    textAlign: 'right'
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Botón Guardar */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="submit"
          disabled={savingMetas}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 24px',
            borderRadius: 10,
            background: currentTab.color,
            color: '#ffffff',
            border: 'none',
            fontSize: 13,
            fontWeight: 800,
            cursor: savingMetas ? 'not-allowed' : 'pointer',
            boxShadow: `0 2px 8px ${currentTab.color}35`
          }}
        >
          <Save size={16} />
          <span>{savingMetas ? 'Guardando Metas...' : 'Guardar Metas del Mes'}</span>
        </button>
      </div>
    </form>
  );
}
