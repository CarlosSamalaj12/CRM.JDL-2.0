import { Sparkles, Loader2 } from 'lucide-react';
import { ESTADO_MAP, formatDiaSeguimientoShort, formatDiasAsignado, getAvatarStyle, getInitials } from './posiblesVentasUtils';
import { EstadoPillClean, Icon } from './PosiblesVentasCards';
export default function LeadCard({
  lead,
  userName,
  canEdit,
  canDelete,
  canSendMessage,
  canAnalyzeMl,
  mlResult,
  mlLoading,
  onAnalyzeMl,
  onEdit,
  onDelete,
  onConvert,
  onVerReserva,
  onSendMessage,
  onReactivar,
}) {
  const est = ESTADO_MAP[lead.estado] || ESTADO_MAP.pendiente;
  const fechaAsig = lead.asignadoEn || lead.creadoEn;
  const fechaSeg = lead.ultimoSeguimientoEn || lead.primerSeguimientoEn || (lead.eventoId ? (lead.actualizadoEn || lead.creadoEn) : null);
  const initials = getInitials(lead.nombreCliente);
  const avatarStyle = getAvatarStyle(lead.nombreCliente, lead.estado);
  const accentColor = est.color || '#0d9488';

  // Vendedor que atiende la reserva o da seguimiento activo (NUNCA quien asignó/creó el evento)
  const vendedorContacto = lead.tomadoPorOtro && lead.atendidoPorNombre
    ? lead.atendidoPorNombre
    : (lead.atendidoPorNombre || lead.vendedorNombre || null);

  return (
    <div
      className="pv-lead-card"
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = '#cbd5e1';
        e.currentTarget.style.boxShadow = '0 4px 14px rgba(15,23,42,0.06)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = '#e2e8f0';
        e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.03)';
      }}
    >
      {/* Barra lateral con color del estado */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: '4.5px',
          background: accentColor,
        }}
      />

      {/* Contenido Principal Izquierdo */}
      <div className="pv-lead-content">
        {/* Cabecera: Avatar Iniciales + Cliente + Estado + Vinculada + Info Asignado */}
        <div className="pv-lead-header">
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: avatarStyle.bg,
              color: avatarStyle.color,
              border: `1px solid ${avatarStyle.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '12px',
              letterSpacing: '0.02em',
              flexShrink: 0,
            }}
          >
            {initials}
          </div>

          <span className="pv-lead-title">
            {lead.nombreCliente}
          </span>

          <EstadoPillClean estado={lead.estado} />

          {lead.eventoId && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#475569',
                padding: '2px 8px',
                borderRadius: '6px',
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
              }}
            >
              <Icon name="link" size={11} color="#64748b" strokeWidth={2.4} />
              Vinculada
            </span>
          )}

          {mlResult && (
            <button
              type="button"
              onClick={onAnalyzeMl}
              title={`Probabilidad ML: ${mlResult.winProbability}% — clic para ver recomendaciones`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '999px',
                cursor: 'pointer',
                background: mlResult.priority === 'alta' ? '#ecfdf5' : mlResult.priority === 'media' ? '#fffbeb' : mlResult.priority === 'riesgo' ? '#fef2f2' : '#f1f5f9',
                color: mlResult.priority === 'alta' ? '#059669' : mlResult.priority === 'media' ? '#b45309' : mlResult.priority === 'riesgo' ? '#dc2626' : '#475569',
                border: `1px solid ${mlResult.priority === 'alta' ? '#a7f3d0' : mlResult.priority === 'media' ? '#fde68a' : mlResult.priority === 'riesgo' ? '#fecaca' : '#cbd5e1'}`,
              }}
            >
              <Sparkles size={11} />
              <span>{mlResult.winProbability}% cierre</span>
            </button>
          )}

          <span className="pv-lead-assignment">
            {lead.vendedorNombre ? (
              <>
                Asignado a: <strong style={{ color: '#334155' }}>{lead.vendedorNombre}</strong>
                {lead.creadoPorNombre && (
                  <span style={{ color: '#64748b' }}> · asignado por <strong style={{ color: '#475569', fontWeight: 600 }}>{lead.creadoPorNombre}</strong></span>
                )}
                {fechaAsig && <span> · hace {formatDiasAsignado(fechaAsig)}</span>}
              </>
            ) : (
              <>
                <span style={{ color: '#d97706', fontWeight: 600 }}>Sin vendedor asignado</span>
                {lead.creadoPorNombre && (
                  <span style={{ color: '#64748b' }}> · asignado por <strong style={{ color: '#475569', fontWeight: 600 }}>{lead.creadoPorNombre}</strong></span>
                )}
              </>
            )}
            {lead.tomadoPorOtro && lead.atendidoPorNombre && (
              <span style={{ color: '#0369a1', marginLeft: '6px', fontWeight: 600 }}>
                · Reserva atendida por: <strong style={{ color: '#0284c7' }}>{lead.atendidoPorNombre}</strong>
              </span>
            )}
          </span>
        </div>

        {/* Metadatos con iconos limpios (Fecha, Salón, Pax, Teléfono, Correo) */}
        <div className="pv-lead-meta-row">
          {lead.fechaEvento && (
            <span className="pv-lead-meta-item">
              <Icon name="calendar" size={13} color="#94a3b8" strokeWidth={2} />
              <span>{lead.fechaEvento}</span>
            </span>
          )}

          {(lead.salones || []).length > 0 && (
            <span className="pv-lead-meta-item">
              <Icon name="mapPin" size={13} color="#94a3b8" strokeWidth={2} />
              <span>{(lead.salones || []).join(', ')}</span>
            </span>
          )}

          {lead.pax ? (
            <span className="pv-lead-meta-item">
              <Icon name="users" size={13} color="#94a3b8" strokeWidth={2} />
              <span>{lead.pax} pax</span>
            </span>
          ) : null}

          {lead.telefono && (
            <a
              href={`tel:${lead.telefono}`}
              className="pv-lead-meta-item"
              style={{
                color: '#475569',
                textDecoration: 'none',
              }}
              onMouseEnter={e => (e.currentTarget.style.color = '#0f766e')}
              onMouseLeave={e => (e.currentTarget.style.color = '#475569')}
            >
              <Icon name="phone" size={13} color="#94a3b8" strokeWidth={2} />
              <span>{lead.telefono}</span>
            </a>
          )}

          {lead.correo && (
            <a
              href={`mailto:${lead.correo}`}
              className="pv-lead-meta-item"
              style={{
                color: '#475569',
                textDecoration: 'none',
              }}
              onMouseEnter={e => (e.currentTarget.style.color = '#0f766e')}
              onMouseLeave={e => (e.currentTarget.style.color = '#475569')}
            >
              <Icon name="mail" size={13} color="#94a3b8" strokeWidth={2} />
              <span>{lead.correo}</span>
            </a>
          )}
        </div>

        {/* Burbuja de notas / cotización */}
        {lead.notas && (
          <div className="pv-lead-notes">
            <span style={{ color: '#0d9488', fontWeight: 800, fontSize: '14px', marginRight: '5px' }}>“</span>
            {lead.notas}
          </div>
        )}

        {/* Seguimiento / Estado */}
        <div style={{ marginTop: '2px' }}>
          {lead.estado === 'perdida' ? (
            <span style={{ fontSize: '11.5px', color: '#e11d48', fontStyle: 'italic', fontWeight: 500 }}>
              Prospecto marcado como perdido por el asesor. Sin seguimiento programado.
            </span>
          ) : fechaSeg ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: lead.estado === 'pendiente' ? '#fffbeb' : '#f8fafc',
                border: lead.estado === 'pendiente' ? '1px solid #fef3c7' : '1px solid #e2e8f0',
                color: lead.estado === 'pendiente' ? '#b45309' : '#475569',
                padding: '3px 10px',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontWeight: 600,
              }}
            >
              <Icon
                name="clock"
                size={12}
                color={lead.estado === 'pendiente' ? '#b45309' : '#64748b'}
                strokeWidth={2.3}
              />
              <span>
                {lead.estado === 'pendiente' ? 'Próximo seguimiento:' : 'Último contacto:'}{' '}
                <strong>{formatDiaSeguimientoShort(fechaSeg)}</strong>
                {vendedorContacto && <span> · {vendedorContacto}</span>}
              </span>
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#fffbeb',
                border: '1px solid #fef3c7',
                color: '#b45309',
                padding: '3px 10px',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontWeight: 600,
              }}
            >
              <Icon name="alertTriangle" size={12} color="#b45309" strokeWidth={2.3} />
              <span>Sin seguimiento programado</span>
            </span>
          )}
        </div>

        {/* Tira inline de Plan Paso a Paso ML (aparece tras pulsar Analizar / Analizar lista) */}
        {mlResult && (
          <div className="pv-ml-inline-strip">
            <div className="pv-ml-inline-top">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 800, color: '#4338ca' }}>
                  <Sparkles size={12} />
                  Plan sugerido ({mlResult.winProbability}% cierre)
                </span>
                {mlResult.nextBestAction?.timeframe && (
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#007a64', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '9999px', padding: '1px 7px' }}>
                    {mlResult.nextBestAction.timeframe}
                  </span>
                )}
              </div>
              <button type="button" className="pv-ml-inline-link" onClick={onAnalyzeMl}>
                Ver plan completo →
              </button>
            </div>
            <div className="pv-ml-inline-steps">
              {(Array.isArray(mlResult.actionPlan) && mlResult.actionPlan.length > 0
                ? mlResult.actionPlan.slice(0, 2)
                : (mlResult.nextBestAction ? [{ step: 1, title: mlResult.nextBestAction.title }] : [])
              ).map((st, idx) => (
                <div key={st.step || idx} className="pv-ml-inline-step-row">
                  <span className="pv-ml-inline-step-badge">Paso {st.step || idx + 1}</span>
                  <span style={{ fontWeight: idx === 0 ? 700 : 500, color: idx === 0 ? '#0f172a' : '#475569' }}>
                    {st.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Columna Derecha: Botones de Acción */}
      <div className="pv-lead-actions">
        {/* Fila de acción principal + Editar + Eliminar */}
        <div className="pv-lead-actions-row-1">
          {lead.eventoId ? (
            <button
              type="button"
              onClick={onVerReserva}
              title="Ver reserva vinculada en Calendario"
              style={{
                flex: 1,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                height: '34px',
                padding: '0 10px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                transition: 'all 0.12s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
            >
              <Icon name="eye" size={13} color="#475569" strokeWidth={2.2} />
              Ver reserva
            </button>
          ) : (
            <button
              type="button"
              onClick={onConvert}
              title="Ver detalle / convertir en reserva"
              style={{
                flex: 1,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                height: '34px',
                padding: '0 10px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                transition: 'all 0.12s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
            >
              <Icon name="eye" size={13} color="#475569" strokeWidth={2.2} />
              Ver detalle
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Editar prospecto"
              style={{
                width: '34px',
                height: '34px',
                flexShrink: 0,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#475569',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                transition: 'all 0.12s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = '#f1f5f9';
                e.currentTarget.style.borderColor = '#94a3b8';
                e.currentTarget.style.color = '#0f172a';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = '#ffffff';
                e.currentTarget.style.borderColor = '#cbd5e1';
                e.currentTarget.style.color = '#475569';
              }}
            >
              <Icon name="pencil" size={13} strokeWidth={2.2} />
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Eliminar prospecto pendiente"
              style={{
                width: '34px',
                height: '34px',
                flexShrink: 0,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#64748b',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                transition: 'all 0.12s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = '#fef2f2';
                e.currentTarget.style.borderColor = '#fca5a5';
                e.currentTarget.style.color = '#dc2626';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = '#ffffff';
                e.currentTarget.style.borderColor = '#cbd5e1';
                e.currentTarget.style.color = '#64748b';
              }}
            >
              <Icon name="trash" size={13} strokeWidth={2.2} />
            </button>
          )}
        </div>

        {/* Fila secundaria: Analizar ML + Reactivar o Mensaje */}
        <div className="pv-lead-actions-row-2" style={{ display: 'flex', gap: '6px', width: '100%' }}>
          {canAnalyzeMl && (
            <button
              type="button"
              onClick={onAnalyzeMl}
              disabled={mlLoading}
              title="Analizar probabilidad de cierre y siguiente paso con Machine Learning"
              style={{
                background: mlResult ? '#eef2ff' : '#ffffff',
                border: '1px solid #c7d2fe',
                borderRadius: '8px',
                color: '#4338ca',
                fontSize: '12px',
                fontWeight: 700,
                height: '34px',
                padding: '0 10px',
                cursor: mlLoading ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                boxShadow: '0 1px 2px rgba(79,70,229,0.08)',
                transition: 'all 0.12s',
                flex: 1,
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#e0e7ff'; e.currentTarget.style.borderColor = '#a5b4fc'; }}
              onMouseLeave={e => { e.currentTarget.style.background = mlResult ? '#eef2ff' : '#ffffff'; e.currentTarget.style.borderColor = '#c7d2fe'; }}
            >
              {mlLoading ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={13} />}
              <span>{mlLoading ? 'Analizando...' : (mlResult ? `${mlResult.winProbability}% ML` : 'Analizar')}</span>
            </button>
          )}
          {lead.estado === 'perdida' ? (
            <button
              type="button"
              onClick={onReactivar || onEdit}
              title="Reactivar evento"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                height: '34px',
                padding: '0 12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                transition: 'all 0.12s',
                flex: 1,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
            >
              <Icon name="rotateCcw" size={13} color="#475569" strokeWidth={2.2} />
              Reactivar
            </button>
          ) : (
            canSendMessage && (
              <button
                type="button"
                onClick={onSendMessage}
                title="Enviar mensaje recordatorio al vendedor"
                style={{
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  borderRadius: '8px',
                  color: '#059669',
                  fontSize: '12px',
                  fontWeight: 700,
                  height: '34px',
                  padding: '0 12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 1px 2px rgba(5,150,105,0.08)',
                  transition: 'all 0.12s',
                  flex: 1,
                }}
                onMouseEnter={e => { e.currentTarget.style.background = '#d1fae5'; e.currentTarget.style.borderColor = '#6ee7b7'; }}
                onMouseLeave={e => { e.currentTarget.style.background = '#ecfdf5'; e.currentTarget.style.borderColor = '#a7f3d0'; }}
              >
                <Icon name="mail" size={13} color="#059669" strokeWidth={2.2} />
                Mensaje
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}