import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getNotificaciones, getNoLeidasCount, marcarLeida, marcarTodasLeidas } from '../services/api.js';
import { useSocket } from '../context/SocketContext.jsx';
import {
  IconBell, IconCheckCircle, IconFileText, IconMessageCircle,
  IconAlertCircle, IconClock, IconEye, IconAtSign
} from './Icons.jsx';

const TYPE_CONFIG = {
  informe:  { icon: IconFileText,    label: 'Informe',     color: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
  comentario: { icon: IconMessageCircle, label: 'Comentario', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  mencion:  { icon: IconAtSign,     label: 'Mención',     color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  respuesta: { icon: IconMessageCircle, label: 'Respuesta', color: '#06b6d4', bg: 'rgba(6,182,212,0.1)' },
  alerta:   { icon: IconAlertCircle, label: 'Alerta',     color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  recordatorio: { icon: IconClock,  label: 'Recordatorio', color: '#06b6d4', bg: 'rgba(6,182,212,0.1)' },
  tarea_asignada: { icon: IconCheckCircle, label: 'Tarea asignada', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  tarea_completada: { icon: IconCheckCircle, label: 'Tarea completada', color: '#16a34a', bg: 'rgba(22,163,74,0.1)' },
  posible_venta: { icon: IconFileText, label: 'Evento asignado', color: '#14b8a6', bg: 'rgba(20,184,166,0.1)' },
  recordatorio_seguimiento: { icon: IconMessageCircle, label: 'Recordatorio', color: '#7c3aed', bg: 'rgba(124,58,237,0.1)' },
  autorizacion_descuento: { icon: IconAlertCircle, label: 'Autorización descuento', color: '#d97706', bg: 'rgba(217,119,6,0.1)' },
  autorizacion_respuesta: { icon: IconCheckCircle, label: 'Respuesta descuento', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
};

const DEFAULT_TYPE = { icon: IconFileText, label: 'Notificación', color: '#64748b', bg: 'rgba(100,116,139,0.1)' };

export default function NotificationBell() {
  const navigate = useNavigate();
  const { connected: socketConnected, onEvent } = useSocket();
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [animatingOut, setAnimatingOut] = useState(false);
  const ref = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const [data, { count }] = await Promise.all([getNotificaciones(), getNoLeidasCount()]);
      setNotifs(data);
      setNoLeidas(count);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    load();
    const handleLocalRefresh = () => load();
    window.addEventListener('notificacion:updated', handleLocalRefresh);
    return () => window.removeEventListener('notificacion:updated', handleLocalRefresh);
  }, [load]);

  // Escuchar eventos de socket para actualizar notificaciones en tiempo real
  useEffect(() => {
    if (!socketConnected) return;

    const handleNuevaNotificacion = () => {
      load();
    };

    // Cuando una reserva ligada pasa a "Seguimiento" o cuando se elimina
    // un "evento asignado" (lead en Posibles Ventas), el backend borra
    // la notificación de "posible_venta" correspondiente y emite un evento
    // `entity:changed`. Refrescamos para que la campana y el contador
    // se actualicen al instante sin recargar.
    const handleEntityChanged = (payload) => {
      if (!payload) return;
      const data = payload.data || payload;

      // Caso 1: una reserva ligada pasa a Seguimiento
      //   (cleanupNotificacionesPorSeguimiento en server.cjs:1995)
      if (String(data.estado || '').trim() === 'Seguimiento') {
        load();
        return;
      }

      // Caso 2: se elimina un "evento asignado" / lead de Posibles Ventas
      //   (deletePosibleVenta en posiblesVentasController.js:766).
      //   El backend emite `entity:changed { entity: 'posible_venta', action: 'deleted' }`
      //   y borra las notifs de `posible_venta` / `recordatorio_seguimiento`
      //   asociadas. Refrescamos para que la campana se sincronice.
      if (payload.entity === 'posible_venta' && payload.action === 'deleted') {
        load();
        return;
      }
    };

    const cleanup1 = onEvent('notificacion:created', handleNuevaNotificacion);
    const cleanup2 = onEvent('entity:changed', handleEntityChanged);
    return () => {
      if (typeof cleanup1 === 'function') cleanup1();
      if (typeof cleanup2 === 'function') cleanup2();
    };
  }, [socketConnected, load, onEvent]);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        closeDropdown();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const closeDropdown = () => {
    setAnimatingOut(true);
    timeoutRef.current = setTimeout(() => { setOpen(false); setAnimatingOut(false); }, 200);
  };

  const toggleDropdown = () => {
    if (open) {
      closeDropdown();
    } else {
      setOpen(true);
      load();
    }
  };

  const handleMarkRead = async (id, e) => {
    e.stopPropagation();
    await marcarLeida(id);
    load();
  };

  const handleMarkAllRead = async () => {
    await marcarTodasLeidas();
    load();
  };

  const handleNotifClick = async (n) => {
    // Notificaciones de "Evento asignado" (posible_venta) tienen un comportamiento
    // especial: NO se marcan como leídas con el click (persisten hasta que la
    // reserva ligada tenga Seguimiento). Sólo navegan a la reserva si está
    // enlazada, o al listado de Posibles Ventas si aún no lo está.
    const esPosibleVenta = n.tipo === 'posible_venta';

    if (!esPosibleVenta && !n.leido) {
      // Optimistic update: marcar como leída de inmediato (sólo para los
      // tipos cuyo click sí representa "lectura").
      setNoLeidas((prev) => Math.max(0, prev - 1));
      setNotifs((prev) => prev.map((x) => x.id === n.id ? { ...x, leido: 1 } : x));

      try {
        await marcarLeida(n.id);
      } catch {
        // Si falla, revertir el optimistic update
        setNoLeidas((prev) => prev + 1);
        setNotifs((prev) => prev.map((x) => x.id === n.id ? { ...x, leido: 0 } : x));
      }
    }

    // Si es una notificación de evento asignado → ir directo a la reserva
    // si ya está enlazada; si no, al listado de Posibles Ventas.
    if (esPosibleVenta) {
      const leadId = n.idocupacion || n.posibleVentaId;
      const eventoId = n.eventoId;
      if (eventoId) {
        navigate(`/reserva/${eventoId}`);
      } else if (leadId) {
        navigate(`/posibles-ventas?focus=${leadId}`);
      } else {
        navigate('/posibles-ventas');
      }
    } else if (n.tipo === 'recordatorio_seguimiento') {
      // Mensaje recordatorio del admin/recepción: lleva al lead asignado.
      // Al hacer click se marca como leído (rama `!esPosibleVenta` arriba)
      // y la notif desaparece de la lista de no-leídas.
      const leadId = n.idocupacion || n.posibleVentaId;
      if (leadId) {
        navigate(`/posibles-ventas?focus=${leadId}`);
      } else {
        navigate('/posibles-ventas');
      }
    } else if (n.tipo === 'mencion' && !n.informe_id && n.idocupacion) {
      const params = new URLSearchParams({ highlightEvento: n.idocupacion });
      if (n.comentario_id) params.set('notaId', n.comentario_id);
      navigate(`/kanban?${params.toString()}`);
    } else if ((n.tipo === 'mencion' || n.tipo === 'respuesta') && n.idocupacion) {
      try {
        // Intentar obtener el informe por id_ocupacion
        const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/api/informes/ocupacion/${n.idocupacion}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        
        if (response.ok) {
          const informes = await response.json();
          // El endpoint devuelve un array de informes
          if (Array.isArray(informes) && informes.length > 0) {
            // Usar el primer informe (el más reciente)
            const informe = informes[0];
            // Navegar al informe con el comentario resaltado
            navigate(`/informe/${informe.id}?highlightComentario=${n.comentario_id || ''}`);
          } else {
            // Si no existe informe, navegar al Kanban con la tarjeta resaltada
            navigate(`/kanban?highlightEvento=${n.idocupacion}`);
          }
        } else {
          // Si no existe informe, navegar al Kanban con la tarjeta resaltada
          navigate(`/kanban?highlightEvento=${n.idocupacion}`);
        }
      } catch (error) {
        console.error('Error verificando informe:', error);
        // En caso de error, ir al Kanban
        navigate(`/kanban?highlightEvento=${n.idocupacion}`);
      }
    } else if (n.tipo === 'tarea_asignada' || n.tipo === 'tarea_completada') {
      // Notificaciones de tareas → ir a tareas semanales con fecha exacta, evento y tarea resaltados
      const tareaId = n.comentario_id;
      const tareaFecha = String(n.tarea_fecha || n.fecha_tarea || '').slice(0, 10);
      const q = new URLSearchParams({ viewMode: 'tareas' });
      if (tareaFecha) q.set('fecha', tareaFecha);
      if (n.idocupacion) q.set('highlightEvento', String(n.idocupacion));
      if (tareaId) q.set('highlightTarea', String(tareaId));
      navigate(`/kanban?${q.toString()}`);
    } else if (n.tipo === 'autorizacion_descuento') {
      navigate('/autorizaciones');
    } else if (n.tipo === 'autorizacion_respuesta') {
      navigate(n.idocupacion ? `/reserva/${n.idocupacion}` : '/calendar');
    } else if (n.idocupacion) {
      // Para otros tipos de notificaciones con idocupacion, intentar ir al informe
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/api/informes/ocupacion/${n.idocupacion}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        
        if (response.ok) {
          const informes = await response.json();
          if (Array.isArray(informes) && informes.length > 0) {
            navigate(`/informe/${informes[0].id}`);
          } else {
            navigate(`/kanban?highlightEvento=${n.idocupacion}`);
          }
        } else {
          navigate(`/kanban?highlightEvento=${n.idocupacion}`);
        }
      } catch {
        navigate(`/kanban?highlightEvento=${n.idocupacion}`);
      }
    } else if (n.informe_id) {
      navigate(`/informe/${n.informe_id}`);
    }
    
    closeDropdown();
  };

  const formatTime = (dateStr) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Ahora';
    if (diffMin < 60) return `Hace ${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `Hace ${diffHr}h`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays < 7) return `Hace ${diffDays}d`;
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  };

  const getTypeConfig = (tipo) => TYPE_CONFIG[tipo] || DEFAULT_TYPE;

  return (
    <div ref={ref} className="notif-bell-wrapper">
      <button
        className={`btn-icon notif-bell ${open ? 'notif-bell-active' : ''}`}
        onClick={toggleDropdown}
        title="Notificaciones"
        aria-label="Notificaciones"
      >
        <IconBell size={18} />
        {noLeidas > 0 && (
          <span className="notif-badge" key={noLeidas}>
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      {open && (
        <div className={`notif-dropdown ${animatingOut ? 'notif-dropdown-exit' : ''}`}>
          <div className="notif-dropdown-header">
            <div className="notif-dropdown-title">
              <IconBell size={16} />
              Notificaciones
              {noLeidas > 0 && <span className="notif-header-count">{noLeidas}</span>}
            </div>
            {noLeidas > 0 && (
              <button className="btn-ghost btn-sm" onClick={handleMarkAllRead}>
                <IconCheckCircle size={13} /> Leer todas
              </button>
            )}
          </div>

          <div className="notif-dropdown-body">
            {notifs.length === 0 ? (
              <div className="notif-empty-state">
                <div className="notif-empty-icon">
                  <IconBell size={32} />
                </div>
                <p className="notif-empty-title">Sin notificaciones</p>
                <p className="notif-empty-desc">No tienes notificaciones nuevas. Te avisaremos cuando haya novedades.</p>
              </div>
            ) : (
              <>
                {notifs.map((n) => {
                  const cfg = getTypeConfig(n.tipo);
                  const IconType = cfg.icon;
                  return (
                    <div
                      key={n.id}
                      className={`notif-item ${n.leido ? '' : 'notif-item-unread'}`}
                      onClick={() => handleNotifClick(n)}
                    >
                      <div className="notif-item-icon" style={{ background: cfg.bg, color: cfg.color }}>
                        <IconType size={16} />
                      </div>
                      <div className="notif-item-content">
                        <div className="notif-item-title">
                          {n.titulo}
                          <span className="notif-type-badge" style={{ background: cfg.bg, color: cfg.color }}>
                            {cfg.label}
                          </span>
                        </div>
                        <div className="notif-item-msg">{n.mensaje}</div>
                        {n.tipo === 'posible_venta' && (
                          <div
                            className="notif-item-hint"
                            title="Esta notificación se quita automáticamente cuando la reserva pasa a Seguimiento."
                            style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px', fontStyle: 'italic' }}
                          >
                            Visible hasta que la reserva tenga Seguimiento
                          </div>
                        )}
                        <div className="notif-item-footer">
                          <span className="notif-item-time">{formatTime(n.fecha_creacion)}</span>
                          {!n.leido && (
                            <button
                              className="notif-mark-read"
                              onClick={(e) => handleMarkRead(n.id, e)}
                              title="Marcar como leída"
                            >
                              <IconEye size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                      {!n.leido && <span className="notif-dot pulse" />}
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {notifs.length > 0 && (
            <div className="notif-dropdown-footer">
              <span className="notif-footer-text">
                {noLeidas > 0
                  ? `${noLeidas} notificaciones sin leer`
                  : 'Todas las notificaciones están leídas'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
