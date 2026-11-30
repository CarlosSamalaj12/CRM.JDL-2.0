import { RATING_LEVELS, TAB_EVALUACION, TAB_OPERATIVA } from './checklistUtils';
import { XIcon } from './ChecklistIcons';

export default function ChecklistModalContent({ activeHistory, activeItems, activeNotes, activeReadOnly, activeTab, activeTplIds, activeTplsReadOnly, applicableItems, buildWhatsappShareUrl, canUnlockEv, checklistModalRef, closeEvent, copyToClipboard, done, evTplIds, evalItems, evtData, evtId, expandedNoteItemIds, flashItemId, generatingLink, getEventDateFormatted, getEventSalon, getEventTitle, handleGeneratePublicLink, handleRevokePublicLink, handleSave, handleTpl, hasSubmittedEvaluation, isEvLocked, isEvReadOnly, isLoadingChecklist, isOpLocked, isOpReadOnly, isOpen, isReadOnly, lastGeneratedUrl, loadPublicLinks, notApplicableCount, openQuestions, progress, publicLinks, publicLinksError, publicLinksLoading, publicSubmissionEntry, removeTplFromTab, revokingId, sat, satisfactionAvg, satisfactionPct, savingEv, savingOp, setActiveTab, setCm, setEvNotes, setExpandedNoteItemIds, setOpNotes, setPinDisplay, setPinError, setPinInput, setRating, setShowHistory, setShowPinDialog, setSt, showHistory, statusLabel, tableItems, templates, unratedCount, unratedIds }) {
  return (
    <>
      <div
        id="eventChecklistBackdrop"
        hidden={!isOpen}
        onClick={e => { if (checklistModalRef.current && !checklistModalRef.current.contains(e.target)) closeEvent(); }}
        style={{
          display: isOpen ? 'flex' : 'none',
        }}
      >
        <div ref={checklistModalRef} role="dialog" aria-modal="true" aria-label="Check List Evento">
          {/* Header */}
          <div className="checklist-header" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '14px 16px',
            borderBottom: '1px solid #e2e8f0',
            background: '#ffffff',
            flexShrink: 0
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
              {/* Purple document icon badge */}
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: '#eef2ff',
                border: '1.5px solid #c7d2fe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </div>

              {/* Title and subtitles */}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div className="checklist-header-title" style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                    Check List — Evento
                  </div>
                  {isReadOnly && (
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#b45309', background: '#fef3c7', padding: '1px 6px', borderRadius: 4 }}>
                      Solo lectura
                    </span>
                  )}
                </div>
                <div style={{
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  color: '#475569',
                  marginTop: '3px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.02em',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }} title={getEventTitle()}>
                  {getEventTitle()}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '1px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {getEventDateFormatted() && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <span>📅</span>
                      <span>{getEventDateFormatted()}</span>
                    </span>
                  )}
                  {getEventSalon() && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <span>📍</span>
                      <span>{getEventSalon()}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Close button */}
            <button
              className="btn-exit"
              type="button"
              onClick={closeEvent}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                border: 'none',
                background: 'transparent',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
              aria-label="Cerrar"
            >
              <XIcon />
            </button>
          </div>

          {/* Mode switch (Tabs) */}
          <div className="checklist-tab-bar" style={{
            display: 'flex',
            background: '#f1f5f9',
            padding: '4px',
            borderRadius: '12px',
            gap: '4px',
            margin: '12px 14px 4px',
            flexShrink: 0
          }}>
            <button
              type="button"
              className="checklist-tab"
              disabled={isLoadingChecklist}
              onClick={() => setActiveTab(TAB_OPERATIVA)}
              style={{
                flex: 1,
                padding: '8px 12px',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 800,
                background: activeTab === TAB_OPERATIVA ? '#ffffff' : 'transparent',
                color: activeTab === TAB_OPERATIVA ? '#4f46e5' : '#64748b',
                boxShadow: activeTab === TAB_OPERATIVA ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>⚙️</span>
              <span>Operativa</span>
            </button>
            <button
              type="button"
              className="checklist-tab"
              disabled={isLoadingChecklist}
              onClick={() => setActiveTab(TAB_EVALUACION)}
              style={{
                flex: 1,
                padding: '8px 12px',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 800,
                background: activeTab === TAB_EVALUACION ? '#ffffff' : 'transparent',
                color: activeTab === TAB_EVALUACION ? '#7c3aed' : '#64748b',
                boxShadow: activeTab === TAB_EVALUACION ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>⭐</span>
              <span>Evaluación</span>
              {hasSubmittedEvaluation && (
                <span style={{
                  fontSize: '0.67rem',
                  fontWeight: 800,
                  background: '#dcfce7',
                  color: '#15803d',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  lineHeight: 1.2
                }}>
                  Calificada ✓
                </span>
              )}
            </button>
          </div>

          {/* Body */}
          <div className="checklist-body">
            {isLoadingChecklist ? (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '60px 20px',
                gap: '16px',
                background: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                margin: '10px 0'
              }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  border: '3px solid #e2e8f0',
                  borderTopColor: '#4f46e5',
                  borderRadius: '50%',
                  animation: 'checklist-spin 0.8s linear infinite'
                }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#1e293b' }}>
                    Sincronizando checklist del evento...
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Carga atómica instantánea
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Card 1: Plantillas aplicadas */}
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '14px 16px',
              boxShadow: '0 2px 8px rgba(15,23,42,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  PLANTILLAS APLICADAS
                </span>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>
                  {activeTplIds.length === 1 ? '1 seleccionada' : `${activeTplIds.length} seleccionadas`}
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                {activeTplIds.map(tid => {
                  const tpl = (templates || []).find(t => String(t.id) === tid);
                  const name = tpl?.name || `Plantilla #${tid}`;
                  return (
                    <span
                      key={tid}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 12px',
                        borderRadius: '999px',
                        background: '#eef2ff',
                        border: '1.5px solid #c7d2fe',
                        color: '#3730a3',
                        fontSize: '0.8rem',
                        fontWeight: 700
                      }}
                    >
                      <span>{name}</span>
                      <button
                        type="button"
                        onClick={() => removeTplFromTab(activeTab, tid)}
                        disabled={activeTplsReadOnly}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: '#4f46e5',
                          cursor: activeTplsReadOnly ? 'not-allowed' : 'pointer',
                          fontSize: '1rem',
                          lineHeight: 1,
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        aria-label={`Quitar ${name}`}
                      >
                        ✕
                      </button>
                    </span>
                  );
                })}

                {/* Botón + Agregar plantilla con overlay de selector nativo */}
                {(() => {
                  const availableTpls = (templates || []).filter(t => t.active !== false && !activeTplIds.includes(String(t.id)));
                  return (
                    <div style={{ position: 'relative', display: 'inline-flex' }}>
                      <button
                        type="button"
                        disabled={activeTplsReadOnly || availableTpls.length === 0}
                        style={{
                          padding: '5px 14px',
                          borderRadius: '999px',
                          border: '1.5px dashed #cbd5e1',
                          background: '#f8fafc',
                          color: '#475569',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: (activeTplsReadOnly || availableTpls.length === 0) ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <span>+</span>
                        <span>Agregar plantilla</span>
                      </button>
                      {availableTpls.length > 0 && !activeTplsReadOnly && (
                        <select
                          value=""
                          onChange={handleTpl(activeTab)}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            opacity: 0,
                            width: '100%',
                            height: '100%',
                            cursor: 'pointer'
                          }}
                        >
                          <option value="" disabled>Seleccionar plantilla...</option>
                          {availableTpls.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontStyle: 'italic' }}>
                Podés combinar múltiples plantillas al mismo check list.
              </div>
            </div>

            {/* Card 2: Avance General */}
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '14px 16px',
              boxShadow: '0 2px 8px rgba(15,23,42,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              {activeTab === TAB_OPERATIVA ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      AVANCE GENERAL
                    </span>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginRight: '6px' }}>
                        OPERATIVO
                      </span>
                      <span style={{ fontSize: '0.95rem', fontWeight: 900, color: '#10b981' }}>
                        {sat}%
                      </span>
                    </div>
                  </div>

                  <div style={{ fontSize: '2rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                    {progress}%
                  </div>

                  <div style={{ height: '8px', borderRadius: '999px', background: '#f1f5f9', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(90deg, #6366f1, #10b981)',
                      width: `${progress}%`,
                      transition: 'width 0.4s ease'
                    }} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                    {/* Cumplido */}
                    <div style={{
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: '10px',
                      padding: '8px 4px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px'
                    }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#15803d', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16a34a' }} />
                        <span>{done}</span>
                      </div>
                      <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#16a34a' }}>Cumplido</div>
                    </div>

                    {/* En proceso */}
                    <div style={{
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '10px',
                      padding: '8px 4px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px'
                    }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#d97706' }} />
                        <span>{activeItems.filter(i => i.status === 'en_proceso').length}</span>
                      </div>
                      <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#d97706' }}>En proceso</div>
                    </div>

                    {/* Pendiente */}
                    <div style={{
                      background: '#f1f5f9',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '8px 4px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px'
                    }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#64748b' }} />
                        <span>{activeItems.filter(i => i.status === 'pendiente').length}</span>
                      </div>
                      <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#64748b' }}>Pendiente</div>
                    </div>

                    {/* No aplica */}
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '8px 4px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px'
                    }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#94a3b8' }} />
                        <span>{activeItems.filter(i => i.status === 'no_aplica').length}</span>
                      </div>
                      <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#94a3b8' }}>No aplica</div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      SATISFACCIÓN DEL CLIENTE
                    </span>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginRight: '6px' }}>
                        PROMEDIO
                      </span>
                      <span style={{
                        fontSize: '0.95rem',
                        fontWeight: 900,
                        color: satisfactionAvg >= 7.5 ? '#16a34a' : satisfactionAvg >= 5 ? '#d97706' : '#dc2626'
                      }}>
                        {applicableItems.length > 0 ? `${satisfactionAvg.toFixed(1)} / 10` : '—'}
                      </span>
                    </div>
                  </div>

                  <div style={{ fontSize: '2rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                    {applicableItems.length > 0 ? `${satisfactionPct}%` : '0%'}
                  </div>

                  <div style={{ height: '8px', borderRadius: '999px', background: '#f1f5f9', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      borderRadius: '999px',
                      background: satisfactionAvg >= 7.5 ? '#22c55e' : satisfactionAvg >= 5 ? '#eab308' : '#ef4444',
                      width: `${satisfactionPct}%`,
                      transition: 'width 0.4s ease'
                    }} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '10px', padding: '6px 4px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#7c3aed' }}>● {evalItems.filter(i => i.rating === 'excelente').length}</div>
                      <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#7c3aed' }}>Excelente</div>
                    </div>
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '6px 4px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#16a34a' }}>● {evalItems.filter(i => i.rating === 'bueno').length}</div>
                      <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#16a34a' }}>Bueno</div>
                    </div>
                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '6px 4px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#d97706' }}>● {evalItems.filter(i => i.rating === 'regular').length}</div>
                      <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#d97706' }}>Regular</div>
                    </div>
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '6px 4px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#dc2626' }}>● {evalItems.filter(i => i.rating === 'malo').length}</div>
                      <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#dc2626' }}>Malo</div>
                    </div>
                    <div style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '6px 4px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#475569' }}>● {unratedCount}</div>
                      <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#64748b' }}>Sin calificar</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '6px 4px', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#64748b' }}>● {notApplicableCount}</div>
                      <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#94a3b8' }}>N/A</div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Card 3: Notas / Sugerencias Generales */}
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '14px 16px',
              boxShadow: '0 2px 8px rgba(15,23,42,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                NOTAS / SUGERENCIAS GENERALES
              </span>
              <textarea
                value={activeNotes}
                onChange={e => {
                  const val = e.target.value;
                  if (activeTab === TAB_OPERATIVA) setOpNotes(val);
                  else setEvNotes(val);
                }}
                rows={2}
                placeholder="Observaciones generales..."
                readOnly={activeReadOnly}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  border: '1.5px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#0f172a',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  minHeight: '56px'
                }}
              />
            </div>

            {/* Banner de evaluación completada por el cliente */}
            {activeTab === TAB_EVALUACION && publicSubmissionEntry && (
              <div style={{
                background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                border: '1.5px solid #86efac',
                borderRadius: '14px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                boxShadow: '0 2px 8px rgba(22,101,52,0.06)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.4rem' }}>🌟</span>
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#166534' }}>
                      Evaluación completada por el cliente: {publicSubmissionEntry.userName || 'Cliente'}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#15803d', marginTop: '2px' }}>
                      {publicSubmissionEntry.contact ? `Contacto: ${publicSubmissionEntry.contact} · ` : ''}
                      {publicSubmissionEntry.at ? new Date(publicSubmissionEntry.at).toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
                    </div>
                  </div>
                </div>
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  background: '#ffffff',
                  color: '#15803d',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  border: '1px solid #86efac'
                }}>
                  ✓ Recibida vía link público
                </span>
              </div>
            )}

            {/* Section: Puntos a verificar */}
            <div>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '4px',
                marginBottom: '8px',
                padding: '0 2px'
              }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  PUNTOS A VERIFICAR ({tableItems.length})
                </span>
                <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600 }}>
                  Toque para actualizar estado
                </span>
              </div>

              {tableItems.length === 0 ? (
                <div style={{
                  background: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #e2e8f0',
                  padding: '32px 16px',
                  textAlign: 'center',
                  color: '#94a3b8',
                  fontSize: '0.85rem',
                  fontStyle: 'italic'
                }}>
                  Selecciona una plantilla para cargar los puntos a verificar
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {tableItems.map((item, idx) => {
                    const isUnrated = unratedIds.has(item.id);
                    const isFlashing = flashItemId === item.id;
                    const isNoteExpanded = expandedNoteItemIds.has(item.id) || (item.comment && String(item.comment).trim().length > 0);
                    const hasComment = item.comment && String(item.comment).trim().length > 0;

                    return (
                      <div
                        key={item.id}
                        data-ev-item-id={item.id}
                        style={{
                          background: isFlashing ? '#fffbeb' : '#ffffff',
                          borderRadius: '14px',
                          border: isFlashing
                            ? '2px solid #f59e0b'
                            : (isUnrated ? '1.5px solid #dc2626' : '1px solid #e2e8f0'),
                          boxShadow: isFlashing
                            ? '0 0 0 4px rgba(245,158,11,0.2)'
                            : '0 1px 4px rgba(15,23,42,0.03)',
                          padding: '12px 14px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {/* Top row: Number circle + Category badge */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                          <div style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            background: '#eff6ff',
                            color: '#2563eb',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            marginTop: '1px'
                          }}>
                            {idx + 1}
                          </div>
                          {item.sectionName && (
                            <span style={{
                              background: '#eff6ff',
                              border: '1px solid #dbeafe',
                              color: '#1d4ed8',
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '6px',
                              textTransform: 'uppercase',
                              letterSpacing: '0.02em',
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                              whiteSpace: 'normal',
                              display: 'inline-block',
                              maxWidth: '100%'
                            }}>
                              {item.sectionName.toUpperCase()}
                            </span>
                          )}
                        </div>

                        {/* Item text / description */}
                        <div style={{
                          fontSize: '0.9rem',
                          fontWeight: 600,
                          color: '#0f172a',
                          lineHeight: 1.4,
                          wordBreak: 'break-word',
                          whiteSpace: 'normal'
                        }}>
                          {item.text}
                        </div>

                        {isFlashing && (
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: '#fef3c7',
                            border: '1px solid #fde68a',
                            color: '#92400e',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '4px 10px',
                            borderRadius: '8px'
                          }}>
                            <span>⚠️</span>
                            <span>Falta evaluar este punto</span>
                          </div>
                        )}

                        {/* Controls row: Status Dropdown + Note Button */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {/* Status / Rating selector */}
                          <div style={{ position: 'relative', flex: 1, minWidth: '140px' }}>
                            {activeTab === TAB_OPERATIVA ? (
                              (() => {
                                const STATUS_CONFIG = {
                                  cumplido: { dot: '#16a34a', label: 'Cumplido', bg: '#f0fdf4', border: '#bbf7d0', color: '#15803d' },
                                  en_proceso: { dot: '#d97706', label: 'En proceso', bg: '#fffbeb', border: '#fde68a', color: '#b45309' },
                                  pendiente: { dot: '#64748b', label: 'Pendiente', bg: '#f1f5f9', border: '#cbd5e1', color: '#334155' },
                                  no_aplica: { dot: '#94a3b8', label: 'No aplica', bg: '#f8fafc', border: '#e2e8f0', color: '#64748b' }
                                };
                                const cur = STATUS_CONFIG[item.status] || STATUS_CONFIG.pendiente;
                                return (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 12px',
                                    borderRadius: '10px',
                                    border: `1.5px solid ${cur.border}`,
                                    background: cur.bg,
                                    color: cur.color,
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    minHeight: '38px',
                                    boxSizing: 'border-box',
                                    position: 'relative'
                                  }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: cur.dot }} />
                                      <span>{cur.label}</span>
                                    </div>
                                    <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>⌄</span>
                                    <select
                                      value={item.status || 'pendiente'}
                                      onChange={e => !isOpReadOnly && setSt(activeTab)(item.id, e.target.value)}
                                      disabled={isOpReadOnly}
                                      style={{
                                        position: 'absolute',
                                        inset: 0,
                                        opacity: 0,
                                        width: '100%',
                                        height: '100%',
                                        cursor: isOpReadOnly ? 'default' : 'pointer'
                                      }}
                                    >
                                      <option value="pendiente">Pendiente</option>
                                      <option value="en_proceso">En proceso</option>
                                      <option value="cumplido">Cumplido</option>
                                      <option value="no_aplica">No aplica</option>
                                    </select>
                                  </div>
                                );
                              })()
                            ) : (
                              (() => {
                                const curRating = RATING_LEVELS.find(r => r.value === item.rating);
                                const label = curRating?.label || '— Calificar —';
                                const dot = curRating?.dot || '#cbd5e1';
                                return (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 12px',
                                    borderRadius: '10px',
                                    border: `1.5px solid ${curRating ? curRating.dot : '#cbd5e1'}`,
                                    background: '#ffffff',
                                    color: curRating ? curRating.dot : '#64748b',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    minHeight: '38px',
                                    boxSizing: 'border-box',
                                    position: 'relative'
                                  }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: dot }} />
                                      <span>{label}</span>
                                    </div>
                                    <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>⌄</span>
                                    <select
                                      value={item.rating || ''}
                                      onChange={e => !(isReadOnly || (isEvLocked && !!item.rating)) && setRating(activeTab)(item.id, e.target.value || null)}
                                      disabled={isReadOnly || (isEvLocked && !!item.rating)}
                                      style={{
                                        position: 'absolute',
                                        inset: 0,
                                        opacity: 0,
                                        width: '100%',
                                        height: '100%',
                                        cursor: isReadOnly ? 'default' : 'pointer'
                                      }}
                                    >
                                      <option value="">— Calificar —</option>
                                      {RATING_LEVELS.map(r => (
                                        <option key={r.value} value={r.value}>{r.label}</option>
                                      ))}
                                    </select>
                                  </div>
                                );
                              })()
                            )}
                          </div>

                          {/* Note Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedNoteItemIds(prev => {
                                const next = new Set(prev);
                                if (next.has(item.id)) next.delete(item.id);
                                else next.add(item.id);
                                return next;
                              });
                            }}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '10px',
                              border: hasComment ? '1.5px solid #93c5fd' : '1.5px solid #e2e8f0',
                              background: hasComment ? '#eff6ff' : '#f8fafc',
                              color: hasComment ? '#1d4ed8' : '#475569',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              minHeight: '38px',
                              boxSizing: 'border-box'
                            }}
                          >
                            <span>💬</span>
                            <span>Nota{hasComment ? ' ✓' : ''}</span>
                          </button>
                        </div>

                        {/* Expanded note input */}
                        {isNoteExpanded && (
                          <div style={{ marginTop: '2px' }}>
                            <input
                              type="text"
                              value={item.comment || ''}
                              onChange={e => !(activeTab === TAB_EVALUACION ? (isReadOnly || (isEvLocked && !!item.rating)) : activeReadOnly) && setCm(activeTab)(item.id, e.target.value)}
                              placeholder="Escribir nota o comentario..."
                              readOnly={activeTab === TAB_EVALUACION ? (isReadOnly || (isEvLocked && !!item.rating)) : activeReadOnly}
                              style={{
                                width: '100%',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                border: '1.5px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: '0.8rem',
                                outline: 'none',
                                boxSizing: 'border-box',
                                fontFamily: 'inherit'
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Preguntas Abiertas (Evaluación) */}
            {activeTab === TAB_EVALUACION && openQuestions.length > 0 && (
              <div style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                padding: '14px 16px',
                boxShadow: '0 2px 8px rgba(15,23,42,0.03)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  PREGUNTAS ABIERTAS ({openQuestions.length})
                </span>
                {openQuestions.map((item, idx) => (
                  <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingBottom: '10px', borderBottom: idx < openQuestions.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                    <span style={{ fontSize: '0.84rem', color: '#1e293b', fontWeight: 600 }}>
                      {idx + 1}. {item.text}
                    </span>
                    <textarea
                      value={item.comment || ''}
                      onChange={e => !isEvReadOnly && setCm(activeTab)(item.id, e.target.value)}
                      placeholder="Escribir respuesta..."
                      readOnly={isEvReadOnly}
                      rows={2}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1.5px solid #d1d5db',
                        fontSize: '0.82rem',
                        outline: 'none',
                        background: isEvReadOnly ? '#f8fafc' : '#ffffff',
                        color: '#0f172a',
                        fontFamily: 'inherit',
                        boxSizing: 'border-box',
                        resize: 'vertical'
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Link público de Evaluación — solo visible en la pestaña Evaluación y si hay plantilla aplicada */}
            {activeTab === TAB_EVALUACION && evTplIds.length > 0 && (
              <div style={{
                background: 'linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)',
                borderRadius: '16px',
                border: '1px solid #c7d2fe',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                boxShadow: '0 2px 8px rgba(99,102,241,0.06)',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#4338ca', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      🔗 Link público para el cliente
                    </div>
                    <div style={{ fontSize: '0.83rem', color: '#4338ca', marginTop: 4, lineHeight: 1.4 }}>
                      Genera un link para enviar al cliente por WhatsApp. Él llena la Evaluación desde su celular sin necesidad de ver ni tener acceso a tu CRM.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleGeneratePublicLink}
                    disabled={generatingLink}
                    style={{
                      padding: '10px 16px',
                      borderRadius: '10px',
                      border: 'none',
                      background: generatingLink ? '#a5b4fc' : 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                      color: '#ffffff',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      cursor: generatingLink ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: '0 2px 8px rgba(79,70,229,0.25)',
                    }}
                  >
                    <span>{generatingLink ? '⏳' : '➕'}</span>
                    <span>{generatingLink ? 'Generando…' : 'Generar link'}</span>
                  </button>
                  {publicLinks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => loadPublicLinks(evtId)}
                      disabled={publicLinksLoading}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: '1.5px solid #c7d2fe',
                        background: '#ffffff',
                        color: '#4338ca',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: publicLinksLoading ? 'not-allowed' : 'pointer',
                        opacity: publicLinksLoading ? 0.6 : 1,
                      }}
                    >
                      ↻ Refrescar
                    </button>
                  )}
                </div>

                {lastGeneratedUrl && (
                  <div style={{
                    background: '#ffffff',
                    border: '1px solid #c7d2fe',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}>
                    <div style={{ fontSize: '0.75rem', color: '#15803d', fontWeight: 700 }}>
                      ✅ Link creado. Cópialo y envíalo al cliente.
                    </div>
                    <div style={{
                      fontSize: '0.78rem',
                      color: '#1e293b',
                      background: '#f8fafc',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      wordBreak: 'break-all',
                      border: '1px solid #e2e8f0',
                      fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                    }}>
                      {lastGeneratedUrl.url}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      Expira: {new Date(lastGeneratedUrl.expiresAt).toLocaleString('es-GT', { dateStyle: 'long', timeStyle: 'short' })}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(lastGeneratedUrl.url, 'Link')}
                        style={{
                          padding: '8px 12px',
                          borderRadius: '8px',
                          border: '1.5px solid #c7d2fe',
                          background: '#eef2ff',
                          color: '#4338ca',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        📋 Copiar
                      </button>
                      <a
                        href={buildWhatsappShareUrl(lastGeneratedUrl.url, evtData?.nombre || evtData?.title || '')}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '8px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          color: '#ffffff',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        💬 Enviar por WhatsApp
                      </a>
                    </div>
                  </div>
                )}

                {publicLinksError && (
                  <div style={{ background: '#fee2e2', color: '#991b1b', padding: '8px 12px', borderRadius: '8px', fontSize: '0.78rem' }}>
                    {publicLinksError}
                  </div>
                )}

                {publicLinks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#4338ca', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Links generados ({publicLinks.length})
                    </div>
                    {publicLinks.map(link => {
                      const sl = statusLabel(link.status);
                      return (
                        <div key={link.id} style={{
                          background: '#ffffff',
                          border: '1px solid #e0e7ff',
                          borderRadius: '10px',
                          padding: '10px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.7rem', fontWeight: 800, color: sl.color, background: sl.bg, padding: '3px 8px', borderRadius: 999 }}>
                              {sl.label.toUpperCase()}
                            </span>
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                              {new Date(link.createdAt).toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric' })}
                              {link.createdByUserNombre ? ` · por ${link.createdByUserNombre}` : ''}
                            </span>
                          </div>

                          <div style={{
                            fontSize: '0.74rem',
                            color: '#475569',
                            background: '#f8fafc',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            wordBreak: 'break-all',
                            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                          }}>
                            {link.url}
                          </div>

                          {link.status === 'submitted' && (
                            <div style={{ background: '#dbeafe', color: '#1d4ed8', padding: '6px 8px', borderRadius: '6px', fontSize: '0.74rem' }}>
                              ✅ Respondido por <strong>{link.submitterNombre || '—'}</strong>
                              {link.submitterContacto ? ` (${link.submitterContacto})` : ''}
                              {' · '}
                              {new Date(link.submittedAt).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short' })}
                            </div>
                          )}

                          {link.status === 'active' && link.expiresAt && (
                            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              Expira: {new Date(link.expiresAt).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short' })}
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                            {link.status === 'active' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(link.url, 'Link')}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    border: '1.5px solid #c7d2fe',
                                    background: '#eef2ff',
                                    color: '#4338ca',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  📋 Copiar
                                </button>
                                <a
                                  href={buildWhatsappShareUrl(link.url, evtData?.nombre || evtData?.title || '')}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                    color: '#ffffff',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                  }}
                                >
                                  💬 WhatsApp
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleRevokePublicLink(link.id)}
                                  disabled={revokingId === link.id}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    border: '1.5px solid #fecaca',
                                    background: '#fef2f2',
                                    color: '#b91c1c',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: revokingId === link.id ? 'not-allowed' : 'pointer',
                                    opacity: revokingId === link.id ? 0.6 : 1,
                                  }}
                                >
                                  {revokingId === link.id ? 'Revocando…' : '🚫 Revocar'}
                                </button>
                              </>
                            )}
                            {(link.status === 'submitted' || link.status === 'expired') && (
                              <button
                                type="button"
                                onClick={() => copyToClipboard(link.url, 'Link')}
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: '1.5px solid #e2e8f0',
                                  background: '#f8fafc',
                                  color: '#475569',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                📋 Copiar link
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!publicLinksLoading && publicLinks.length === 0 && !publicLinksError && (
                  <div style={{ fontSize: '0.78rem', color: '#64748b', textAlign: 'center', padding: '6px 0' }}>
                    Aún no has generado ningún link para este evento.
                  </div>
                )}
              </div>
            )}

            {/* History toggle */}
            {activeHistory.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#6366f1',
                    padding: '4px 2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <span>{showHistory ? '▼' : '▶'}</span>
                  <span>Historial de ediciones ({activeHistory.length})</span>
                </button>
                {showHistory && (
                  <div style={{ marginTop: '6px', border: '1px solid #e2e8f0', borderRadius: '12px', background: '#ffffff', padding: '10px 14px', maxHeight: '150px', overflowY: 'auto' }}>
                    {activeHistory.map((h, i) => {
                      const d = new Date(h.timestamp);
                      const dateStr = d.toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                      return (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: i < activeHistory.length - 1 ? '1px solid #f1f5f9' : 'none', fontSize: '0.73rem' }}>
                          <span style={{ color: '#0f172a', fontWeight: 600 }}>{h.userName}</span>
                          <span style={{ color: '#94a3b8' }}>{h.userRole} — {dateStr}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
            )}
          </div>

          {/* Fixed Bottom Footer */}
          <div className="checklist-footer" style={{
            position: 'sticky',
            bottom: 0,
            background: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            padding: '12px 16px',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom, 12px))',
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            zIndex: 100,
            boxShadow: '0 -4px 16px rgba(0,0,0,0.06)',
            flexShrink: 0
          }}>
            <button
              className="btn-exit"
              type="button"
              onClick={closeEvent}
              style={{
                padding: '10px 20px',
                borderRadius: '12px',
                border: '1.5px solid #e2e8f0',
                background: '#f8fafc',
                color: '#475569',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                minHeight: '46px',
                minWidth: '85px',
                boxSizing: 'border-box'
              }}
            >
              Cerrar
            </button>

            {canUnlockEv && activeTab === TAB_EVALUACION && (
              <button
                type="button"
                onClick={() => { setShowPinDialog(true); setPinInput(''); setPinDisplay(''); setPinError(''); }}
                style={{
                  padding: '10px 16px',
                  borderRadius: '12px',
                  border: '1.5px solid #6366f1',
                  background: '#eef2ff',
                  color: '#4f46e5',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  minHeight: '46px',
                  boxSizing: 'border-box'
                }}
              >
                Desbloquear
              </button>
            )}

            {!isReadOnly && activeTab === TAB_EVALUACION && !isEvLocked && (
              <button
                type="button"
                onClick={handleSave(TAB_EVALUACION)}
                disabled={savingEv || isLoadingChecklist}
                style={{
                  flex: 1,
                  padding: '10px 20px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#059669',
                  color: '#ffffff',
                  fontSize: '0.92rem',
                  fontWeight: 700,
                  cursor: savingEv ? 'not-allowed' : 'pointer',
                  opacity: savingEv ? 0.6 : 1,
                  minHeight: '46px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(5,150,105,0.25)',
                  boxSizing: 'border-box'
                }}
              >
                <span>✓</span>
                <span>{savingEv ? 'Guardando...' : 'Guardar Evaluación'}</span>
              </button>
            )}

            {!isReadOnly && activeTab === TAB_OPERATIVA && !isOpLocked && (
              <button
                type="button"
                onClick={handleSave(TAB_OPERATIVA)}
                disabled={savingOp || isLoadingChecklist}
                style={{
                  flex: 1,
                  padding: '10px 20px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#059669',
                  color: '#ffffff',
                  fontSize: '0.92rem',
                  fontWeight: 700,
                  cursor: savingOp ? 'not-allowed' : 'pointer',
                  opacity: savingOp ? 0.6 : 1,
                  minHeight: '46px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(5,150,105,0.25)',
                  boxSizing: 'border-box'
                }}
              >
                <span>✓</span>
                <span>{savingOp ? 'Guardando...' : 'Guardar Operativa'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
