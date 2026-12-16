import { ArrowDown, ArrowUp, ArrowUpDown, Calendar, Check, DollarSign, Edit2, Eye, FileText, Filter, MapPin, MoreVertical, Search, User } from 'lucide-react';
import { STATUS_DESCRIPTIONS, formatCurrency, getInitials, isUsdCurrency } from './searchUtils';

export default function SearchDataGridBody({ actionMenuRef, activeActionMenu, clearAllFilters, colFilterClient, colFilterDoc, colFilterEvent, colFilterMaxTotal, colFilterMinTotal, dateFrom, dateTo, getStatusColor, handleOpenColFilter, handleToggleSort, hasActiveFilters, isMobileView, mobileViewMode, navigate, paginatedEvents, salonFilter, setActiveActionMenu, sortDirection, sortField, statusFilter, userFilter, users }) {
  return (
    <>
          {isMobileView && mobileViewMode === 'cards' ? (
            <div className="datagrid-mobile-cards-container">
              {paginatedEvents.length === 0 ? (
                <div className="datagrid-mobile-empty">
                  <Search size={32} color="#94a3b8" />
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                    No se encontraron eventos
                  </div>
                  <div style={{ fontSize: 13, color: '#64748b' }}>
                    Intenta ajustar o limpiar tus filtros de búsqueda.
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="datagrid-btn-clear-all"
                      onClick={clearAllFilters}
                      style={{ marginTop: 6 }}
                    >
                      Restablecer todos los filtros
                    </button>
                  )}
                </div>
              ) : (
                paginatedEvents.map(ev => {
                  const assignedUser = users?.find(u => String(u.id) === String(ev.userId));
                  const docCode = ev.quote?.code || ev.id?.substring(0, 12) || '-';
                  const isMultiSalon = ev._subEvents?.length > 1;
                  const statusColor = getStatusColor(ev.status);
                  const totalNum = typeof ev.quote?.total === 'number'
                    ? ev.quote.total
                    : Number(String(ev.quote?.total || '0').replace(/[^0-9.-]+/g, '')) || 0;
                  const isUsd = isUsdCurrency(ev.quote?.currency);

                  return (
                    <div key={ev.id} className="search-mobile-card">
                      {/* Cabecera de la tarjeta: No. Doc + Estado + Total */}
                      <div className="search-mcard-topbar">
                        <div className="search-mcard-tags">
                          <span
                            className="datagrid-doc-pill"
                            onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search' } })}
                            title="Ver detalles de la reserva"
                          >
                            {docCode}
                          </span>
                          <span
                            className="datagrid-status-pill"
                            style={{
                              background: `${statusColor}18`,
                              color: statusColor,
                              borderColor: `${statusColor}40`
                            }}
                            title={STATUS_DESCRIPTIONS[ev.status] || ev.status}
                          >
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
                            <span>{ev.status}</span>
                          </span>
                        </div>
                        <div className={`search-mcard-total${isUsd ? ' is-usd' : ''}`}>
                          <span>{formatCurrency(totalNum, ev.quote?.currency)}</span>
                          {isUsd && <span className="datagrid-usd-badge">USD</span>}
                        </div>
                      </div>

                      {/* Nombre del Evento */}
                      <h4
                        className="search-mcard-title"
                        onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search' } })}
                      >
                        {ev.name || 'Sin Título'}
                      </h4>

                      {/* Metadatos */}
                      <div className="search-mcard-meta-list">
                        <div className="search-mcard-meta-item">
                          <User size={13} className="search-mcard-icon" />
                          <span className="search-mcard-meta-val">{ev.clientName || 'Particular'}</span>
                        </div>

                        <div className="search-mcard-meta-item">
                          <Calendar size={13} className="search-mcard-icon" />
                          <span className="search-mcard-meta-val">
                            {ev._dateStart || '—'}{ev._dateStart !== ev._dateEnd && ev._dateEnd ? ` al ${ev._dateEnd}` : ''}
                            {ev._jornadas > 1 && (
                              <span className="datagrid-jornadas-badge" style={{ marginLeft: 6 }}>
                                {ev._jornadas} Jornadas
                              </span>
                            )}
                            <span className="search-mcard-time"> • {ev.startTime || '00:00'} - {ev.endTime || '00:00'}</span>
                          </span>
                        </div>

                        <div className="search-mcard-meta-item">
                          <MapPin size={13} className="search-mcard-icon" />
                          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className="datagrid-salon-pill">{ev.salon || 'Según Disponibilidad'}</span>
                            {ev._additionalSalonsCount > 0 && (
                              <span
                                className="datagrid-salon-more-pill"
                                title={`Otros espacios: ${ev._additionalSalonsList.join(', ')}`}
                              >
                                +{ev._additionalSalonsCount} más
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="search-mcard-meta-item">
                          <div className="datagrid-user-cell" style={{ margin: 0 }}>
                            <div className="datagrid-user-avatar" style={{ width: 22, height: 22, fontSize: 10 }}>
                              {getInitials(assignedUser?.fullName || assignedUser?.name || 'Sin asignar')}
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
                              {assignedUser?.fullName || assignedUser?.name || 'Sin asignar'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Acciones al pie */}
                      <div className="search-mcard-actions">
                        <button
                          type="button"
                          className="search-mcard-btn-view"
                          onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search' } })}
                        >
                          <Eye size={14} />
                          <span>Ver Detalle</span>
                        </button>

                        <button
                          type="button"
                          className="search-mcard-btn-edit"
                          onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search', edit: true } })}
                          title="Editar reserva"
                        >
                          <Edit2 size={13} />
                          <span>Editar</span>
                        </button>

                        <div style={{ position: 'relative' }} ref={activeActionMenu === `m-${ev.id}` ? actionMenuRef : null}>
                          <button
                            type="button"
                            className="search-mcard-btn-more"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveActionMenu(activeActionMenu === `m-${ev.id}` ? null : `m-${ev.id}`);
                            }}
                            title="Más opciones"
                          >
                            <MoreVertical size={15} />
                          </button>

                          {activeActionMenu === `m-${ev.id}` && (
                            <div className="action-dropdown-popover" style={{ right: 0, bottom: '100%', marginBottom: 6, zIndex: 100 }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveActionMenu(null);
                                  navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`);
                                }}
                              >
                                <FileText size={14} />
                                <span>Ver Detalles</span>
                              </button>
                              {ev.quote?.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveActionMenu(null);
                                    navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}?tab=quote`);
                                  }}
                                >
                                  <DollarSign size={14} />
                                  <span>Ver Cotización</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveActionMenu(null);
                                  navigator.clipboard.writeText(docCode);
                                }}
                              >
                                <Check size={14} />
                                <span>Copiar No. Doc</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="datagrid-table-container">
              <table className="datagrid-table">
              <thead style={{ backgroundColor: '#1e3a8a' }}>
                <tr style={{ backgroundColor: '#1e3a8a' }}>
                  {/* 1. NO. DOC */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">No. Doc</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('doc')}
                          title="Ordenar por No. Doc"
                        >
                          {sortField === 'doc' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${colFilterDoc ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('doc', e)}
                          title="Filtrar por No. Doc"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 2. EVENTO */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Evento</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('event')}
                          title="Ordenar por Nombre de Evento"
                        >
                          {sortField === 'event' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${colFilterEvent ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('event', e)}
                          title="Filtrar por Nombre de Evento"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 3. CLIENTE / EMPRESA */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Cliente / Empresa</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('client')}
                          title="Ordenar por Cliente"
                        >
                          {sortField === 'client' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${colFilterClient ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('client', e)}
                          title="Filtrar por Cliente"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 4. VENDEDOR */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Vendedor</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('user')}
                          title="Ordenar por Vendedor"
                        >
                          {sortField === 'user' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${userFilter !== 'all' ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('user', e)}
                          title="Filtrar por Vendedor"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 5. SALÓN */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Salón</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('salon')}
                          title="Ordenar por Salón"
                        >
                          {sortField === 'salon' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${salonFilter !== 'all' ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('salon', e)}
                          title="Filtrar por Salón"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 6. FECHAS */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Fechas</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('date')}
                          title="Ordenar por Fecha"
                        >
                          {sortField === 'date' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${(dateFrom || dateTo) ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('date', e)}
                          title="Filtrar por Rango de Fechas"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 7. TOTAL COTIZACIÓN */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Total</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('total')}
                          title="Ordenar por Monto"
                        >
                          {sortField === 'total' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${(colFilterMinTotal !== '' || colFilterMaxTotal !== '') ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('total', e)}
                          title="Filtrar por Rango de Monto"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 8. ESTADO */}
                  <th className="datagrid-th" style={{ backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <div className="datagrid-th-inner">
                      <span className="datagrid-th-title">Estado</span>
                      <div className="datagrid-th-actions">
                        <button
                          type="button"
                          className="datagrid-th-btn"
                          onClick={() => handleToggleSort('status')}
                          title="Ordenar por Estado"
                        >
                          {sortField === 'status' ? (
                            sortDirection === 'asc' ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />
                          ) : (
                            <ArrowUpDown size={11} strokeWidth={2.2} />
                          )}
                        </button>
                        <button
                          type="button"
                          className={`datagrid-th-btn ${statusFilter.size > 0 ? 'is-active' : ''}`}
                          onClick={(e) => handleOpenColFilter('status', e)}
                          title="Filtrar por Estados"
                        >
                          <Filter size={11} strokeWidth={2.4} />
                        </button>
                      </div>
                    </div>
                  </th>

                  {/* 9. ACCIÓN */}
                  <th className="datagrid-th" style={{ textAlign: 'center', width: 110, backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                    <span className="datagrid-th-title">Acción</span>
                  </th>
                </tr>
              </thead>

              <tbody>
                {paginatedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                        <Search size={32} color="#94a3b8" />
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                          No se encontraron eventos
                        </div>
                        <div style={{ fontSize: 13, color: '#64748b' }}>
                          Intenta ajustar o limpiar tus filtros de búsqueda.
                        </div>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            className="datagrid-btn-clear-all"
                            onClick={clearAllFilters}
                            style={{ marginTop: 6 }}
                          >
                            Restablecer todos los filtros
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedEvents.map((ev, idx) => {
                    const assignedUser = users?.find(u => String(u.id) === String(ev.userId));
                    const docCode = ev.quote?.code || ev.id?.substring(0, 12) || '-';
                    const isMultiSalon = ev._subEvents?.length > 1;
                    const statusColor = getStatusColor(ev.status);
                    const totalNum = typeof ev.quote?.total === 'number'
                      ? ev.quote.total
                      : Number(String(ev.quote?.total || '0').replace(/[^0-9.-]+/g, '')) || 0;
                    const isUsd = isUsdCurrency(ev.quote?.currency);

                    return (
                      <tr key={ev.id} className="datagrid-row">
                        {/* No. Doc */}
                        <td className="datagrid-td">
                          <span
                            className="datagrid-doc-pill"
                            onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search' } })}
                            title="Ver detalles de la reserva"
                          >
                            {docCode}
                          </span>
                        </td>

                        {/* Nombre del Evento */}
                        <td className="datagrid-td">
                          <div className="datagrid-event-name">{ev.name || 'Sin Título'}</div>
                        </td>

                        {/* Cliente / Empresa */}
                        <td className="datagrid-td">
                          <div className="datagrid-client-text">
                            {ev.clientName || 'Particular'}
                          </div>
                        </td>

                        {/* Vendedor */}
                        <td className="datagrid-td">
                          <div className="datagrid-user-cell">
                            <div className="datagrid-user-avatar">
                              {getInitials(assignedUser?.fullName || assignedUser?.name || 'Sin asignar')}
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
                              {assignedUser?.fullName || assignedUser?.name || 'Sin asignar'}
                            </span>
                          </div>
                        </td>

                        {/* Salón */}
                        <td className="datagrid-td">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className="datagrid-salon-pill">
                              {ev.salon || 'Según Disponibilidad'}
                            </span>
                            {ev._additionalSalonsCount > 0 && (
                              <span
                                className="datagrid-salon-more-pill"
                                title={`Otros espacios asignados: ${ev._additionalSalonsList.join(', ')}`}
                              >
                                +{ev._additionalSalonsCount} más
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Fechas */}
                        <td className="datagrid-td">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, fontSize: 12, color: '#1e293b' }}>
                              {ev._dateStart || '—'}{ev._dateStart !== ev._dateEnd && ev._dateEnd ? ` al ${ev._dateEnd}` : ''}
                            </span>
                            {ev._jornadas > 1 && (
                              <span className="datagrid-jornadas-badge" title={`Reserva consolidada de ${ev._jornadas} jornadas`}>
                                {ev._jornadas} Jornadas
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                            {ev.startTime || '00:00'} - {ev.endTime || '00:00'}
                          </div>
                        </td>

                        {/* Total Cotización */}
                        <td className="datagrid-td">
                          <span className={`datagrid-amount-mono${isUsd ? ' is-usd' : ''}`}>
                            {formatCurrency(totalNum, ev.quote?.currency)}
                            {isUsd && <span className="datagrid-usd-badge">USD</span>}
                          </span>
                        </td>

                        {/* Estado */}
                        <td className="datagrid-td">
                          <span
                            className="datagrid-status-pill"
                            style={{
                              background: `${statusColor}18`,
                              color: statusColor,
                              borderColor: `${statusColor}40`
                            }}
                            title={STATUS_DESCRIPTIONS[ev.status] || ev.status}
                          >
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
                            <span>{ev.status}</span>
                          </span>
                        </td>

                        {/* Acciones directas (3 Botones como en la imagen) */}
                        <td className="datagrid-td" style={{ textAlign: 'center' }}>
                          <div className="datagrid-actions-wrap" style={{ justifyContent: 'center' }}>
                            {/* Botón 1: Ver (Azul) */}
                            <button
                              type="button"
                              className="datagrid-action-btn btn-view"
                              onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search' } })}
                              title="Ver reserva"
                            >
                              <Search size={14} strokeWidth={2.4} />
                            </button>

                            {/* Botón 2: Editar (Verde) */}
                            <button
                              type="button"
                              className="datagrid-action-btn btn-edit"
                              onClick={() => navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`, { state: { from: 'search', edit: true } })}
                              title="Editar reserva"
                            >
                              <Edit2 size={13} strokeWidth={2.4} />
                            </button>

                            {/* Botón 3: Menú / Opciones (Rojo) */}
                            <div style={{ position: 'relative' }} ref={activeActionMenu === ev.id ? actionMenuRef : null}>
                              <button
                                type="button"
                                className="datagrid-action-btn btn-delete"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveActionMenu(activeActionMenu === ev.id ? null : ev.id);
                                }}
                                title="Más opciones"
                              >
                                <MoreVertical size={14} strokeWidth={2.4} />
                              </button>

                              {activeActionMenu === ev.id && (
                                <div
                                  className="action-dropdown-popover"
                                  style={{
                                    right: 0,
                                    ...(idx >= paginatedEvents.length - 2 && paginatedEvents.length > 2
                                      ? { bottom: '100%', top: 'auto', marginBottom: 4 }
                                      : { top: '100%' }),
                                    zIndex: 100
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveActionMenu(null);
                                      navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}`);
                                    }}
                                  >
                                    <FileText size={14} />
                                    <span>Ver Detalles</span>
                                  </button>
                                  {ev.quote?.id && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenu(null);
                                        navigate(`/reserva/${ev._subEvents[0]?.id || ev.id}?tab=quote`);
                                      }}
                                    >
                                      <DollarSign size={14} />
                                      <span>Ver Cotización</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveActionMenu(null);
                                      navigator.clipboard.writeText(docCode);
                                    }}
                                  >
                                    <Check size={14} />
                                    <span>Copiar No. Doc</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
    </>
  );
}
