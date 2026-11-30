import { IconCalendar, IconClipboardList, IconDownload, IconFileText, IconGrid, IconLayers, IconSearch } from '../../components/Icons.jsx';
import { dayShortNames } from './kanbanUtils';

export default function KanbanMobileView({ filterAlertas, filteredColumns, formattedPickerDate, getMonday, handleNextWeek, handlePrevWeek, isMobileView, mobileDayIndex, mobileSearch, mobileWeekLabel, searchParams, selectedDate, setMobileDayIndex, setMobileSearch, setSearchParams, setSelectedDate, setShowExportMenu, setShowMobileSearch, setViewMode, showMobileSearch, taskCounts, viewMode, weekMeta }) {
  return (
    <>
      {isMobileView && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', boxSizing: 'border-box', marginBottom: '8px' }}>
          {/* 1. Header Bar: Logo JDL + Título + Búsqueda + Alertas + Exportar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '4px 2px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                boxShadow: '0 2px 8px rgba(79, 70, 229, 0.3)',
                flexShrink: 0,
              }}>
                <IconLayers size={20} color="#ffffff" strokeWidth={2.3} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '9.5px', fontWeight: 650, color: '#4f46e5', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  JARDINES DEL LAGO
                </span>
                <span style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
                  Ocupación Semanal
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setShowMobileSearch(s => !s)}
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: showMobileSearch ? '#f1f5f9' : '#ffffff',
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
                aria-label="Buscar eventos"
              >
                <IconSearch size={15} color="#475569" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => {
                  const newParams = new URLSearchParams(searchParams);
                  if (filterAlertas) {
                    newParams.delete('alertas');
                  } else {
                    newParams.set('alertas', '1');
                  }
                  setSearchParams(newParams);
                }}
                style={{
                  height: '34px',
                  padding: '0 8px',
                  borderRadius: '8px',
                  border: filterAlertas ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                  background: filterAlertas ? '#fef3c7' : '#ffffff',
                  color: filterAlertas ? '#b45309' : '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="Filtrar por alertas"
              >
                <span>⚠️</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExportMenu(true)}
                style={{
                  height: '34px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#1e293b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                }}
              >
                <IconDownload size={13} color="#475569" strokeWidth={2.3} />
                Exportar
              </button>
            </div>
          </div>

          {/* 2. Barra de búsqueda rápida en móvil */}
          {showMobileSearch && (
            <div
              className="kanban-search-box"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: '#ffffff',
                padding: '6px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                transition: 'all 0.2s ease',
              }}
            >
              <IconSearch size={14} color="#64748b" strokeWidth={2.2} />
              <input
                type="text"
                className="search-input-naked"
                placeholder="Buscar por institución, salón o asesor..."
                value={mobileSearch}
                onChange={e => setMobileSearch(e.target.value)}
                autoFocus
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: '13px', background: 'transparent', color: '#0f172a' }}
              />
              {mobileSearch && (
                <button
                  type="button"
                  onClick={() => setMobileSearch('')}
                  style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px', fontSize: '12px' }}
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {/* 3. Conmutador de Vistas: Cápsula [ Ocupación | Lista/Tabla | Tareas ] */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '3px',
            gap: '3px',
            width: '100%',
            boxSizing: 'border-box',
          }}>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              style={{
                flex: 1,
                padding: '6px 4px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'kanban' ? '#ffffff' : 'transparent',
                color: viewMode === 'kanban' ? '#4f46e5' : '#64748b',
                fontWeight: viewMode === 'kanban' ? 700 : 500,
                fontSize: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                cursor: 'pointer',
                boxShadow: viewMode === 'kanban' ? '0 1px 3px rgba(79,70,229,0.12), 0 1px 2px rgba(0,0,0,0.05)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <IconGrid size={13} strokeWidth={2.2} />
              Ocupación
            </button>

            <button
              type="button"
              onClick={() => setViewMode('tabla')}
              style={{
                flex: 1,
                padding: '6px 4px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'tabla' ? '#ffffff' : 'transparent',
                color: viewMode === 'tabla' ? '#4f46e5' : '#64748b',
                fontWeight: viewMode === 'tabla' ? 700 : 500,
                fontSize: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                cursor: 'pointer',
                boxShadow: viewMode === 'tabla' ? '0 1px 3px rgba(79,70,229,0.12), 0 1px 2px rgba(0,0,0,0.05)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <IconFileText size={13} strokeWidth={2.2} />
              Lista / Tabla
            </button>

            <button
              type="button"
              onClick={() => setViewMode('tareas')}
              style={{
                flex: 1,
                padding: '6px 4px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'tareas' ? '#ffffff' : 'transparent',
                color: viewMode === 'tareas' ? '#4f46e5' : '#64748b',
                fontWeight: viewMode === 'tareas' ? 700 : 500,
                fontSize: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                cursor: 'pointer',
                boxShadow: viewMode === 'tareas' ? '0 1px 3px rgba(79,70,229,0.12), 0 1px 2px rgba(0,0,0,0.05)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <IconClipboardList size={13} strokeWidth={2.2} />
              Tareas
            </button>
          </div>

          {/* 4. Barra de Navegación de Semana: Mes/Semana + Stepper de Fecha */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '2px 2px',
            flexWrap: 'wrap',
            gap: '8px',
          }}>
            <div>
              <div style={{
                fontSize: '9.5px',
                fontWeight: 700,
                color: '#64748b',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}>
                {weekMeta.mesLabel}
              </div>
              <div style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#0f172a',
                letterSpacing: '-0.01em',
                marginTop: '1px',
              }}>
                {mobileWeekLabel}
              </div>
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '2px',
              gap: '2px',
              position: 'relative',
            }}>
              <button
                type="button"
                onClick={handlePrevWeek}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '6px',
                  border: 'none',
                  background: 'transparent',
                  color: '#475569',
                  fontSize: '16px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
                aria-label="Semana anterior"
              >
                ‹
              </button>

              <div style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '0 6px',
                fontSize: '11px',
                fontWeight: 650,
                color: '#1e293b',
              }}>
                <span>{formattedPickerDate}</span>
                <IconCalendar size={13} color="#64748b" strokeWidth={2.3} />
                <input
                  type="date"
                  value={selectedDate ? getMonday(selectedDate.slice(0, 10)) : ''}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(getMonday(e.target.value));
                  }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: 0,
                    width: '100%',
                    height: '100%',
                    cursor: 'pointer',
                  }}
                />
              </div>

              <button
                type="button"
                onClick={handleNextWeek}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '6px',
                  border: 'none',
                  background: 'transparent',
                  color: '#475569',
                  fontSize: '16px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
                aria-label="Semana siguiente"
              >
                ›
              </button>
            </div>
          </div>

          {/* 5. Carrusel de 7 Días con Tarjetas de Alta Fidelidad */}
          <div style={{
            display: 'flex',
            alignItems: 'stretch',
            gap: '6px',
            overflowX: 'auto',
            padding: '2px 0 4px',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            WebkitOverflowScrolling: 'touch',
            width: '100%',
          }}>
            {filteredColumns.map((col, i) => {
              const isSelected = mobileDayIndex === i;
              const dayNum = col.isoDate.split('-')[2];
              const shortDay = dayShortNames[i];
              const count = viewMode === 'tareas' ? (taskCounts[col.isoDate] || 0) : col.items.length;

              return (
                <button
                  key={col.isoDate}
                  type="button"
                  onClick={() => setMobileDayIndex(i)}
                  style={{
                    flex: '1 0 42px',
                    minWidth: '42px',
                    height: '62px',
                    padding: '5px 2px',
                    borderRadius: '11px',
                    border: isSelected ? '1.5px solid #4338ca' : '1px solid #e2e8f0',
                    background: isSelected
                      ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)'
                      : '#ffffff',
                    color: isSelected ? '#ffffff' : '#0f172a',
                    boxShadow: isSelected
                      ? '0 3px 10px rgba(79, 70, 229, 0.3)'
                      : '0 1px 2px rgba(0,0,0,0.02)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    letterSpacing: '0.03em',
                    color: isSelected ? 'rgba(255,255,255,0.9)' : '#64748b',
                  }}>
                    {shortDay}
                  </span>

                  <span style={{
                    fontSize: '13.5px',
                    fontWeight: 700,
                    lineHeight: 1,
                    color: isSelected ? '#ffffff' : '#0f172a',
                  }}>
                    {dayNum}
                  </span>

                  <span style={{
                    background: isSelected ? '#ffffff' : '#f1f5f9',
                    color: isSelected ? '#4338ca' : '#475569',
                    fontSize: '9px',
                    fontWeight: 700,
                    padding: '1px 5px',
                    borderRadius: '999px',
                    lineHeight: 1.2,
                    minWidth: '15px',
                    textAlign: 'center',
                  }}>
                    {isSelected ? `${count} ${viewMode === 'tareas' ? 'tar' : 'ev'}` : count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
