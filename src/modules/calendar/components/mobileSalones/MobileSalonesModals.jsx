import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Modales flotantes (selector de mes/año y detalle de bloque horario) montados en portal.
 */
export default function MobileSalonesModals({
  showMonthPicker,
  setShowMonthPicker,
  setPickerYear,
  pickerYear,
  MONTH_LIST,
  currentDate,
  handleSelectMonth,
  exactDateValue,
  setExactDateValue,
  handleApplyExactDate,
  setCurrentDate,
  selectedBlockInfo,
  setSelectedBlockInfo,
  handleBookFreeSlot,
  handleBookSalonFull,
  handleOpenEvent
}) {
  return (
    <>
    {showMonthPicker && typeof document !== 'undefined' && createPortal(
      <div
        className="ms-month-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setShowMonthPicker(false);
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Seleccionar Mes y Año"
      >
        <div className="ms-month-modal-card" onClick={e => e.stopPropagation()}>
          <div className="ms-month-modal-header">
            <div className="ms-month-modal-title-wrap">
              <div className="ms-modal-icon-badge">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <div className="ms-month-modal-title-box">
                <span className="ms-month-modal-title">Mes y Disponibilidad</span>
                <span className="ms-month-modal-sub">Elige un mes o fecha para consultar disponibilidad</span>
              </div>
            </div>
            <button
              type="button"
              className="ms-month-modal-close"
              onClick={() => setShowMonthPicker(false)}
              aria-label="Cerrar modal"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Stepper de Año */}
          <div className="ms-year-stepper">
            <button
              type="button"
              className="ms-year-btn"
              onClick={() => setPickerYear(y => y - 1)}
              aria-label="Año anterior"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <div className="ms-year-center-box">
              <span className="ms-year-text">{pickerYear}</span>
              {pickerYear !== new Date().getFullYear() && (
                <button
                  type="button"
                  className="ms-year-today-shortcut"
                  onClick={() => setPickerYear(new Date().getFullYear())}
                >
                  Hoy ({new Date().getFullYear()})
                </button>
              )}
            </div>
            <button
              type="button"
              className="ms-year-btn"
              onClick={() => setPickerYear(y => y + 1)}
              aria-label="Año siguiente"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>

          {/* Cuadrícula de 12 Meses */}
          <div className="ms-month-grid">
            {MONTH_LIST.map(m => {
              const isSelectedMonth = currentDate.getMonth() === m.num && currentDate.getFullYear() === pickerYear;
              return (
                <button
                  key={m.num}
                  type="button"
                  className={`ms-month-item-btn ${isSelectedMonth ? 'ms-month-item-active' : ''}`}
                  onClick={() => handleSelectMonth(m.num)}
                >
                  <span className="ms-month-short">{m.short}</span>
                  <span className="ms-month-full">{m.name}</span>
                </button>
              );
            })}
          </div>

          {/* Selector de Fecha Exacta */}
          <div className="ms-month-exact-date-box">
            <div className="ms-month-exact-label-row">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span className="ms-month-exact-label">O fecha exacta</span>
            </div>
            <div className="ms-month-exact-controls-row">
              <input
                type="date"
                className="ms-month-exact-input"
                value={exactDateValue}
                onChange={(e) => {
                  // Actualiza solo el valor local para que el usuario pueda cambiar de mes libremente con las flechitas ↑/↓ del navegador sin que se cierre
                  setExactDateValue(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyExactDate();
                  }
                }}
              />
              <button
                type="button"
                className="ms-month-exact-apply-btn"
                onClick={handleApplyExactDate}
                title="Ir a la fecha seleccionada"
              >
                Aplicar
              </button>
            </div>
          </div>

          {/* Acciones Rápidas */}
          <div className="ms-month-modal-footer">
            <button
              type="button"
              className="ms-month-today-btn"
              onClick={() => {
                setCurrentDate(new Date());
                setShowMonthPicker(false);
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              Ir a hoy
            </button>
            <button
              type="button"
              className="ms-month-cancel-btn"
              onClick={() => setShowMonthPicker(false)}
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}

    {selectedBlockInfo && typeof document !== 'undefined' && createPortal(
      <div
        className="ms-month-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setSelectedBlockInfo(null);
          }
        }}
        role="dialog"
        aria-modal="true"
      >
        <div className="ms-block-detail-card" onClick={e => e.stopPropagation()}>
          <div className="ms-block-detail-header">
            <div className="ms-block-detail-title-wrap">
              <div className="ms-modal-icon-badge">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </div>
              <div>
                <h3 className="ms-block-detail-salon">{selectedBlockInfo.salonName}</h3>
                <span className="ms-block-detail-time">{selectedBlockInfo.blockTitle}</span>
              </div>
            </div>
            <button
              type="button"
              className="ms-month-modal-close"
              onClick={() => setSelectedBlockInfo(null)}
              aria-label="Cerrar detalle"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {selectedBlockInfo.status === 'free' ? (
            <div className="ms-block-detail-body">
              <div className="ms-block-free-banner">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <div>
                  <strong>Salón Disponible</strong>
                  <p>No hay eventos registrados en este bloque horario.</p>
                </div>
              </div>
              <div className="ms-block-actions">
                <button
                  type="button"
                  className="ms-btn-primary ms-btn-full"
                  onClick={() => {
                    const [startH, endH] = selectedBlockInfo.blockTitle.split(' - ');
                    handleBookFreeSlot(selectedBlockInfo.salonName, startH, endH);
                    setSelectedBlockInfo(null);
                  }}
                >
                  + Reservar este horario ({selectedBlockInfo.blockTitle})
                </button>
                <button
                  type="button"
                  className="ms-btn-secondary ms-btn-full"
                  onClick={() => {
                    handleBookSalonFull(selectedBlockInfo.salonName);
                    setSelectedBlockInfo(null);
                  }}
                >
                  Reservar todo el día
                </button>
              </div>
            </div>
          ) : selectedBlockInfo.status === 'occupied' && selectedBlockInfo.event ? (
            <div className="ms-block-detail-body">
              <div className="ms-block-event-box">
                <div className="ms-block-event-header">
                  <span 
                    className="ms-event-status-pill"
                    style={{ 
                      backgroundColor: `${selectedBlockInfo.event.statusColor}18`, 
                      color: selectedBlockInfo.event.statusColor, 
                      borderColor: `${selectedBlockInfo.event.statusColor}40` 
                    }}
                  >
                    {selectedBlockInfo.event.status?.toUpperCase()}
                  </span>
                  <span className="ms-event-time">
                    {selectedBlockInfo.event.startTime} - {selectedBlockInfo.event.endTime}
                  </span>
                </div>
                <h4 className="ms-block-event-title">{selectedBlockInfo.event.name}</h4>
                <div className="ms-block-event-meta">
                  {selectedBlockInfo.event.pax > 0 && <span>👤 {selectedBlockInfo.event.pax} PAX</span>}
                  {selectedBlockInfo.event.seller && <span>🏷️ {selectedBlockInfo.event.seller}</span>}
                  {selectedBlockInfo.event.client && <span>🏢 {selectedBlockInfo.event.client}</span>}
                </div>
                {selectedBlockInfo.event.quoteTotal > 0 && (
                  <div className="ms-block-quote-total">
                    Cotización: Q {Number(selectedBlockInfo.event.quoteTotal).toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                  </div>
                )}
              </div>
              <div className="ms-block-actions">
                <button
                  type="button"
                  className="ms-btn-primary ms-btn-full"
                  onClick={() => {
                    handleOpenEvent(selectedBlockInfo.event.id);
                    setSelectedBlockInfo(null);
                  }}
                >
                  Ver detalle de la reserva
                </button>
                <button
                  type="button"
                  className="ms-btn-secondary ms-btn-full"
                  onClick={() => setSelectedBlockInfo(null)}
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : (
            <div className="ms-block-detail-body">
              <p>Área en mantenimiento preventivo.</p>
              <button
                type="button"
                className="ms-btn-secondary ms-btn-full"
                onClick={() => setSelectedBlockInfo(null)}
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>,
      document.body
    )}
    </>
  );
}
