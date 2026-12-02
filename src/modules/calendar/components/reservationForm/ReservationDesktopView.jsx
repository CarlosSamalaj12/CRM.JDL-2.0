import { STATUS_META_LIST } from '../../constants';
import SellerSelector from '../SellerSelector';
import TimeSelect from '../../../../components/TimeSelect';
import { isMaintenanceStatus } from './reservationFormUtils';
import StatusSelectCustom from './StatusSelectCustom';

export default function ReservationDesktopView({ PIPELINE_STEPS, addSlotRow, applyEventStatus, calculatedJornadas, checkingConflicts = false, currentIdx, formData, formattedHeaderDate, getBentoStatusColor, handleBack, handleCancelEventClick, handleChange, handleConfirmAllSlots, handleMaintenance, handleOpenAppointments, handleOpenHistory, handleOpenQuote, handleReleaseMaintenance, handleSave, handleSlotChange, handleStepClick, hasChanges, id, principalSlot, removeSlotRow, renderStageIcon, salones, saving, setFormData, setPrincipalSlot, setSlots, slotConflicts = [], slotWarnings = [], slots, sumaPaxSalones, users, validationErrors }) {
  const conflictRowIndexes = new Set();
  for (const c of slotConflicts) {
    if (Array.isArray(c?.affectedIndexes) && c.affectedIndexes.length > 0) {
      c.affectedIndexes.forEach((idx) => conflictRowIndexes.add(idx));
    } else if (Number.isInteger(c?.index)) {
      conflictRowIndexes.add(c.index);
    }
  }
  const warningRowIndexes = new Set();
  for (const w of slotWarnings) {
    if (Array.isArray(w?.affectedIndexes) && w.affectedIndexes.length > 0) {
      w.affectedIndexes.forEach((idx) => warningRowIndexes.add(idx));
    } else if (Number.isInteger(w?.index)) {
      warningRowIndexes.add(w.index);
    }
  }
  const formatConflictLine = (r) => {
    const text = r.message || r.hint || 'Conflicto de horario detectado';
    if (Array.isArray(r.affectedIndexes) && r.affectedIndexes.length > 1) return text;
    if (Number.isInteger(r.index) && r.index >= 0) return `Fila ${r.index + 1}: ${text}`;
    return text;
  };
  return (
        <div className="res-bento-window">
          {/* 1. Header Bar */}
          <div className="res-bento-header">
            <div className="res-bento-header-left">
              <div className="res-bento-title-row">
                <h1 className="res-bento-title">
                  {id ? 'Editar Reserva' : 'Nueva Reserva'}
                </h1>
                <span
                  className="res-bento-status-pill"
                  style={{
                    color: getBentoStatusColor(formData.status),
                    background: `${getBentoStatusColor(formData.status)}14`,
                    borderColor: `${getBentoStatusColor(formData.status)}40`
                  }}
                >
                  <span
                    className="res-bento-status-dot"
                    style={{ background: getBentoStatusColor(formData.status) }}
                  />
                  {formData.status}
                </span>
                <span className="res-bento-divider">|</span>
                <span className="res-bento-id-badge">
                  ID: #{id ? `RES-${String(id).slice(-8).toUpperCase()}` : 'NUEVA'}
                </span>
              </div>
              <div className="res-bento-subtitle">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="#eab308" stroke="#ca8a04" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                <span style={{ fontWeight: 700, color: '#334155' }}>
                  Principal: {principalSlot?.salon || slots[0]?.salon || 'Sin salón'}
                </span>
                <span>·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  {formattedHeaderDate}
                </span>
                <span>·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  {principalSlot?.startTime || slots[0]?.startTime || '10:00'} - {principalSlot?.endTime || slots[0]?.endTime || '12:00'}
                </span>
                <span>·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  Total: <strong>{formData.pax || 0} PAX</strong>
                </span>
                <span style={{ color: '#64748b' }}>
                  ({formData.paxCompartido === true ? 'Compartido' : formData.paxCompartido === false ? 'No Compartido' : 'Principal'})
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBack}
              className="res-bento-close-btn"
              title="Cerrar ventana"
              aria-label="Cerrar"
              style={{
                width: '32px',
                height: '32px',
                minHeight: '32px',
                maxHeight: '32px',
                minWidth: '32px',
                maxWidth: '32px',
                padding: 0,
                margin: 0,
                background: 'transparent',
                border: 'none',
                boxShadow: 'none',
                color: '#94a3b8',
                cursor: 'pointer'
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* 2. Pipeline Stepper (Chevron Bar con colores mate ejecutivos) */}
          <div className="res-bento-stepper-wrap">
            <div className="res-bento-stepper">
              {PIPELINE_STEPS.map((step, idx) => {
                const stepColor = getBentoStatusColor(step.key);
                const isCompleted = idx < currentIdx;
                const isActive = idx === currentIdx;

                const itemBg = (isActive || isCompleted) ? stepColor : `${stepColor}14`;
                const itemColor = (isActive || isCompleted) ? '#ffffff' : stepColor;
                const nodeBg = (isActive || isCompleted) ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.85)';
                const nodeColor = (isActive || isCompleted) ? '#ffffff' : stepColor;
                const nodeBorder = (isActive || isCompleted) ? '1px solid rgba(255, 255, 255, 0.5)' : `1.5px solid ${stepColor}60`;

                return (
                  <div
                    key={step.key}
                    onClick={() => handleStepClick(step.key)}
                    className="res-bento-chevron-item"
                    style={{
                      background: itemBg,
                      color: itemColor,
                      boxShadow: isActive ? `0 3px 12px ${stepColor}45` : 'none',
                      zIndex: PIPELINE_STEPS.length - idx
                    }}
                    title={`Cambiar etapa a: ${step.label}`}
                  >
                    <div className="res-bento-chevron-content">
                      <span className="res-bento-chevron-stage" style={{ color: itemColor, opacity: (isActive || isCompleted) ? 0.9 : 0.8 }}>
                        {step.stageName}
                      </span>
                      <span className="res-bento-chevron-label" style={{ color: itemColor }}>
                        {step.label}
                      </span>
                    </div>

                    <div
                      className="res-bento-chevron-node"
                      style={{
                        background: nodeBg,
                        color: nodeColor,
                        border: nodeBorder
                      }}
                    >
                      {renderStageIcon(step.stageNumber)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Scrollable Bento Body */}
          <div className="res-bento-body-scroll">
            {/* Validation errors alert */}
            {validationErrors.length > 0 && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '14px 18px', marginBottom: '16px' }}>
                <div style={{ color: '#dc2626', fontWeight: '800', marginBottom: '4px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span>Faltan datos por completar:</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', color: '#991b1b', fontSize: '12.5px', lineHeight: 1.5 }}>
                  {validationErrors.slice(0, 4).map((err, i) => <li key={i}>{err}</li>)}
                  {validationErrors.length > 4 && <li>...y {validationErrors.length - 4} más</li>}
                </ul>
              </div>
            )}

            <div className="res-bento-grid">
              {/* Columna Izquierda: Nombre del Evento y Salones */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
                {/* Bento Card: Nombre del Evento */}
                <div className="res-bento-card">
                  <div className="res-bento-card-header">
                    <label className="res-bento-card-title">
                      Nombre del Evento *
                    </label>
                    <span className="res-bento-badge">
                      {formData.clientName ? `Cliente: ${formData.clientName}` : 'Categoría: Convención Corporativa'}
                    </span>
                  </div>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Ej. Boda Cabrera Szejner, Convención Corporativa, Almuerzo Empresarial..."
                    className="res-bento-name-input"
                    style={{ background: '#ffffff', color: '#0f172a' }}
                  />
                  {(formData.clientName || formData.clientPhone) && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '10px', fontSize: '12px', color: '#64748b' }}>
                      {formData.clientName && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          <strong>{formData.clientName}</strong>
                        </span>
                      )}
                      {formData.clientPhone && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                          </svg>
                          {formData.clientPhone}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Bento Card: Salones y Horarios */}
                <div className="res-bento-card res-bento-salones-card">
                  <div className="res-bento-salones-header">
                    <div className="res-bento-salones-title-box">
                      <div className="res-bento-salones-main-title">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#007A64" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <rect x="3" y="3" width="18" height="18" rx="2" />
                          <path d="M9 3v18" />
                          <path d="M14 9h3" />
                          <path d="M14 15h3" />
                          <path d="M5 9h2" />
                          <path d="M5 15h2" />
                        </svg>
                        <span>Salones y Horarios</span>
                        <span className="res-bento-badge">
                          {slots.length} {slots.length === 1 ? 'espacio asignado' : 'espacios asignados'}
                        </span>
                      </div>
                      <p className="res-bento-salones-sub">
                        Gestión multi-espacio independiente de fechas, cupos y estado individual
                      </p>
                    </div>

                    <div className="res-bento-salones-actions">
                      <button
                        type="button"
                        onClick={handleConfirmAllSlots}
                        className="res-bento-btn-confirm-all"
                        title="Cambiar todos los salones a Confirmado"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>Confirmar Todos</span>
                      </button>

                      <button
                        type="button"
                        onClick={addSlotRow}
                        className="res-bento-btn-add-salon"
                      >
                        <span>+</span>
                        <span>Agregar Salón</span>
                      </button>
                    </div>
                  </div>

                  {checkingConflicts && (
                    <div className="res-bento-conflict-checking">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                      <span>Verificando disponibilidad en tiempo real...</span>
                    </div>
                  )}

                  {slotConflicts.length > 0 && (
                    <div className="res-bento-conflict-box is-error">
                      <div className="res-bento-conflict-title">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <circle cx="12" cy="12" r="10" />
                          <line x1="12" y1="8" x2="12" y2="12" />
                          <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                        <span>Conflictos detectados en horarios:</span>
                      </div>
                      {slotConflicts.map((r, i) => (
                        <div key={i} className="res-bento-conflict-item">
                          • {formatConflictLine(r)}
                        </div>
                      ))}
                    </div>
                  )}

                  {slotWarnings.length > 0 && (
                    <div className="res-bento-conflict-box is-warning">
                      <div className="res-bento-conflict-title">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                          <line x1="12" y1="9" x2="12" y2="13" />
                          <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                        <span>Avisos de disponibilidad (no bloquean este estado):</span>
                      </div>
                      {slotWarnings.map((r, i) => (
                        <div key={i} className="res-bento-conflict-item">
                          • {formatConflictLine(r)}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tabla de Salones */}
                  <div className="res-bento-table-wrap">
                    <div className="res-bento-table-inner">
                      <div className="res-bento-table-head">
                        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} title="Salón Principal">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ca8a04" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                          </svg>
                        </span>
                        <span>Salón / Espacio</span>
                        <span style={{ textAlign: 'center' }}>PAX</span>
                        <span>Fechas (Desde - Hasta)</span>
                        <span>Horario (Inicio - Fin)</span>
                        <span>Estado Individual</span>
                        <span style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Acción</span>
                      </div>

                      <div className="res-bento-table-rows">
                        {slots.map((slot, index) => {
                          const isPrincipal = slot.isPrincipal === true;
                          const hasConflict = conflictRowIndexes.has(index);
                          const hasWarning = !hasConflict && warningRowIndexes.has(index);
                          return (
                            <div
                              key={index}
                              className={`res-bento-table-row ${isPrincipal ? 'is-principal' : ''} ${hasConflict ? 'is-conflict' : hasWarning ? 'is-warning' : ''}`}
                            >
                              {/* 1. Estrella Principal */}
                              <button
                                type="button"
                                onClick={() => setPrincipalSlot(index)}
                                className={`res-bento-star-btn ${isPrincipal ? 'is-principal' : ''}`}
                                title={isPrincipal ? 'Salón principal asignado' : 'Marcar como salón principal'}
                                aria-label="Marcar como salón principal"
                                style={{
                                  width: '28px',
                                  height: '28px',
                                  minHeight: '28px',
                                  maxHeight: '28px',
                                  minWidth: '28px',
                                  maxWidth: '28px',
                                  padding: 0,
                                  margin: '0 auto',
                                  justifySelf: 'center',
                                  background: 'transparent',
                                  border: 'none',
                                  boxShadow: 'none',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer'
                                }}
                              >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill={isPrincipal ? '#eab308' : 'none'} stroke={isPrincipal ? '#ca8a04' : '#cbd5e1'} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                </svg>
                              </button>

                              {/* 2. Selector de Salón */}
                              <div className="res-bento-cell-salon">
                                <select
                                  value={slot.salon}
                                  onChange={e => handleSlotChange(index, 'salon', e.target.value)}
                                  className="res-bento-select-salon"
                                  style={{ background: '#ffffff', color: '#0f172a' }}
                                >
                                  <option value="">Selecciona salón...</option>
                                  {salones?.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                                <span className={`res-bento-salon-tag ${isPrincipal ? 'principal' : 'paralelo'}`}>
                                  {isPrincipal ? 'Principal' : 'Sesión paralela'}
                                </span>
                              </div>

                              {/* 3. PAX */}
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                disabled={isMaintenanceStatus(slot.status || formData.status)}
                                value={isMaintenanceStatus(slot.status || formData.status) ? 'N/A' : (slot.pax ?? '')}
                                onChange={e => handleSlotChange(index, 'pax', e.target.value)}
                                placeholder="PAX"
                                className="res-bento-input-pax"
                                style={{ background: '#ffffff', color: '#0f172a', margin: '0 auto', justifySelf: 'center' }}
                              />

                              {/* 4. Fechas (Desde - Hasta) */}
                              <div className="res-bento-cell-range">
                                <input
                                  type="date"
                                  value={slot.dateStart || ''}
                                  onChange={e => handleSlotChange(index, 'dateStart', e.target.value)}
                                  className="res-bento-range-input"
                                  style={{ background: '#ffffff', color: '#0f172a' }}
                                />
                                <span className="res-bento-range-sep">→</span>
                                <input
                                  type="date"
                                  value={slot.dateEnd || slot.dateStart || ''}
                                  onChange={e => handleSlotChange(index, 'dateEnd', e.target.value)}
                                  className="res-bento-range-input"
                                  style={{ background: '#ffffff', color: '#0f172a' }}
                                />
                              </div>

                              {/* 5. Horario (Inicio - Fin) */}
                              <div className="res-bento-cell-range">
                                <TimeSelect
                                  value={slot.startTime || '10:00'}
                                  onChange={val => handleSlotChange(index, 'startTime', val)}
                                  style={{ height: '32px', fontSize: '11.5px', padding: '2px 4px', borderRadius: '8px', background: '#ffffff', color: '#0f172a' }}
                                />
                                <span className="res-bento-range-sep">-</span>
                                <TimeSelect
                                  value={slot.endTime || '12:00'}
                                  onChange={val => handleSlotChange(index, 'endTime', val)}
                                  style={{ height: '32px', fontSize: '11.5px', padding: '2px 4px', borderRadius: '8px', background: '#ffffff', color: '#0f172a' }}
                                />
                              </div>

                              {/* 6. Estado Individual del Salón */}
                              <StatusSelectCustom
                                size="sm"
                                value={slot.status || formData.status}
                                onChange={val => handleSlotChange(index, 'status', val)}
                                options={isMaintenanceStatus(formData.status) ? STATUS_META_LIST.filter(s => isMaintenanceStatus(s.key)) : STATUS_META_LIST}
                              />

                              {/* 7. Eliminar */}
                              <button
                                type="button"
                                onClick={() => removeSlotRow(index)}
                                disabled={slots.length <= 1}
                                className="res-bento-btn-trash"
                                title={slots.length <= 1 ? 'Debe existir al menos un salón' : 'Eliminar salón'}
                                aria-label="Eliminar salón"
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  minHeight: '30px',
                                  maxHeight: '30px',
                                  minWidth: '30px',
                                  maxWidth: '30px',
                                  padding: 0,
                                  margin: '0 auto',
                                  justifySelf: 'center',
                                  background: 'transparent',
                                  border: 'none',
                                  boxShadow: 'none',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: slots.length <= 1 ? 'not-allowed' : 'pointer',
                                  opacity: slots.length <= 1 ? 0.3 : 1
                                }}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Aforo Total y Segmented Controls */}
                  <div className="res-bento-aforo-footer">
                    <div className="res-bento-aforo-top-row">
                      <div className="res-bento-aforo-total-box">
                        <div className="res-bento-aforo-icon">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                          </svg>
                        </div>
                        <div>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            AFORO TOTAL:
                          </span>
                          <span className="res-bento-aforo-num" style={{ marginLeft: '6px' }}>
                            {isMaintenanceStatus(formData.status) ? 'N/A' : (formData.pax || 0)} PAX
                          </span>
                          <span className="res-bento-aforo-sub">
                            (Suma por salón: {sumaPaxSalones} PAX)
                          </span>
                        </div>
                      </div>

                      <div className="res-bento-calculo-wrap">
                        <span className="res-bento-calculo-label">Cálculo:</span>
                        <div className="res-bento-segmented-pills">
                          {/* Compartido */}
                          <div
                            onClick={() => {
                              const defaultPax = slots.find(s => Number(s.pax) > 0)?.pax || formData.pax || '';
                              setFormData(prev => ({ ...prev, paxCompartido: true, pax: defaultPax }));
                              setSlots(prev => prev.map(s => ({ ...s, pax: defaultPax })));
                            }}
                            className={`res-bento-seg-pill ${formData.paxCompartido === true ? 'active-compartido' : ''}`}
                          >
                            {formData.paxCompartido === true && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                            <span>Compartido ({formData.pax || 0})</span>
                          </div>

                          {/* No Compartido */}
                          <div
                            onClick={() => {
                              const total = slots.reduce((acc, slot) => acc + Math.max(0, Number(slot?.pax || 0)), 0);
                              setFormData(prev => ({ ...prev, paxCompartido: false, pax: total > 0 ? total : '' }));
                            }}
                            className={`res-bento-seg-pill ${formData.paxCompartido === false ? 'active-no-compartido' : ''}`}
                          >
                            {formData.paxCompartido === false && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                            <span>No Compartido ({sumaPaxSalones})</span>
                          </div>

                          {/* Principal */}
                          <div
                            onClick={() => {
                              const pSlot = slots.find(s => s.isPrincipal === true) || slots[0];
                              const principalPax = pSlot ? (Number(pSlot.pax) > 0 ? pSlot.pax : '') : (formData.pax || '');
                              setFormData(prev => ({ ...prev, paxCompartido: 'principal', pax: principalPax }));
                            }}
                            className={`res-bento-seg-pill ${formData.paxCompartido === 'principal' || formData.paxCompartido === 2 ? 'active-principal' : ''}`}
                          >
                            {(formData.paxCompartido === 'principal' || formData.paxCompartido === 2) && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="#eab308" stroke="#ca8a04" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            )}
                            <span>Principal ({principalSlot?.pax || 0})</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="res-bento-aforo-note">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#007A64" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}>
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                      <span>
                        {formData.paxCompartido === true && 'Modo Compartido: Aforo unificado del evento. Si cambias de estado a un salón individual, la facturación desglosa cada tarifa por separado manteniendo el cupo.'}
                        {formData.paxCompartido === false && 'Modo No Compartido: Cada salón tiene su propio cupo independiente y se suman para el aforo total del evento.'}
                        {(formData.paxCompartido === 'principal' || formData.paxCompartido === 2) && 'Modo Salón Principal: Cada salón cuenta con su propio cupo independiente, y el aforo total del evento y reportes se toma únicamente del salón principal (marcado con ⭐).'}
                        {formData.paxCompartido === null && 'Por favor selecciona el tipo de cálculo de aforo (Compartido, No Compartido o Salón Principal).'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Columna Derecha: Periodo, Estado, Encargado y Notas */}
              <div className="res-bento-side-column">
                {/* 1. Periodo Global del Evento */}
                <div className="res-bento-card">
                  <div className="res-bento-card-header">
                    <div className="res-bento-card-title-group">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#007A64" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                      <span className="res-bento-card-title">Periodo Global del Evento</span>
                    </div>
                    <span className="res-bento-badge green">
                      {calculatedJornadas} {calculatedJornadas === 1 ? 'Jornada' : 'Jornadas'}
                    </span>
                  </div>
                  <div className="res-bento-periodo-grid">
                    <div className="res-bento-periodo-field">
                      <label className="res-bento-field-label">Fecha Inicial *</label>
                      <input
                        type="date"
                        name="date"
                        value={formData.date || ''}
                        onChange={handleChange}
                        className="res-bento-date-input"
                        style={{ background: '#ffffff', color: '#0f172a' }}
                      />
                    </div>
                    <div className="res-bento-periodo-field">
                      <label className="res-bento-field-label">Fecha Final *</label>
                      <input
                        type="date"
                        name="endDate"
                        value={formData.endDate || formData.date || ''}
                        onChange={handleChange}
                        className="res-bento-date-input"
                        style={{ background: '#ffffff', color: '#0f172a' }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Estado General Consolidado */}
                <div className="res-bento-card">
                  <div className="res-bento-card-header">
                    <span className="res-bento-card-title">Estado General Consolidado *</span>
                    <span className="res-bento-badge green">Sincronizado</span>
                  </div>
                  <div className="res-bento-status-box">
                    <StatusSelectCustom
                      size="md"
                      value={formData.status}
                      onChange={(val) => applyEventStatus(val)}
                      options={STATUS_META_LIST}
                    />
                    <div className="res-bento-status-desc">
                      {isMaintenanceStatus(formData.status)
                        ? 'En mantenimiento, los salones asignados se marcan como mantenimiento técnico.'
                        : 'Sincronizado con el calendario general, pipeline y cotizaciones activas.'}
                    </div>
                  </div>
                </div>

                {/* 3. Usuario Responsable */}
                <div className="res-bento-card">
                  <div className="res-bento-card-header">
                    <div className="res-bento-card-title-group">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#007A64" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        <polyline points="9 12 11 14 15 10" />
                      </svg>
                      <span className="res-bento-card-title">Usuario Responsable *</span>
                    </div>
                  </div>
                  <SellerSelector
                    value={formData.userId}
                    onChange={handleChange}
                    users={users}
                  />
                </div>

                {/* 4. Notas y Requerimientos */}
                <div className="res-bento-card">
                  <div className="res-bento-card-header">
                    <div className="res-bento-card-title-group">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#007A64" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                      </svg>
                      <span className="res-bento-card-title">Notas y Requerimientos</span>
                    </div>
                    <span className="res-bento-badge">Autoguardado</span>
                  </div>
                  <textarea
                    name="notes"
                    value={formData.notes || ''}
                    onChange={handleChange}
                    placeholder="Protocolo especial, instrucciones del cliente, observaciones logísticas..."
                    className="res-bento-notes-textarea"
                    style={{ background: '#ffffff', color: '#0f172a' }}
                  />
                  <div className="res-bento-notes-footer">
                    <span>Campo opcional para observaciones internas</span>
                    <span>{(formData.notes || '').length} caracteres</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Footer Inferior de Acciones */}
          <div className="res-bento-footer">
            <div className="res-bento-footer-left">
              {formData.status === 'Mantenimiento' ? (
                <button
                  type="button"
                  onClick={handleReleaseMaintenance}
                  className="res-bento-btn-action mantenimiento"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                  </svg>
                  <span>Liberar Mantenimiento</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleMaintenance}
                  className="res-bento-btn-action mantenimiento"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
                  </svg>
                  <span>Mantenimiento</span>
                </button>
              )}

              {id && (
                <button
                  type="button"
                  onClick={handleOpenAppointments}
                  className="res-bento-btn-action cita"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span>+ Cita</span>
                </button>
              )}

              {id && (
                <button
                  type="button"
                  onClick={handleOpenQuote}
                  className="res-bento-btn-action cotizar"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                  <span>Cotizar</span>
                </button>
              )}

              {id && (
                <button
                  type="button"
                  onClick={handleOpenHistory}
                  className="res-bento-btn-action historial"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>Historial</span>
                </button>
              )}

              {id && (
                <button
                  type="button"
                  onClick={handleCancelEventClick}
                  className="res-bento-btn-action cancelar"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                  <span>Cancelar</span>
                </button>
              )}
            </div>

            <div className="res-bento-footer-right">
              <button
                type="button"
                onClick={handleBack}
                className="res-bento-btn-descartar"
              >
                Descartar
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !hasChanges}
                className="res-bento-btn-guardar"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{id ? 'Guardar Cambios' : 'Crear Reserva'}</span>
              </button>
            </div>
          </div>
        </div>
  );
}
