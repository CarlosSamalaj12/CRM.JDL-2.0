import ColaboracionPanel from '../../components/ColaboracionPanel.jsx';
import { IconArrowLeft, IconDownload, IconFileText, IconMessageCircle, IconPrinter, IconRefreshCw } from '../../components/Icons.jsx';
import { createPortal } from 'react-dom';

export default function InformeViewModals({ colabOpen, handleExportPDF, handlePrint, handleVolver, highlightComentarioId, informe, isMobileView, navigate, pdfLoading, setColabOpen, setShowReassignModal, user }) {
  return (
    <>
      {colabOpen && (
        isMobileView && typeof document !== 'undefined' ? (
          createPortal(
            <>
              <div
                className="colab-mobile-backdrop no-print"
                onClick={() => setColabOpen(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(15, 23, 42, 0.65)',
                  backdropFilter: 'blur(6px)',
                  WebkitBackdropFilter: 'blur(6px)',
                  zIndex: 100000,
                }}
              />
              <aside
                className="colab-sidebar colab-mobile-sheet no-print"
                style={{
                  position: 'fixed',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  width: '100vw',
                  maxWidth: '100vw',
                  height: '86dvh',
                  maxHeight: '86dvh',
                  zIndex: 100001,
                  background: 'var(--bg-card, #ffffff)',
                  borderRadius: '24px 24px 0 0',
                  boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.32)',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  border: '1px solid var(--border, #e2e8f0)',
                  borderBottom: 'none',
                }}
              >
                {/* Indicador de arrastre táctil */}
                <div
                  style={{
                    width: '100%',
                    padding: '10px 0 2px 0',
                    display: 'flex',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  onClick={() => setColabOpen(false)}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '4.5px',
                      background: '#cbd5e1',
                      borderRadius: '999px',
                    }}
                  />
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
                  <ColaboracionPanel
                    informeId={informe?.id}
                    highlightComentarioId={highlightComentarioId}
                    isMobile={true}
                    onClose={() => setColabOpen(false)}
                  />
                </div>
              </aside>
            </>,
            document.body
          )
        ) : (
          <aside className="colab-sidebar">
            <ColaboracionPanel
              informeId={informe?.id}
              highlightComentarioId={highlightComentarioId}
              isMobile={false}
              onClose={() => setColabOpen(false)}
            />
          </aside>
        )
      )}

      {/* ─── BARRA INFERIOR DE ACCIONES EN MÓVIL (PORTAL AL BODY) ─── */}
      {isMobileView && typeof document !== 'undefined' && createPortal(
        <div
          className="iv-mobile-bottom-bar no-print"
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            width: '100%',
            maxWidth: '100%',
            zIndex: 99995,
            display: colabOpen ? 'none' : 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-around',
            gap: '4px',
            background: 'rgba(255, 255, 255, 0.97)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderTop: '1px solid rgba(226, 232, 240, 0.95)',
            boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.12)',
            paddingTop: '6px',
            paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))',
            paddingLeft: 'max(8px, env(safe-area-inset-left, 8px))',
            paddingRight: 'max(8px, env(safe-area-inset-right, 8px))',
            boxSizing: 'border-box',
            transform: 'translateZ(0)',
            WebkitTransform: 'translateZ(0)',
            willChange: 'transform',
          }}
        >
          {/* 1. Volver */}
          <button
            type="button"
            onClick={handleVolver}
            className="iv-mob-btn iv-mob-btn-secondary"
            style={{
              flex: '1 1 0',
              minWidth: 0,
              height: '42px',
              background: 'transparent',
              border: 'none',
              borderRadius: '10px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              color: '#64748b',
              cursor: 'pointer',
              padding: '2px 0',
              touchAction: 'manipulation',
              WebkitTapHighlightColor: 'rgba(0,0,0,0.05)',
            }}
            title="Volver"
          >
            <IconArrowLeft size={17} />
            <span style={{ fontSize: '10.5px', fontWeight: 600, lineHeight: 1.1 }}>Volver</span>
          </button>

          {/* 2. Exportar PDF */}
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={pdfLoading}
            className="iv-mob-btn iv-mob-btn-pdf"
            style={{
              flex: '1 1 0',
              minWidth: 0,
              height: '42px',
              background: 'rgba(5, 150, 105, 0.08)',
              border: 'none',
              borderRadius: '10px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              color: '#059669',
              cursor: pdfLoading ? 'wait' : 'pointer',
              padding: '2px 0',
              opacity: pdfLoading ? 0.7 : 1,
            }}
            title="Exportar PDF"
          >
            <IconDownload size={17} />
            <span style={{ fontSize: '10.5px', fontWeight: 600, lineHeight: 1.1 }}>{pdfLoading ? 'PDF...' : 'PDF'}</span>
          </button>

          {/* 3. Imprimir (Destacado) */}
          <button
            type="button"
            onClick={handlePrint}
            className="iv-mob-btn iv-mob-btn-print"
            style={{
              flex: '1.2 1 0',
              minWidth: 0,
              height: '42px',
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              border: 'none',
              borderRadius: '12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              color: '#ffffff',
              cursor: 'pointer',
              padding: '2px 4px',
              boxShadow: '0 2px 8px rgba(99, 102, 241, 0.35)',
            }}
            title="Imprimir informe"
          >
            <IconPrinter size={17} />
            <span style={{ fontSize: '10.5px', fontWeight: 600, lineHeight: 1.1, color: '#ffffff' }}>Imprimir</span>
          </button>

          {/* 4. Colaborar */}
          <button
            type="button"
            onClick={() => setColabOpen(!colabOpen)}
            className={`iv-mob-btn iv-mob-btn-colab ${colabOpen ? 'active' : ''}`}
            style={{
              flex: '1 1 0',
              minWidth: 0,
              height: '42px',
              background: colabOpen ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
              border: 'none',
              borderRadius: '10px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              color: colabOpen ? '#4338ca' : '#4f46e5',
              cursor: 'pointer',
              padding: '2px 0',
            }}
            title={colabOpen ? 'Cerrar colaboración' : 'Abrir colaboración'}
          >
            <IconMessageCircle size={17} />
            <span style={{ fontSize: '10.5px', fontWeight: 600, lineHeight: 1.1 }}>Colaborar</span>
          </button>

          {/* 4.5. Reasignar Salón */}
          {user && ['Admin', 'Vendedor', 'FrontOffice', 'Eventos'].includes(user.rol) && (
            <button
              type="button"
              onClick={() => setShowReassignModal(true)}
              className="iv-mob-btn iv-mob-btn-reassign"
              style={{
                flex: '1 1 0',
                minWidth: 0,
                height: '42px',
                background: 'transparent',
                border: 'none',
                borderRadius: '10px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '2px',
                color: '#0284c7',
                cursor: 'pointer',
                padding: '2px 0',
              }}
              title="Reasignar salón"
            >
              <IconRefreshCw size={17} />
              <span style={{ fontSize: '10.5px', fontWeight: 600, lineHeight: 1.1 }}>Reasignar</span>
            </button>
          )}

          {/* 5. Editar */}
          {user && ['Admin', 'Vendedor', 'FrontOffice', 'Eventos'].includes(user.rol) && (
            <button
              type="button"
              onClick={() => navigate(`/informe/pos/${informe?.id_ocupacion}`)}
              className="iv-mob-btn iv-mob-btn-edit"
              style={{
                flex: '1 1 0',
                minWidth: 0,
                height: '42px',
                background: 'transparent',
                border: 'none',
                borderRadius: '10px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '2px',
                color: '#d97706',
                cursor: 'pointer',
                padding: '2px 0',
              }}
              title="Editar informe"
            >
              <IconFileText size={17} />
              <span style={{ fontSize: '10.5px', fontWeight: 600, lineHeight: 1.1 }}>Editar</span>
            </button>
          )}
        </div>,
        document.body
      )}
    </>
  );
}
