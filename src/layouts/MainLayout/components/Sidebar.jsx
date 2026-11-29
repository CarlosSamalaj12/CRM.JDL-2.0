import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSocket } from '../../../modules/informes/context/SocketContext';
import authService from '../../../services/authService';
import reminderService from '../../../services/reminderService';
import { loadState } from '../../../services/stateService';
import { STATUS_META } from '../../../modules/calendar/constants';
import VersionFooter from '../../../components/VersionFooter';

const NOTIF_API = import.meta.env.VITE_API_URL || '';

function renderNotifTypeIcon(tipo) {
  const common = {
    width: 15,
    height: 15,
    viewBox: '0 0 24 24',
    fill: 'none',
    strokeWidth: 2.1,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: { flexShrink: 0, marginTop: '2px' },
  };
  if (tipo === 'tarea_asignada') {
    return (
      <svg {...common} stroke="#d97706">
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <polyline points="9 14 11 16 15 12" />
      </svg>
    );
  }
  if (tipo === 'tarea_completada') {
    return (
      <svg {...common} stroke="#16a34a">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    );
  }
  if (tipo === 'mencion') {
    return (
      <svg {...common} stroke="#8b5cf6">
        <circle cx="12" cy="12" r="4" />
        <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94" />
      </svg>
    );
  }
  if (tipo === 'respuesta') {
    return (
      <svg {...common} stroke="#06b6d4">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    );
  }
  if (tipo === 'posible_venta') {
    return (
      <svg {...common} stroke="#14b8a6">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>
    );
  }
  if (tipo === 'autorizacion_descuento') {
    return (
      <svg {...common} stroke="#d97706">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
    );
  }
  if (tipo === 'autorizacion_respuesta') {
    return (
      <svg {...common} stroke="#059669">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
    );
  }
  return (
    <svg {...common} stroke="#64748b">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export default function Sidebar({ events: propsEvents, reminders: propsRemindersProp }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMobileReminderOpen, setIsMobileReminderOpen] = useState(false);
  const [isMobileMencionOpen, setIsMobileMencionOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  useEffect(() => {
    const handleOpenDrawer = () => setIsMobileOpen(true);
    window.addEventListener('open-mobile-drawer', handleOpenDrawer);
    return () => window.removeEventListener('open-mobile-drawer', handleOpenDrawer);
  }, []);

  // Auto-ocultar el botón flotante de menú al scrollear
  const [fabVisible, setFabVisible] = useState(true);
  const lastScrollY = useRef(0);
  const hideTimerRef = useRef(null);

  useEffect(() => {
    const target = document.scrollingElement || document.documentElement;
    const handler = () => {
      const y = window.scrollY || target.scrollTop || 0;
      const delta = y - lastScrollY.current;
      lastScrollY.current = y;
      if (y < 8) { setFabVisible(true); return; }
      if (delta > 8) setFabVisible(false);
      else if (delta < -8) setFabVisible(true);
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => setFabVisible(true), 2200);
    };
    window.addEventListener('scroll', handler, { passive: true });
    return () => {
      window.removeEventListener('scroll', handler);
      clearTimeout(hideTimerRef.current);
    };
  }, []);

  const user = authService.getCurrentUser() || {
    name: 'Invitado',
    avatarDataUrl: 'https://ui-avatars.com/api/?name=Guest&background=cbd5e1&color=64748b',
    role: 'vendedor'
  };
  const userRole = String(user.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin';
  const isCrmUser = userRole !== 'eventos' && userRole !== 'coordinador';
  const canAuthorizeDiscount = user.canAuthorizeDiscount === true || isAdmin;

  const handleLogout = () => {
    authService.clearSession();
    navigate('/login');
  };

  const [dismissedIds, setDismissedIds] = useState(new Set());
  const [reminderOffset, setReminderOffset] = useState(0);

  useEffect(() => {
    const fetchOffset = async () => {
      try {
        const state = await loadState();
        setReminderOffset(Number(state.appointmentReminderOffset || 0));
      } catch (err) {
        console.error(err);
      }
    };
    fetchOffset();

    const handleStateUpdated = () => {
      fetchOffset();
    };
    window.addEventListener('state-updated', handleStateUpdated);
    return () => {
      window.removeEventListener('state-updated', handleStateUpdated);
    };
  }, []);

  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [notifCount, setNotifCount] = useState(0);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef(null);
  const { connected: socketConnected, onEvent } = useSocket();

  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const formatNotificationDate = (dateVal) => {
    if (!dateVal) return '';
    let d = dateVal;
    if (typeof d === 'string') {
      d = d.replace(' ', 'T');
      if (!d.endsWith('Z') && !d.includes('+') && !d.includes('-')) {
        d = d + 'Z';
      }
    }
    try {
      const dateObj = new Date(d);
      if (isNaN(dateObj.getTime())) return '';
      return dateObj.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const fetchNotifCount = useCallback(async () => {
    try {
      const res = await fetch(`${NOTIF_API}/api/notificaciones/no-leidas`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setNotifCount(data.count || 0);
      }
    } catch {}
  }, []);

  const fetchNotifs = useCallback(async () => {
    try {
      const res = await fetch(`${NOTIF_API}/api/notificaciones?solo_no_leidas=true`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setNotifs(data);
        setNotifCount(data.length);
      }
    } catch {}
  }, []);

  const [pendingDiscountCount, setPendingDiscountCount] = useState(0);

  const fetchPendingDiscountCount = useCallback(async () => {
    if (!canAuthorizeDiscount) return;
    try {
      const res = await fetch(`${NOTIF_API}/api/discount-auth/conteo-pendientes${user?.id ? `?userId=${encodeURIComponent(user.id)}` : ''}`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setPendingDiscountCount(Number(data.count || 0));
      }
    } catch {}
  }, [canAuthorizeDiscount, user?.id]);

  useEffect(() => {
    if (!canAuthorizeDiscount) return;
    fetchPendingDiscountCount();
    const interval = setInterval(fetchPendingDiscountCount, 30000);
    const handleCountUpdated = () => fetchPendingDiscountCount();
    window.addEventListener('discount-auth:count-updated', handleCountUpdated);
    return () => {
      clearInterval(interval);
      window.removeEventListener('discount-auth:count-updated', handleCountUpdated);
    };
  }, [canAuthorizeDiscount, fetchPendingDiscountCount]);

  useEffect(() => {
    if (!socketConnected || !canAuthorizeDiscount) return;
    const unsubDiscountReq = onEvent('discount-auth-request', () => {
      fetchPendingDiscountCount();
    });
    const unsubDiscountRes = onEvent('discount-auth-response', () => {
      fetchPendingDiscountCount();
    });
    const unsubDiscountCanceled = onEvent('discount-auth-canceled', () => {
      fetchPendingDiscountCount();
    });
    return () => {
      if (typeof unsubDiscountReq === 'function') unsubDiscountReq();
      if (typeof unsubDiscountRes === 'function') unsubDiscountRes();
      if (typeof unsubDiscountCanceled === 'function') unsubDiscountCanceled();
    };
  }, [socketConnected, canAuthorizeDiscount, onEvent, fetchPendingDiscountCount]);

  useEffect(() => {
    fetchNotifCount();
    const interval = setInterval(fetchNotifCount, 30000);
    return () => clearInterval(interval);
  }, [fetchNotifCount]);

  useEffect(() => {
    const handleNotifUpdated = () => {
      fetchNotifCount();
      if (isNotifOpen) fetchNotifs();
    };
    window.addEventListener('notificacion:updated', handleNotifUpdated);
    if (!socketConnected) {
      return () => window.removeEventListener('notificacion:updated', handleNotifUpdated);
    }
    const unsubscribeNotif = onEvent('notificacion:created', () => {
      fetchNotifCount();
      if (isNotifOpen) fetchNotifs();
    });
    const unsubscribeNotifUpdated = onEvent('notificacion:updated', handleNotifUpdated);
    const unsubscribeStatus = onEvent('entity:changed', handleNotifUpdated);
    return () => {
      window.removeEventListener('notificacion:updated', handleNotifUpdated);
      if (unsubscribeNotif) unsubscribeNotif();
      if (unsubscribeNotifUpdated) unsubscribeNotifUpdated();
      if (unsubscribeStatus) unsubscribeStatus();
    };
  }, [socketConnected, onEvent, isNotifOpen, fetchNotifCount, fetchNotifs]);

  useEffect(() => {
    function handleClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
    }
    if (isNotifOpen) {
      document.addEventListener('mousedown', handleClick);
    }
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isNotifOpen]);

  const handleNotifClick = async (n) => {
    setIsNotifOpen(false);
    const esPosibleVenta = n.tipo === 'posible_venta';
    if (!esPosibleVenta) {
      try {
        await fetch(`${NOTIF_API}/api/notificaciones/${n.id}/leer`, { method: 'PATCH', headers: getAuthHeaders() });
        setNotifCount(prev => Math.max(0, prev - 1));
        setNotifs(prev => prev.filter(x => x.id !== n.id));
      } catch {}
    }

    // Si es una mención sin informe_id, viene de una nota de kanban → ir a kanban con la nota
    if (n.tipo === 'mencion' && !n.informe_id && n.idocupacion) {
      const params = new URLSearchParams({ highlightEvento: n.idocupacion });
      if (n.comentario_id) params.set('notaId', n.comentario_id);
      navigate(`/kanban?${params.toString()}`);
    } else if ((n.tipo === 'mencion' || n.tipo === 'respuesta') && n.idocupacion) {
      // Intentar navegar al informe con el comentario resaltado
      try {
        const response = await fetch(`${NOTIF_API}/api/informes/ocupacion/${n.idocupacion}`, {
          headers: getAuthHeaders()
        });
        if (response.ok) {
          const informes = await response.json();
          if (Array.isArray(informes) && informes.length > 0) {
            const informe = informes[0];
            navigate(`/informe/${informe.id}?highlightComentario=${n.comentario_id || ''}`);
          } else {
            navigate(`/kanban?highlightEvento=${n.idocupacion}`);
          }
        } else {
          navigate(`/kanban?highlightEvento=${n.idocupacion}`);
        }
      } catch {
        navigate(`/kanban?highlightEvento=${n.idocupacion}`);
      }
    } else if (n.tipo === 'tarea_asignada' || n.tipo === 'tarea_completada') {
      const tareaId = n.comentario_id;
      const tareaFecha = String(n.tarea_fecha || n.fecha_tarea || '').slice(0, 10);
      const q = new URLSearchParams({ viewMode: 'tareas' });
      if (tareaFecha) q.set('fecha', tareaFecha);
      if (n.idocupacion) q.set('highlightEvento', String(n.idocupacion));
      if (tareaId) q.set('highlightTarea', String(tareaId));
      navigate(`/kanban?${q.toString()}`);
    } else if (n.tipo === 'posible_venta') {
      // Si la reserva ligada ya existe, ir directo; si no, al listado
      // de Posibles Ventas con la card resaltada.
      const leadId = n.idocupacion || n.posibleVentaId;
      if (n.eventoId) {
        navigate(`/reserva/${n.eventoId}`);
      } else if (leadId) {
        navigate(`/posibles-ventas?focus=${leadId}`);
      } else {
        navigate('/posibles-ventas');
      }
    } else if (n.tipo === 'recordatorio_seguimiento') {
      // Mensaje recordatorio del admin/recepción: lleva al lead.
      // Al hacer click se marca como leído (rama `!esPosibleVenta` arriba)
      // y la notif desaparece de la lista de no-leídas.
      const leadId = n.idocupacion || n.posibleVentaId;
      if (leadId) {
        navigate(`/posibles-ventas?focus=${leadId}`);
      } else {
        navigate('/posibles-ventas');
      }
    } else if (n.tipo === 'autorizacion_descuento') {
      navigate('/autorizaciones');
    } else if (n.tipo === 'autorizacion_respuesta') {
      navigate(n.idocupacion ? `/reserva/${n.idocupacion}` : '/calendar');
    } else if (n.idocupacion) {
      navigate(`/kanban?highlightEvento=${n.idocupacion}`);
    } else if (n.informe_id) {
      navigate(`/informe/${n.informe_id}`);
    }
  };

  const reminders = useMemo(() => {
    const allRems = propsRemindersProp || {};
    const allEvents = propsEvents || [];
    const currentUser = authService.getCurrentUser();
    const now = new Date();

    const flat = [];
    Object.entries(allRems).forEach(([eventId, evRems]) => {
      const event = allEvents.find(e => e.id === eventId) || {};
      evRems.forEach(r => {
        const creatorId = r.createdBy || r.createdByUserId;
        const isMine = !creatorId || creatorId === currentUser?.id;
        if (!isMine) return;
        if (r.finalizado) return;
        if (dismissedIds.has(r.id)) return;

        const reminderDateTime = new Date(`${r.date}T${r.time}:00`);
        
        if (reminderOffset > 0) {
          const diffMinutes = (reminderDateTime.getTime() - now.getTime()) / (1000 * 60);
          if (diffMinutes < 0 || diffMinutes > reminderOffset) return;
        } else {
          if (reminderDateTime < now) return;
        }

        flat.push({ 
          ...r, 
          eventId,
          eventName: event.name || event.title || eventId,
          eventStatus: event.status || 'Desconocido',
          eventSalon: event.salon || 'Sin asignar'
        });
      });
    });
    
    flat.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.time}:00`);
      const dateB = new Date(`${b.date}T${b.time}:00`);
      return dateA - dateB;
    });

    return flat;
  }, [propsRemindersProp, propsEvents, reminderOffset, dismissedIds]);

  const getStatusColor = (status) => {
    return STATUS_META[status]?.color || '#cbd5e1';
  };

  const handleDismissReminder = async (e, eventId, reminderId) => {
    e.stopPropagation();
    try {
      await reminderService.markAsFinalizado(eventId, reminderId);
      setDismissedIds(prev => new Set([...prev, reminderId]));
    } catch (err) {
      console.error('Error al marcar recordatorio como finalizado', err);
    }
  };

  const toggleReminderPanel = () => {
    setIsReminderOpen(!isReminderOpen);
  };

  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsReminderOpen(false);
      }
    }
    if (isReminderOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isReminderOpen]);


  const isCalendar = location.pathname === '/calendar' || location.pathname === '/nueva-reserva' || location.pathname.startsWith('/reserva/');

  return (
    <>
      {/* Botón de Hamburguesa Flotante en Móvil (oculto en calendario porque tiene su propio header) */}
      {!isCalendar && (
        <button 
          className={`mobile-hamburger-btn${fabVisible ? ' fab-visible' : ' fab-hidden'}`}
          onClick={() => setIsMobileOpen(true)}
          aria-label="Abrir menú"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
      )}

      {/* Cajón de Navegación (Drawer) en Móvil */}
      {isMobileOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setIsMobileOpen(false)}>
          <div className="mobile-drawer-content" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-drawer-header">
              <div className="drawer-logo-wrap">
                <div className="drawer-logo-badge">
                  <img src="/Oficial_JDL_blanco.png" alt="Logo" className="drawer-logo-img" />
                </div>
                <span className="drawer-logo-text">Jardines EMS</span>
              </div>
            </div>

            <nav className="mobile-drawer-nav">
              {isCrmUser && (
                <>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/customers' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/customers'); }}
                  >
                    <span className="material-symbols-outlined">group</span>
                    <span>Clientes potenciales</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/posibles-ventas' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/posibles-ventas'); }}
                  >
                    <span className="material-symbols-outlined">handshake</span>
                    <span>Eventos Asignados</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/calendar' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/calendar'); }}
                  >
                    <span className="material-symbols-outlined">calendar_month</span>
                    <span>Calendario</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/search' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/search'); }}
                  >
                    <span className="material-symbols-outlined">search</span>
                    <span>Buscar evento</span>
                  </button>
                  <button 
                    className={`drawer-nav-item ${location.pathname === '/reports' ? 'isActive' : ''}`} 
                    onClick={() => { setIsMobileOpen(false); navigate('/reports'); }}
                  >
                    <span className="material-symbols-outlined">analytics</span>
                    <span>Reportes</span>
                  </button>
                </>
              )}
              <button 
                className={`drawer-nav-item ${location.pathname === '/kanban' ? 'isActive' : ''}`} 
                onClick={() => { setIsMobileOpen(false); navigate('/kanban'); }}
              >
                <span className="material-symbols-outlined">grid_view</span>
                <span>Tablero Ocupación</span>
              </button>

              <button 
                className={`drawer-nav-item ${location.pathname === '/habitaciones' ? 'isActive' : ''}`} 
                onClick={() => { setIsMobileOpen(false); navigate('/habitaciones'); }}
              >
                <span className="material-symbols-outlined">bed</span>
                <span>Ingreso de Habitaciones</span>
              </button>

              <a 
                className="drawer-nav-item" 
                href="http://pms.appjardinesdellago.tech" 
                target="_blank" 
                rel="noopener noreferrer" 
                onClick={() => setIsMobileOpen(false)} 
                title="Abrir Iqware Online (PMS)" 
                style={{ textDecoration: 'none' }} 
              >
                <span className="material-symbols-outlined">domain</span>
                <span>Iqware Online</span>
              </a>

              {isAdmin && (
                <button 
                  className={`drawer-nav-item ${location.pathname === '/settings' ? 'isActive' : ''}`} 
                  onClick={() => { setIsMobileOpen(false); navigate('/settings'); }}
                >
                  <span className="material-symbols-outlined">settings</span>
                  <span>Configuraciones</span>
                </button>
              )}

              {canAuthorizeDiscount && (
                <button 
                  className={`drawer-nav-item ${location.pathname === '/autorizaciones' ? 'isActive' : ''}`} 
                  onClick={() => { setIsMobileOpen(false); navigate('/autorizaciones'); }}
                >
                  <span className="material-symbols-outlined">verified_user</span>
                  <span>Autorizaciones</span>
                  {pendingDiscountCount > 0 && (
                    <b className="lum-sideBadge">
                      {pendingDiscountCount}
                    </b>
                  )}
                </button>
              )}
            </nav>

            <div className="mobile-drawer-profile">
              <div className="profile-info">
                <img src={user.avatarDataUrl || user.avatar} alt="User avatar" className="profile-avatar" />
                <div className="profile-text">
                  <span className="profile-name">{user.name}</span>
                  <span className="profile-role">
                    {userRole === 'admin' ? 'Administrador' : ['recepcionista', 'frontoffice', 'front_office'].includes(userRole) ? 'Recepcionista' : userRole === 'eventos' ? 'Eventos' : userRole === 'coordinador' ? 'Coordinador' : 'Vendedor'}
                  </span>
                </div>
              </div>

              <div className="mobile-drawer-reminders">
                <button 
                  className="reminders-toggle-btn"
                  onClick={async () => {
                    if (!isMobileMencionOpen) await fetchNotifs();
                    setIsMobileMencionOpen(!isMobileMencionOpen);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className={`material-symbols-outlined ${notifCount > 0 ? 'bell-animated' : ''}`} style={{ color: notifCount > 0 ? '#a78bfa' : '#cbd5e1' }}>alternate_email</span>
                    <span style={{ color: '#cbd5e1' }}>Menciones</span>
                    {notifCount > 0 && <span className="drawer-notification-count" style={{ background: '#8b5cf6' }}>{notifCount}</span>}
                  </div>
                  <span className="material-symbols-outlined">
                    {isMobileMencionOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>
                
                {isMobileMencionOpen && (
                  <div className="drawer-reminders-list">
                    {notifs.length === 0 ? (
                      <div className="drawer-no-reminders">Sin menciones nuevas</div>
                    ) : (
                      notifs.map((n, i) => (
                        <div key={n.id || i} className="drawer-reminder-card" onClick={() => { setIsMobileOpen(false); handleNotifClick(n); }}>
                          <div className="reminder-card-main">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {renderNotifTypeIcon(n.tipo)}
                              <strong className="reminder-card-title">{n.titulo || 'Notificación'}</strong>
                            </div>
                          </div>
                          {n.mensaje && <div className="reminder-card-sub" style={{ marginLeft: '28px' }}>{n.mensaje}</div>}
                          <div className="reminder-card-sub" style={{ marginLeft: '28px', fontSize: '9px', color: '#64748b' }}>
                            {formatNotificationDate(n.fecha_creacion)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                <div style={{ height: '8px' }} />

                <button 
                  className="reminders-toggle-btn"
                  onClick={() => setIsMobileReminderOpen(!isMobileReminderOpen)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className={`material-symbols-outlined ${reminders.length > 0 ? 'bell-animated' : ''}`}>notifications</span>
                    <span style={{ color: '#cbd5e1' }}>Recordatorios</span>
                    {reminders.length > 0 && <span className="drawer-notification-count">{reminders.length}</span>}
                  </div>
                  <span className="material-symbols-outlined">
                    {isMobileReminderOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>
                
                {isMobileReminderOpen && (
                  <div className="drawer-reminders-list">
                    {reminders.map((r, idx) => (
                      <div 
                        key={idx} 
                        className="drawer-reminder-card"
                        onClick={() => {
                          setIsMobileOpen(false);
                          navigate(`/reserva/${r.eventId}`);
                        }}
                      >
                        <div className="reminder-card-main">
                          <strong className="reminder-card-title">{r.eventName}</strong>
                          <button 
                            className="reminder-card-check"
                            onClick={(e) => handleDismissReminder(e, r.eventId, r.id)}
                            title="Marcar como finalizado"
                          >
                            <span className="material-symbols-outlined">check_circle</span>
                          </button>
                        </div>
                        <div className="reminder-card-sub">
                          <span>🕒 {r.date} {r.time}</span>
                          {r.eventSalon && <span> • 📍 {r.eventSalon}</span>}
                        </div>
                      </div>
                    ))}
                    {reminders.length === 0 && (
                      <div className="drawer-no-reminders">No tienes citas pendientes</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {isSupportOpen && (
              <div className="qp-support-modal-backdrop" onClick={() => setIsSupportOpen(false)}>
                <div className="qp-support-modal" onClick={e => e.stopPropagation()}>
                  <div className="qp-support-modal-header">
                    <span className="material-symbols-outlined">support_agent</span>
                    <span>Soporte Técnico</span>
                    <button className="qp-support-modal-close" onClick={() => setIsSupportOpen(false)}>
                      <span className="material-symbols-outlined">close</span>
                    </button>
                  </div>
                  <div className="qp-support-modal-body">
                    <div className="qp-support-contact">
                      <img src="https://ui-avatars.com/api/?name=Sistemas+Hoteles&background=14b8a6&color=fff&size=40" alt="SH" className="qp-support-avatar" />
                      <div className="qp-support-info">
                        <span className="qp-support-name">Sistemas Hoteles</span>
                        <a href="mailto:sistemashotel@jardinesdellago.com" className="qp-support-email">
                          <span className="material-symbols-outlined">mail</span>
                          sistemashotel@jardinesdellago.com
                        </a>
                        <a href="tel:+50255178100" className="qp-support-phone">
                          <span className="material-symbols-outlined">call</span>
                          +502 5517 8100
                        </a>
                      </div>
                    </div>
                    <div className="qp-support-divider" />
                    <div className="qp-support-contact">
                      <img src="https://ui-avatars.com/api/?name=Sistemas+JDL&background=14b8a6&color=fff&size=40" alt="SJ" className="qp-support-avatar" />
                      <div className="qp-support-info">
                        <span className="qp-support-name">Sistemas JDL</span>
                        <a href="mailto:sistema@jardinesdellago.com" className="qp-support-email">
                          <span className="material-symbols-outlined">mail</span>
                          sistema@jardinesdellago.com
                        </a>
                        <a href="tel:+50254140195" className="qp-support-phone">
                          <span className="material-symbols-outlined">call</span>
                          +502 54140195
                        </a>
                      </div>
                    </div>
                    <div className="qp-support-hours">
                      <span className="material-symbols-outlined">schedule</span>
                      Lun-Sáb 8:00-18:00
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div className="mobile-drawer-footer" style={{ flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                <button className="drawer-footer-btn" onClick={() => setIsSupportOpen(true)}>
                  <span className="material-symbols-outlined">support_agent</span>
                  <span>Soporte</span>
                </button>
                <button className="drawer-footer-btn danger" onClick={handleLogout}>
                  <span className="material-symbols-outlined">logout</span>
                  <span>Cerrar sesión</span>
                </button>
              </div>
              <VersionFooter variant="dark" style={{ padding: '2px 0', marginTop: '4px' }} />
            </div>
          </div>
        </div>
      )}

      <aside className="lum-sidebar" aria-label="Menu principal" style={{ containerType: 'inline-size', position: 'relative', zIndex: 100 }}>
        <style>{`
          /* Definimos el contenedor para usar Container Queries */
          .lum-sidebar {
            container-type: inline-size;
            container-name: sidebar;
            padding-bottom: 12px !important;
          }

          .lum-sidebar .lum-sideFooter {
            gap: 6px !important;
            padding-top: 8px;
            border-top: 1px solid rgba(255, 255, 255, 0.07);
          }

          .lum-sideFooterActions {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
            width: 100%;
          }

          body:not(.informes-theme) #appShell.lum-calendar .lum-sidebar .lum-footerBtn,
          .lum-sidebar .lum-footerBtn {
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 6px !important;
            height: 34px !important;
            min-height: 34px !important;
            padding: 0 8px !important;
            border-radius: 8px !important;
            border: 1px solid rgba(255, 255, 255, 0.1) !important;
            background: transparent !important;
            background-color: transparent !important;
            color: #cbd5e1 !important;
            font-size: 12px !important;
            font-weight: 600 !important;
            box-shadow: none !important;
            cursor: pointer !important;
            transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease !important;
            white-space: nowrap !important;
            overflow: hidden !important;
          }

          .lum-sidebar .lum-footerBtn .material-symbols-outlined {
            font-size: 17px !important;
            line-height: 1 !important;
            flex-shrink: 0 !important;
          }

          body:not(.informes-theme) #appShell.lum-calendar .lum-sidebar .lum-footerBtn:hover,
          body:not(.informes-theme) #appShell.lum-calendar .lum-sidebar .lum-footerBtn.isActive,
          .lum-sidebar .lum-footerBtn:hover,
          .lum-sidebar .lum-footerBtn.isActive {
            background: rgba(255, 255, 255, 0.08) !important;
            color: #ffffff !important;
            border-color: rgba(255, 255, 255, 0.2) !important;
          }

          body:not(.informes-theme) #appShell.lum-calendar .lum-sidebar .lum-footerBtn.exit-btn:hover,
          .lum-sidebar .lum-footerBtn.exit-btn:hover {
            background: rgba(239, 68, 68, 0.16) !important;
            color: #fca5a5 !important;
            border-color: rgba(239, 68, 68, 0.35) !important;
          }

          @container sidebar (max-width: 180px) {
            .lum-sideFooterActions {
              grid-template-columns: 1fr;
            }
            .lum-footerBtn span:not(.material-symbols-outlined) {
              display: none;
            }
          }

          /* Scroll independiente solo en la lista de navegación para no cortar el footer ni mover el calendario */
          .lum-sidebar .lum-sidebarBrand,
          .lum-sidebar .lum-sideCta,
          .lum-sidebar .sideUserProfile,
          .lum-sidebar .lum-sideFooter {
            flex-shrink: 0;
          }

          .lum-sidebar .lum-sideNav {
            flex: 1 1 auto;
            min-height: 0;
            overflow-y: auto;
            overflow-x: hidden;
            overscroll-behavior: contain;
            scrollbar-width: none;
            -ms-overflow-style: none;
          }

          .lum-sidebar .lum-sideNav .lum-sideItem {
            flex-shrink: 0;
          }

          .lum-sidebar .lum-sideNav::-webkit-scrollbar {
            display: none;
            width: 0;
            height: 0;
          }

          .sideUserProfile {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            padding: 14px 14px 12px 14px;
            background: rgba(0,0,0,0.15);
            border-top: 1px solid rgba(255,255,255,0.05);
            margin-top: auto;
          }

          .sideUserName {
            color: #f8fafc;
            font-size: 13px;
            font-weight: 700;
            word-break: break-word;
            line-height: 1.4;
            width: 100%;
            margin-bottom: 8px;
          }

          .sideUserBottomRow {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            gap: 12px;
          }

          .sideUserLabel {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 3px;
          }

          /* LOGICA: Solo cuando el NAVBAR mismo se haga delgado (< 180px por ejemplo) */
          @container sidebar (max-width: 180px) {
            .sideUserProfile {
              padding: 16px 0;
              align-items: center;
              gap: 12px;
            }
            .sideUserName {
              display: none !important;
            }
            .sideUserLabel span {
              display: none !important;
            }
            .sideUserBottomRow {
              flex-direction: column;
              gap: 12px;
              justify-content: center;
            }
          }

          @keyframes bellRing {
            0%, 85%, 100% { transform: rotate(0); }
            88% { transform: rotate(15deg); }
            91% { transform: rotate(-15deg); }
            94% { transform: rotate(10deg); }
            97% { transform: rotate(-10deg); }
          }
          .bell-animated {
            animation: bellRing 4s ease-in-out infinite;
            transform-origin: top center;
            display: inline-block;
          }
          
          .reminder-item {
            padding: 12px;
            margin-bottom: 8px;
            background: #ffffff;
            border-radius: 8px;
            border: 1px solid #e2e8f0;
            box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
            cursor: pointer;
            transition: all 0.2s;
          }
          .reminder-item:hover {
            background: #f8fafc;
            border-color: #cbd5e1;
            transform: translateY(-1px);
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
          }

          /* Estilos para el menú Hamburguesa Flotante y el Drawer en Móvil */
          .mobile-hamburger-btn {
            display: none;
            position: fixed;
            bottom: 16px;
            left: 16px;
            width: 44px;
            height: 44px;
            border-radius: 50%;
            background: rgba(20, 184, 166, 0.86) !important;
            color: #ffffff !important;
            border: none !important;
            box-shadow: 0 3px 10px rgba(20, 184, 166, 0.28) !important;
            z-index: 10001;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            padding: 0 !important;
            transition: transform 0.25s ease, opacity 0.25s ease, background 0.2s ease, box-shadow 0.2s ease;
          }
          /* Estado discreto: semi-transparente en reposo */
          .mobile-hamburger-btn.fab-visible {
            opacity: 0.62;
          }
          .mobile-hamburger-btn.fab-visible:hover,
          .mobile-hamburger-btn.fab-visible:active {
            opacity: 1;
            background: rgba(20, 184, 166, 1) !important;
            box-shadow: 0 4px 14px rgba(20, 184, 166, 0.42) !important;
          }
          /* Auto-ocultar: se desliza y atenúa al scrollear */
          .mobile-hamburger-btn.fab-hidden {
            opacity: 0 !important;
            transform: translateY(16px) scale(0.85) !important;
            pointer-events: none !important;
          }
          .mobile-hamburger-btn:active {
            transform: scale(0.92);
          }
          .mobile-hamburger-btn span {
            font-size: 22px;
            color: #ffffff !important;
          }

          .mobile-drawer-backdrop {
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.5);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            z-index: 20000;
            display: flex;
            justify-content: flex-start;
          }

          .mobile-drawer-content {
            width: 256px;
            height: 100%;
            background: #0b1c30;
            box-shadow: 4px 0 25px rgba(0, 0, 0, 0.3);
            display: flex;
            flex-direction: column;
            padding: 20px 16px;
            gap: 10px;
            overflow-y: auto;
            animation: slideInLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1) forwards;
          }

          @keyframes slideInLeft {
            from { transform: translateX(-100%); }
            to { transform: translateX(0); }
          }

          .mobile-drawer-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 14px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          }
          .drawer-logo-wrap {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .drawer-logo-badge {
            width: 34px;
            height: 34px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.22);
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            flex-shrink: 0;
          }
          .drawer-logo-img {
            width: 24px;
            height: 24px;
            object-fit: contain;
          }
          .drawer-logo-text {
            color: #ffffff;
            font-size: 16px;
            font-weight: 800;
          }

          .mobile-drawer-nav {
            display: flex;
            flex-direction: column;
            gap: 3px;
          }
          .drawer-nav-item {
            display: flex !important;
            align-items: center !important;
            justify-content: flex-start !important;
            gap: 12px !important;
            width: 100% !important;
            padding: 8px 12px !important;
            background: transparent !important;
            border: none !important;
            color: #cbd5e1 !important;
            font-size: 14px !important;
            font-weight: 700 !important;
            border-radius: 8px !important;
            cursor: pointer !important;
            text-align: left !important;
            transition: all 0.15s ease-in-out;
            box-shadow: none !important;
            outline: none !important;
            white-space: nowrap !important;
            overflow: visible !important;
            margin: 0 !important;
          }
          .drawer-nav-item span.material-symbols-outlined {
            width: 24px;
            min-width: 24px;
            font-size: 22px;
            line-height: 1;
            color: #94a3b8 !important;
            flex-shrink: 0;
            flex: 0 0 24px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          .drawer-nav-item span:last-child {
            flex: 1;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            text-align: left !important;
          }
          .drawer-nav-item:hover, .drawer-nav-item.isActive {
            background: rgba(56, 189, 248, 0.08) !important;
            color: #38bdf8 !important;
          }
          .drawer-nav-item:hover span.material-symbols-outlined, .drawer-nav-item.isActive span.material-symbols-outlined {
            color: #38bdf8 !important;
          }

          .mobile-drawer-profile {
            margin-top: auto;
            padding: 14px 12px;
            background: rgba(0, 0, 0, 0.2);
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.05);
            display: flex;
            flex-direction: column;
            gap: 12px;
          }
          .profile-info {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .profile-avatar {
            width: 36px;
            height: 36px;
            border-radius: 50%;
            border: 1px solid #14b8a6;
          }
          .profile-text {
            display: flex;
            flex-direction: column;
          }
          .profile-name {
            color: #f8fafc;
            font-size: 13.5px;
            font-weight: 700;
          }
          .profile-role {
            color: #94a3b8;
            font-size: 10.5px;
          }

          .reminders-toggle-btn {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            background: transparent !important;
            border: none !important;
            color: #94a3b8 !important;
            font-size: 12.5px;
            font-weight: 700;
            cursor: pointer;
            padding: 4px 0;
            box-shadow: none !important;
            outline: none !important;
          }
          .drawer-notification-count {
            background: #ef4444;
            color: #ffffff;
            font-size: 9px;
            padding: 2px 7px;
            border-radius: 999px;
            font-weight: 900;
          }
          .drawer-reminders-list {
            margin-top: 8px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            max-height: 200px;
            overflow-y: auto;
            padding-right: 2px;
          }
          .drawer-reminder-card {
            padding: 10px;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.07);
            border-radius: 8px;
            display: flex;
            flex-direction: column;
            gap: 6px;
            cursor: pointer;
          }
          .reminder-card-main {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 8px;
          }
          .reminder-card-title {
            color: #f1f5f9;
            font-size: 12.5px;
            font-weight: 700;
            word-break: break-word;
          }
          .reminder-card-check {
            background: transparent !important;
            border: none !important;
            color: #10b981 !important;
            cursor: pointer;
            padding: 2px;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: none !important;
            outline: none !important;
          }
          .reminder-card-check span {
            font-size: 18px;
            color: #10b981 !important;
          }
          .reminder-card-sub {
            font-size: 10.5px;
            color: #94a3b8;
          }
          .drawer-no-reminders {
            font-size: 11px;
            color: #64748b;
            text-align: center;
            padding: 10px 0;
          }

          .qp-support-modal-backdrop {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.6);
            z-index: 999999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .qp-support-modal {
            width: min(380px, 90vw);
            background: #0f172a;
            border: 1px solid rgba(148, 163, 184, 0.2);
            border-radius: 16px;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
            overflow: hidden;
          }
          .qp-support-modal-header {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 16px 18px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            color: #f1f5f9;
            font-size: 15px;
            font-weight: 800;
          }
          .qp-support-modal-header span.material-symbols-outlined:first-child {
            font-size: 22px;
            color: #2dd4bf;
          }
          .qp-support-modal-close {
            margin-left: auto;
            background: transparent !important;
            border: none !important;
            color: #64748b !important;
            cursor: pointer;
            padding: 4px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 8px;
            box-shadow: none !important;
            outline: none !important;
          }
          .qp-support-modal-close span {
            font-size: 20px;
            color: #64748b !important;
          }
          .qp-support-modal-close:hover,
          .qp-support-modal-close:hover span {
            color: #f1f5f9 !important;
          }
          .qp-support-modal-body {
            padding: 18px;
            display: flex;
            flex-direction: column;
            gap: 14px;
          }
          .qp-support-contact {
            display: flex;
            align-items: flex-start;
            gap: 12px;
          }
          .qp-support-avatar {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            flex-shrink: 0;
          }
          .qp-support-info {
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 0;
            flex: 1;
          }
          .qp-support-name {
            color: #f1f5f9;
            font-size: 13px;
            font-weight: 700;
          }
          .qp-support-email,
          .qp-support-phone {
            display: flex;
            align-items: center;
            gap: 6px;
            color: #94a3b8 !important;
            font-size: 11.5px;
            font-weight: 600;
            text-decoration: none;
            transition: color 0.15s;
            word-break: break-all;
          }
          .qp-support-email:hover,
          .qp-support-phone:hover {
            color: #2dd4bf !important;
          }
          .qp-support-email span.material-symbols-outlined,
          .qp-support-phone span.material-symbols-outlined {
            font-size: 15px;
            color: #94a3b8 !important;
            flex-shrink: 0;
          }
          .qp-support-email:hover span.material-symbols-outlined,
          .qp-support-phone:hover span.material-symbols-outlined {
            color: #2dd4bf !important;
          }
          .qp-support-divider {
            height: 1px;
            background: rgba(255, 255, 255, 0.06);
            margin: 0;
          }
          .qp-support-hours {
            display: flex;
            align-items: center;
            gap: 8px;
            color: #64748b;
            font-size: 11px;
            font-weight: 700;
            padding-top: 4px;
          }
          .qp-support-hours span.material-symbols-outlined {
            font-size: 16px;
            color: #64748b !important;
          }
          .mobile-drawer-footer {
            display: flex;
            justify-content: space-between;
            padding-top: 10px;
            border-top: 1px solid rgba(255, 255, 255, 0.05);
          }
          .drawer-footer-btn {
            display: flex;
            align-items: center;
            gap: 6px;
            background: transparent !important;
            border: none !important;
            color: #94a3b8 !important;
            font-size: 10.5px;
            font-weight: 600;
            cursor: pointer;
            padding: 6px;
            box-shadow: none !important;
            outline: none !important;
          }
          .drawer-footer-btn span {
            font-size: 15px;
            color: #94a3b8 !important;
          }
          .drawer-footer-btn:hover {
            color: #cbd5e1 !important;
          }
          .drawer-footer-btn:hover span {
            color: #cbd5e1 !important;
          }
          .drawer-footer-btn.danger:hover {
            color: #f87171 !important;
          }
          .drawer-footer-btn.danger:hover span {
            color: #f87171 !important;
          }

          /* ─── Desktop sidebar item alignment ─── */
          .lum-sideItem {
            justify-content: flex-start !important;
            display: flex !important;
            align-items: center !important;
            gap: 10px !important;
          }
          .lum-sideItem span.material-symbols-outlined {
            width: 24px !important;
            min-width: 24px !important;
            line-height: 1 !important;
            flex: 0 0 24px !important;
            flex-shrink: 0 !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
          }
          .lum-sideItem span:last-child {
            flex: 1 !important;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            text-align: left !important;
          }

          .lum-sideBadge {
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            min-width: 20px !important;
            height: 20px !important;
            padding: 0 6px !important;
            border-radius: 999px !important;
            background: linear-gradient(135deg, #f59e0b, #d97706) !important;
            color: #ffffff !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            font-style: normal !important;
            line-height: 1 !important;
            flex: 0 0 auto !important;
            flex-shrink: 0 !important;
            margin-left: auto !important;
            box-shadow: 0 2px 5px rgba(217, 119, 6, 0.45) !important;
          }

          /* ─── Exit/Close Button (minimalist, red on hover) ─── */
          .lum-sideItem.exit-btn {
            transition: all 0.15s ease;
          }
          .lum-sideItem.exit-btn:hover {
            background: rgba(239, 68, 68, 0.12) !important;
            color: #f87171 !important;
          }
          .lum-sideItem.exit-btn:hover span.material-symbols-outlined {
            color: #f87171 !important;
          }

          /* ─── Desktop support card ─── */

          @container sidebar (max-width: 180px) {
            .lum-sideFooter .lum-sideItem .material-symbols-outlined:first-child {
              margin: 0 auto;
            }
          }

          @media (max-width: 768px) {
            .mobile-hamburger-btn {
              display: flex;
            }
          }
        `}</style>

      {
        (() => {
          const userRole = (user.role || '').toLowerCase();
          const isCrmUser = !['eventos', 'coordinador'].includes(userRole);
          return null;
        })()
      }
      <div className="lum-sidebarBrand">
        <div className="logo">
          <img src="/Oficial_JDL_blanco.png" alt="Logo Jardines EMS" className="topbarLogoImg" />
        </div>
        <div className="brandText">
          <div className="title">Jardines EMS</div>
        </div>
      </div>

      <nav className="lum-sideNav">
        {isCrmUser && (
          <button 
            className={`lum-sideItem ${location.pathname === '/customers' ? 'isActive' : ''}`} 
            type="button"
            onMouseEnter={() => import('../../../modules/customers/CustomersModule')}
            onClick={() => navigate('/customers')}
          >
            <span className="material-symbols-outlined">group</span>
            <span>Clientes potenciales</span>
          </button>
        )}

        {isCrmUser && (
          <button 
            className={`lum-sideItem ${location.pathname === '/posibles-ventas' ? 'isActive' : ''}`} 
            type="button"
            onMouseEnter={() => import('../../../modules/posiblesVentas/PosiblesVentasModule')}
            onClick={() => navigate('/posibles-ventas')}
          >
            <span className="material-symbols-outlined">handshake</span>
            <span>Eventos Asignados</span>
          </button>
        )}
        
        {isCrmUser && (
          <button 
            className={`lum-sideItem ${location.pathname === '/calendar' ? 'isActive' : ''}`} 
            type="button" 
            onMouseEnter={() => import('../../../modules/calendar/Calendar')}
            onClick={() => navigate('/calendar')}
          >
            <span className="material-symbols-outlined">calendar_month</span>
            <span>Calendario</span>
          </button>
        )}
        
        {isCrmUser && (
          <button 
            className={`lum-sideItem ${location.pathname === '/search' ? 'isActive' : ''}`} 
            type="button"
            onMouseEnter={() => import('../../../modules/search/SearchModule')}
            onClick={() => navigate('/search')}
          >
            <span className="material-symbols-outlined">search</span>
            <span>Buscar evento</span>
          </button>
        )}
        
        {isCrmUser && (
          <button 
            className={`lum-sideItem ${location.pathname === '/reports' ? 'isActive' : ''}`} 
            type="button"
            onMouseEnter={() => import('../../../modules/reports/ReportsModule')}
            onClick={() => navigate('/reports')}
          >
            <span className="material-symbols-outlined">analytics</span>
            <span>Reportes</span>
          </button>
        )}

        <button 
          className={`lum-sideItem ${location.pathname === '/kanban' ? 'isActive' : ''}`} 
          type="button"
          onMouseEnter={() => import('../../../modules/informes/pages/Kanban')}
          onClick={() => navigate('/kanban')}
        >
          <span className="material-symbols-outlined">grid_view</span>
          <span>Tablero Ocupación</span>
        </button>

        <button 
          className={`lum-sideItem ${location.pathname === '/habitaciones' ? 'isActive' : ''}`} 
          type="button"
          onMouseEnter={() => import('../../../modules/habitaciones/HabitacionesModule')}
          onClick={() => navigate('/habitaciones')}
        >
          <span className="material-symbols-outlined">bed</span>
          <span>Ingreso de Habitaciones</span>
        </button>

        <a 
          className="lum-sideItem" 
          href="http://pms.appjardinesdellago.tech" 
          target="_blank" 
          rel="noopener noreferrer" 
          title="Abrir Iqware Online (PMS)" 
          style={{ textDecoration: 'none' }} 
        >
          <span className="material-symbols-outlined">domain</span>
          <span>Iqware Online</span>
        </a>

        {isAdmin && (
          <button 
            className={`lum-sideItem ${location.pathname === '/settings' ? 'isActive' : ''}`} 
            type="button"
            onMouseEnter={() => import('../../../modules/settings/SettingsMain')}
            onClick={() => navigate('/settings')}
          >
            <span className="material-symbols-outlined">settings</span>
            <span>Configuraciones</span>
          </button>
        )}

        {canAuthorizeDiscount && (
          <button 
            className={`lum-sideItem ${location.pathname === '/autorizaciones' ? 'isActive' : ''}`} 
            type="button"
            onMouseEnter={() => import('../../../modules/autorizaciones/AutorizacionesModule')}
            onClick={() => navigate('/autorizaciones')}
          >
            <span className="material-symbols-outlined">verified_user</span>
            <span>Autorizaciones</span>
            {pendingDiscountCount > 0 && (
              <b className="lum-sideBadge">
                {pendingDiscountCount}
              </b>
            )}
          </button>
        )}
      </nav>

      {isCrmUser && (
        <div className="lum-sideCta">
          <button 
            className="btnPrimary" 
            type="button"
            onClick={() => navigate('/nueva-reserva')}
          >+ Nueva reserva</button>
        </div>
      )}

      {/* SECCION DE PERFIL */}
      <div className="sideUserProfile">
        <div className="sideUserName">
          {user.name}
        </div>
        <div className="sideUserBottomRow">
          <div className="sideUserLabel">
            <div className="sideUserAvatarWrap" style={{ 
              width: '38px', 
              height: '38px', 
              borderRadius: '50%', 
              overflow: 'hidden',
              border: '1px solid #14b8a6',
              flexShrink: 0
            }}>
              <img src={user.avatarDataUrl || user.avatar} alt="User" style={{ width: '100%', height: '100%' }} />
            </div>
            <span style={{ color: '#94a3b8', fontSize: '10px', fontWeight: '600', whiteSpace: 'nowrap' }}>
              {userRole === 'admin' ? 'Administrador' : ['recepcionista', 'frontoffice', 'front_office'].includes(userRole) ? 'Recepcionista' : userRole === 'eventos' ? 'Eventos' : userRole === 'coordinador' ? 'Coordinador' : 'Vendedor'}
            </span>
          </div>

          {/* Desktop notification & reminder bells */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
          {/* Mentions bell */}
          <div ref={notifRef} className="sideUserBellWrapper" style={{ position: 'relative', display: 'inline-block' }}>
            <button
              className="sideUserBell"
              onClick={() => { setIsNotifOpen(v => !v); if (!isNotifOpen) fetchNotifs(); }}
              style={{
                cursor: 'pointer',
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                padding: '4px',
                position: 'relative',
              }}
              aria-label="Menciones"
            >
              <span className={`material-symbols-outlined ${notifCount > 0 ? 'bell-animated' : ''}`} style={{ fontSize: '22px' }}>
                alternate_email
              </span>
              {notifCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '0',
                    right: '0',
                    background: '#8b5cf6',
                    color: '#fff',
                    fontSize: '9px',
                    minWidth: '14px',
                    height: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '50%',
                    fontWeight: '900',
                    border: '1px solid #1e293b'
                  }}
                >
                  {notifCount}
                </span>
              )}
            </button>
            {isNotifOpen && (
              <div className="sideUserReminderPanel"
                   style={{
                     position: 'absolute',
                     left: 'calc(100% + 15px)',
                     bottom: '-5px',
                     background: '#ffffff',
                     color: '#0f172a',
                     width: '340px',
                     borderRadius: '12px',
                     padding: '16px',
                     border: '2px solid #cbd5e1',
                     boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                     zIndex: 9999,
                     opacity: isNotifOpen ? 1 : 0,
                     transform: isNotifOpen ? 'translateX(0)' : 'translateX(-15px)',
                     transition: 'opacity 0.25s cubic-bezier(0.4, 0, 0.2, 1), transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                   }}>
                <div style={{
                  position: 'absolute',
                  left: '-7px',
                  bottom: '16px',
                  width: '10px',
                  height: '10px',
                  background: '#ffffff',
                  transform: 'rotate(45deg)',
                  borderLeft: '2px solid #cbd5e1',
                  borderBottom: '2px solid #cbd5e1',
                  zIndex: 10
                }} />
                <div style={{ marginBottom: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '14px', fontWeight: '700' }}>Menciones</strong>
                  <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '500' }}>
                    {notifCount === 0 ? '0 nuevas' : `${notifCount} sin leer`}
                  </span>
                </div>
                <div style={{ maxHeight: '300px', overflowY: 'auto', paddingRight: '4px' }}>
                  {notifs.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '20px 0', color: '#94a3b8', fontSize: '13px' }}>
                      Sin menciones nuevas
                    </div>
                  ) : (
                    notifs.map((n, i) => (
                      <div key={n.id || i} className="reminder-item" onClick={() => handleNotifClick(n)}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                          {renderNotifTypeIcon(n.tipo)}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ fontSize: '13px', color: '#0f172a', display: 'block' }}>{n.titulo || 'Notificación'}</strong>
                            {n.mensaje && <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.mensaje}</span>}
                            <span style={{ fontSize: '10px', color: '#94a3b8', marginTop: '4px', display: 'block' }}>
                              {formatNotificationDate(n.fecha_creacion)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Reminders bell */}
          <div ref={wrapperRef} className="sideUserBellWrapper" style={{ position: 'relative', display: 'inline-block' }}>
            <button
              className="sideUserBell"
              onClick={toggleReminderPanel}
              style={{
                cursor: 'pointer',
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                padding: '4px'
              }}
              aria-label="Recordatorios"
            >
              <span className={`material-symbols-outlined ${reminders.length > 0 ? 'bell-animated' : ''}`} style={{ fontSize: '22px' }}>
                notifications
              </span>
              {reminders.length > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '0',
                    right: '0',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '9px',
                    minWidth: '14px',
                    height: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '50%',
                    fontWeight: '900',
                    border: '1px solid #1e293b'
                  }}
                >
                  {reminders.length}
                </span>
              )}
            </button>
            {/* Reminder bubble (panel) */}
            {isReminderOpen && (
              <div className="sideUserReminderPanel"
                   style={{
                     position: 'absolute',
                     left: 'calc(100% + 15px)',
                     bottom: '-5px',
                     background: '#ffffff',
                     color: '#0f172a',
                     width: '340px',
                     borderRadius: '12px',
                     padding: '16px',
                     border: '2px solid #cbd5e1', /* Added clearer border */
                     boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                     zIndex: 9999,
                     opacity: isReminderOpen ? 1 : 0,
                     transform: isReminderOpen ? 'translateX(0)' : 'translateX(-15px)',
                     transition: 'opacity 0.25s cubic-bezier(0.4, 0, 0.2, 1), transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                   }}>
                
                {/* Tooltip triangle pointing left */}
                <div style={{
                  position: 'absolute',
                  left: '-7px',
                  bottom: '16px',
                  width: '10px',
                  height: '10px',
                  background: '#ffffff',
                  transform: 'rotate(45deg)',
                  borderLeft: '2px solid #cbd5e1',
                  borderBottom: '2px solid #cbd5e1',
                  zIndex: 10
                }} />

                <div className="sideUserReminderHeader" style={{ marginBottom: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '14px', fontWeight: '700' }}>Citas pendientes</strong>
                  <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '500' }}>
                    {reminders.length === 0 ? '0 pendientes' : `${reminders.length} próximas`}
                  </span>
                </div>
                
                <div className="sideUserReminderList" style={{ maxHeight: '300px', overflowY: 'auto', paddingRight: '4px' }}>
                  {reminders.map((r, idx) => (
                    <div 
                      key={idx} 
                      className="reminder-item"
                      onClick={() => {
                        setIsReminderOpen(false);
                        navigate(`/reserva/${r.eventId}`);
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px', gap: '12px' }}>
                        <strong style={{ fontSize: '14px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                          <span style={{ wordBreak: 'break-word' }}>{r.eventName}</span>
                          {r.eventStatus !== 'Desconocido' && (
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: getStatusColor(r.eventStatus), display: 'inline-block', flexShrink: 0 }} title={r.eventStatus} />
                          )}
                        </strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <span style={{ fontSize: '12px', color: '#f59e0b', fontWeight: '600', whiteSpace: 'nowrap' }}>{r.date}</span>
                          <button 
                            onClick={(e) => handleDismissReminder(e, r.eventId, r.id)}
                            title="Marcar como finalizado"
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#10b981',
                              cursor: 'pointer',
                              padding: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: '4px'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.background = '#d1fae5'}
                            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>check_circle</span>
                          </button>
                        </div>
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span>{r.date} {r.time}</span>
                        {r.eventSalon && r.eventSalon !== 'Sin asignar' && (
                          <>
                            <span style={{ color: '#cbd5e1' }}>•</span>
                            <span>{r.eventSalon}</span>
                          </>
                        )}
                        {r.channel && (
                          <>
                            <span style={{ color: '#cbd5e1' }}>•</span>
                            <span style={{ textTransform: 'capitalize' }}>{r.channel}</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                  {reminders.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '20px 0', color: '#94a3b8', fontSize: '13px' }}>
                      No tienes citas pendientes
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      </div>

      {isSupportOpen && (
        <div className="qp-support-modal-backdrop" onClick={() => setIsSupportOpen(false)}>
          <div className="qp-support-modal" onClick={e => e.stopPropagation()}>
            <div className="qp-support-modal-header">
              <span className="material-symbols-outlined">support_agent</span>
              <span>Soporte Técnico</span>
              <button className="qp-support-modal-close" onClick={() => setIsSupportOpen(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="qp-support-modal-body">
              <div className="qp-support-contact">
                <img src="https://ui-avatars.com/api/?name=Sistemas+Hoteles&background=14b8a6&color=fff&size=40" alt="SH" className="qp-support-avatar" />
                <div className="qp-support-info">
                  <span className="qp-support-name">Sistemas Hoteles</span>
                  <a href="mailto:sistemashotel@jardinesdellago.com" className="qp-support-email">
                    <span className="material-symbols-outlined">mail</span>
                    sistemashotel@jardinesdellago.com
                  </a>
                  <a href="tel:+50255178100" className="qp-support-phone">
                    <span className="material-symbols-outlined">call</span>
                    +502 5517 8100
                  </a>
                </div>
              </div>
              <div className="qp-support-divider" />
              <div className="qp-support-contact">
                <img src="https://ui-avatars.com/api/?name=Sistemas+JDL&background=14b8a6&color=fff&size=40" alt="SJ" className="qp-support-avatar" />
                <div className="qp-support-info">
                  <span className="qp-support-name">Sistemas JDL</span>
                  <a href="mailto:sistema@jardinesdellago.com" className="qp-support-email">
                    <span className="material-symbols-outlined">mail</span>
                    sistema@jardinesdellago.com
                  </a>
                  <a href="tel:+50254140195" className="qp-support-phone">
                    <span className="material-symbols-outlined">call</span>
                    +502 54140195
                  </a>
                </div>
              </div>
              <div className="qp-support-hours">
                <span className="material-symbols-outlined">schedule</span>
                Lun-Sáb 8:00-18:00
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="lum-sideFooter">
        <div className="lum-sideFooterActions">
          <button 
            className={`lum-footerBtn ${location.pathname === '/support' ? 'isActive' : ''}`} 
            type="button"
            onClick={() => setIsSupportOpen(true)}
            title="Soporte Técnico"
          >
            <span className="material-symbols-outlined">support_agent</span>
            <span>Soporte</span>
          </button>
          <button 
            className="lum-footerBtn exit-btn" 
            type="button" 
            onClick={handleLogout}
            title="Cerrar sesión"
          >
            <span className="material-symbols-outlined">logout</span>
            <span>Salir</span>
          </button>
        </div>
        <VersionFooter variant="dark" style={{ marginTop: '2px', width: '100%', padding: '2px 0' }} />
      </div>
    </aside>
    </>
  );
}
