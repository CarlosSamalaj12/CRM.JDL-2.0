import { createPortal } from 'react-dom';
import { ALL_STATUS_KEYS } from './searchUtils';

export default function SearchColumnFilterPopover({ columnFilterPopRef, getStatusColor, openColumnFilter, popoverCoords, salones, sellerUsers, setColFilterClient, setColFilterDoc, setColFilterEvent, setColFilterMaxTotal, setColFilterMinTotal, setCurrentPage, setDateFrom, setDateTo, setOpenColumnFilter, setPopoverCoords, setSalonFilter, setStatusFilter, setTempClientQuery, setTempDateFrom, setTempDateTo, setTempDocQuery, setTempEventQuery, setTempMaxTotal, setTempMinTotal, setTempSalonFilter, setTempStatusFilter, setTempUserFilter, setUserFilter, statusCounts, tempClientQuery, tempDateFrom, tempDateTo, tempDocQuery, tempEventQuery, tempMaxTotal, tempMinTotal, tempSalonFilter, tempStatusFilter, tempUserFilter }) {
  return (
    <>
          {openColumnFilter && popoverCoords && typeof document !== 'undefined' && createPortal(
            <div
              className="datagrid-popover-portal"
              ref={columnFilterPopRef}
              style={{
                position: 'fixed',
                top: `${popoverCoords.top}px`,
                left: `${popoverCoords.left}px`,
                zIndex: 999999
              }}
            >
              {/* 1. Popover No. Doc */}
              {openColumnFilter === 'doc' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Filtrar No. Doc</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <input
                    type="text"
                    className="datagrid-popover-search"
                    placeholder="Buscar código o ID..."
                    value={tempDocQuery}
                    onChange={(e) => setTempDocQuery(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                    autoFocus
                  />
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setTempDocQuery('');
                        setColFilterDoc('');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setColFilterDoc(tempDocQuery);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 2. Popover Evento */}
              {openColumnFilter === 'event' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Filtrar Evento</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <input
                    type="text"
                    className="datagrid-popover-search"
                    placeholder="Nombre del evento..."
                    value={tempEventQuery}
                    onChange={(e) => setTempEventQuery(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                    autoFocus
                  />
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setTempEventQuery('');
                        setColFilterEvent('');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setColFilterEvent(tempEventQuery);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 3. Popover Cliente */}
              {openColumnFilter === 'client' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Filtrar Cliente</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <input
                    type="text"
                    className="datagrid-popover-search"
                    placeholder="Nombre del cliente o empresa..."
                    value={tempClientQuery}
                    onChange={(e) => setTempClientQuery(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                    autoFocus
                  />
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setTempClientQuery('');
                        setColFilterClient('');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setColFilterClient(tempClientQuery);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 4. Popover Vendedor */}
              {openColumnFilter === 'user' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Filtrar Vendedor</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <div className="datagrid-popover-list">
                    <label className="datagrid-popover-item">
                      <input
                        type="radio"
                        name="popover-user"
                        checked={tempUserFilter === 'all'}
                        onChange={() => setTempUserFilter('all')}
                      />
                      <span>Todos los Vendedores</span>
                    </label>
                    {sellerUsers.map(u => (
                      <label key={u.id} className="datagrid-popover-item">
                        <input
                          type="radio"
                          name="popover-user"
                          checked={String(tempUserFilter) === String(u.id)}
                          onChange={() => setTempUserFilter(String(u.id))}
                        />
                        <span>{u.fullName || u.name}</span>
                      </label>
                    ))}
                  </div>
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setUserFilter('all');
                        setTempUserFilter('all');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setUserFilter(tempUserFilter);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 5. Popover Salón */}
              {openColumnFilter === 'salon' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Filtrar Salón</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <div className="datagrid-popover-list">
                    <label className="datagrid-popover-item">
                      <input
                        type="radio"
                        name="popover-salon"
                        checked={tempSalonFilter === 'all'}
                        onChange={() => setTempSalonFilter('all')}
                      />
                      <span>Todos los Salones</span>
                    </label>
                    {(salones || []).map(s => (
                      <label key={s} className="datagrid-popover-item">
                        <input
                          type="radio"
                          name="popover-salon"
                          checked={tempSalonFilter === s}
                          onChange={() => setTempSalonFilter(s)}
                        />
                        <span>{s}</span>
                      </label>
                    ))}
                  </div>
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setSalonFilter('all');
                        setTempSalonFilter('all');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setSalonFilter(tempSalonFilter);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 6. Popover Fechas */}
              {openColumnFilter === 'date' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Rango de Fechas</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                    <div className="datagrid-date-field-wrap">
                      <span className="datagrid-date-label">Desde:</span>
                      <input
                        type="date"
                        className="datagrid-popover-date-input"
                        value={tempDateFrom}
                        onChange={(e) => setTempDateFrom(e.target.value)}
                        style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                      />
                    </div>
                    <div className="datagrid-date-field-wrap">
                      <span className="datagrid-date-label">Hasta:</span>
                      <input
                        type="date"
                        className="datagrid-popover-date-input"
                        value={tempDateTo}
                        onChange={(e) => setTempDateTo(e.target.value)}
                        style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                      />
                    </div>
                  </div>
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setDateFrom('');
                        setDateTo('');
                        setTempDateFrom('');
                        setTempDateTo('');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setDateFrom(tempDateFrom);
                        setDateTo(tempDateTo);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 7. Popover Total */}
              {openColumnFilter === 'total' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Rango de Monto (Q)</span>
                    <button type="button" onClick={() => { setOpenColumnFilter(null); setPopoverCoords(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>✕</button>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                    <input
                      type="number"
                      className="datagrid-popover-search"
                      placeholder="Mínimo (Q)"
                      value={tempMinTotal}
                      onChange={(e) => setTempMinTotal(e.target.value)}
                      style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                    />
                    <input
                      type="number"
                      className="datagrid-popover-search"
                      placeholder="Máximo (Q)"
                      value={tempMaxTotal}
                      onChange={(e) => setTempMaxTotal(e.target.value)}
                      style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                    />
                  </div>
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setColFilterMinTotal('');
                        setColFilterMaxTotal('');
                        setTempMinTotal('');
                        setTempMaxTotal('');
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setColFilterMinTotal(tempMinTotal);
                        setColFilterMaxTotal(tempMaxTotal);
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </>
              )}

              {/* 8. Popover Estados */}
              {openColumnFilter === 'status' && (
                <>
                  <div className="datagrid-popover-header">
                    <span className="datagrid-popover-title">Filtrar Estados</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (tempStatusFilter.size === ALL_STATUS_KEYS.length) {
                          setTempStatusFilter(new Set());
                        } else {
                          setTempStatusFilter(new Set(ALL_STATUS_KEYS));
                        }
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 700, color: '#2563eb' }}
                    >
                      {tempStatusFilter.size === ALL_STATUS_KEYS.length ? 'Deseleccionar' : 'Todos'}
                    </button>
                  </div>
                  <div className="datagrid-popover-list" style={{ maxHeight: 240 }}>
                    {ALL_STATUS_KEYS.map(st => {
                      const isChecked = tempStatusFilter.has(st);
                      const count = statusCounts[st] || 0;
                      const dotColor = getStatusColor(st);
                      return (
                        <label key={st} className="datagrid-popover-item">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              const next = new Set(tempStatusFilter);
                              if (next.has(st)) next.delete(st);
                              else next.add(st);
                              setTempStatusFilter(next);
                            }}
                          />
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{st}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8' }}>{count}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="datagrid-popover-footer">
                    <button
                      type="button"
                      className="datagrid-popover-btn-clear"
                      onClick={() => {
                        setStatusFilter(new Set());
                        setTempStatusFilter(new Set());
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Limpiar
                    </button>
                    <button
                      type="button"
                      className="datagrid-popover-btn-apply"
                      onClick={() => {
                        setStatusFilter(new Set(tempStatusFilter));
                        setOpenColumnFilter(null);
                        setPopoverCoords(null);
                        setCurrentPage(1);
                      }}
                    >
                      Aplicar ({tempStatusFilter.size})
                    </button>
                  </div>
                </>
              )}
            </div>,
            document.body
          )}
    </>
  );
}
