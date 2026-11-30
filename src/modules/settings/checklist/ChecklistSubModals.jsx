

import ReactDOM from 'react-dom';

export default function ChecklistSubModals({ cancelTplChange, confirmTplChange, currentUser, handlePinSubmit, pinError, pinInput, setPinDisplay, setPinError, setPinInput, setShowPinDialog, showPinDialog, tplConfirm }) {
    const pinDialogContent = showPinDialog ? (
    <div
      onClick={() => { setShowPinDialog(false); setPinError(''); setPinInput(''); setPinDisplay(''); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000001,
        background: 'rgba(15,23,42,0.65)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        role="dialog"
        style={{
          background: '#ffffff', borderRadius: '12px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 16px 40px rgba(15,23,42,0.25)',
          width: '100%', maxWidth: '360px',
          padding: '22px 22px 18px 22px',
        }}
      >
        <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
          🔒 Autorizar edición
        </div>
        <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '16px' }}>
          Ingresa el PIN de Admin para desbloquear esta evaluación y poder editarla.
        </div>
        {currentUser?.rol !== 'Admin' && (
          <div style={{ fontSize: '0.75rem', color: '#dc2626', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', padding: '8px 10px', marginBottom: '12px' }}>
            Solo usuarios con rol <strong>Admin</strong> pueden desbloquear la evaluación.
          </div>
        )}
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
          autoFocus
          value={pinInput}
          onChange={e => {
            const digits = e.target.value.replace(/\D/g, '');
            setPinInput(digits);
            setPinError('');
          }}
          onKeyDown={e => { if (e.key === 'Enter') handlePinSubmit(); }}
          placeholder="PIN"
          disabled={currentUser?.rol !== 'Admin'}
          style={{
            width: '100%', padding: '10px 12px', borderRadius: '8px',
            border: `1.5px solid ${pinError ? '#dc2626' : '#cbd5e1'}`,
            fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
            background: currentUser?.rol !== 'Admin' ? '#f8fafc' : '#ffffff',
            color: '#0f172a', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            letterSpacing: '0.3em', textAlign: 'center', fontWeight: 700,
            // Enmascara visualmente los caracteres en navegadores WebKit/Blink
            // (iOS Safari, Chrome). En navegadores que no lo soporten, el campo
            // mostrará el PIN real — aceptable como degradación.
            WebkitTextSecurity: 'disc',
            textSecurity: 'disc',
          }}
        />
        {pinError && (
          <div style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: '6px' }}>
            {pinError}
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px', marginTop: '16px', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={() => { setShowPinDialog(false); setPinError(''); setPinInput(''); setPinDisplay(''); }}
            style={{ padding: '8px 14px', borderRadius: '8px', border: '1.5px solid #e2e8f0', background: '#ffffff', color: '#475569', fontSize: '0.83rem', fontWeight: 700, cursor: 'pointer' }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handlePinSubmit}
            disabled={currentUser?.rol !== 'Admin' || pinInput.length === 0}
            style={{
              padding: '8px 16px', borderRadius: '8px', border: 'none',
              background: (currentUser?.rol !== 'Admin' || pinInput.length === 0) ? '#cbd5e1' : '#4f46e5',
              color: '#ffffff', fontSize: '0.83rem', fontWeight: 700,
              cursor: (currentUser?.rol !== 'Admin' || pinInput.length === 0) ? 'not-allowed' : 'pointer',
            }}
          >
            Autorizar
          </button>
        </div>
      </div>
    </div>
  ) : null;

    const tplConfirmDialogContent = tplConfirm ? (
    <div
      onClick={cancelTplChange}
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 1000001,
        background: 'rgba(15,23,42,0.65)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: '#ffffff', borderRadius: '14px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 50px rgba(15,23,42,0.30)',
          width: '100%', maxWidth: '440px',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
          fontFamily: 'inherit',
        }}
      >
        <div style={{ padding: '20px 20px 0 20px', display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
          <div style={{
            width: '40px', height: '40px', flexShrink: 0,
            borderRadius: '50%', background: '#fef3c7',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div style={{ flex: 1, paddingTop: '2px' }}>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>{tplConfirm?.mode === 'add' ? 'Agregar plantilla' : 'Cambiar plantilla'}</div>
            <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: '4px', lineHeight: 1.45 }}>
              {tplConfirm?.mode === 'add'
              ? 'Se sumarán los items de esta plantilla a los items actuales del check list.'
              : 'Los items actuales del check list se reemplazarán por los de la nueva plantilla. Se perderán las calificaciones, estados y comentarios ya cargados.'}
            </div>
          </div>
        </div>
        <div style={{
          display: 'flex', justifyContent: 'flex-end', gap: '10px',
          padding: '20px', marginTop: '12px',
          background: '#f8fafc', borderTop: '1px solid #e2e8f0',
        }}>
          <button
            type="button"
            onClick={cancelTplChange}
            style={{
              padding: '10px 18px', borderRadius: '8px',
              border: '1.5px solid #cbd5e1', background: '#ffffff',
              color: '#475569', fontSize: '0.85rem', fontWeight: 700,
              cursor: 'pointer', transition: 'all 0.15s ease',
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmTplChange}
            autoFocus
            style={{
              padding: '10px 18px', borderRadius: '8px',
              border: '1.5px solid #6366f1', background: '#6366f1',
              color: '#ffffff', fontSize: '0.85rem', fontWeight: 700,
              cursor: 'pointer', transition: 'all 0.15s ease',
            }}
          >
            {tplConfirm?.mode === 'add' ? 'Sí, agregar' : 'Sí, cambiar plantilla'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {pinDialogContent && ReactDOM.createPortal(pinDialogContent, document.body)}
      {tplConfirmDialogContent && ReactDOM.createPortal(tplConfirmDialogContent, document.body)}
    </>
  );
}
