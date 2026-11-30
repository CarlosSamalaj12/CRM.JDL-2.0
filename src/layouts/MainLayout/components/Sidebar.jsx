import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSocket } from '../../../modules/informes/context/SocketContext';
import authService from '../../../services/authService';
import reminderService from '../../../services/reminderService';
import { loadState } from '../../../services/stateService';
import { STATUS_META } from '../../../modules/calendar/constants';
import VersionFooter from '../../../components/VersionFooter';
import './Sidebar.css';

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
      <svg {...common} stroke="#0ea5e9">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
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
  const userRole = String(user.role || user.rol || '').trim().toLowerCase();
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
