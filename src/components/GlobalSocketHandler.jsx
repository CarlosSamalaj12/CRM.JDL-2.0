import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import socketService from '../services/socketService';
import authService from '../services/authService';
import { toastDiscountRequest, toastDiscountResolution, toastTaskNotification } from '../utils/toast';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

/**
 * Componente global que escucha eventos Socket.IO críticos para todo el CRM
 * (solicitudes y respuestas de descuento, asignaciones de tareas, conteos, etc.)
 * Se monta en App.jsx dentro de Router y ToastProvider para estar activo
 * en cualquier ruta del sistema (Calendar, Clientes, Habitaciones, Informes, Kanban, etc.)
 */
export default function GlobalSocketHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    socketService.connect();

    const handleTaskNotification = (data) => {
      if (!data || (data.tipo !== 'tarea_asignada' && data.tipo !== 'tarea_completada')) return;
      const curUser = authService.getCurrentUser();
      if (!curUser) return;
      if (data.usuario_id && String(data.usuario_id) !== String(curUser.id)) return;

      const fechaTarea = String(data.fecha_tarea || data.tarea_fecha || '').slice(0, 10);
      const tareaId = data.comentario_id;
      const q = new URLSearchParams({ viewMode: 'tareas' });
      if (fechaTarea) q.set('fecha', fechaTarea);
      if (data.idocupacion) q.set('highlightEvento', String(data.idocupacion));
      if (tareaId) q.set('highlightTarea', String(tareaId));

      toastTaskNotification({
        id: data.id,
        tareaId,
        titulo: data.titulo,
        mensaje: data.mensaje,
        fechaTarea,
        prioridad: data.prioridad || 'normal',
        isCompleted: data.tipo === 'tarea_completada',
        onAction: () => {
          if (data.id) {
            const token = localStorage.getItem('token');
            fetch(`${API_BASE_URL}/api/notificaciones/${data.id}/leer`, {
              method: 'PATCH',
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            })
              .then(() => window.dispatchEvent(new CustomEvent('notificacion:updated')))
              .catch(() => {});
          }
          navigate(`/kanban?${q.toString()}`);
        },
      });
    };

    const unsubTaskNotifSocket = socketService.on('notificacion:created', handleTaskNotification);
    const onWindowNotif = (e) => handleTaskNotification(e.detail);
    window.addEventListener('notificacion:created', onWindowNotif);

    // 1. Escuchar solicitudes entrantes de descuento (para admins y usuarios con permiso)
    const unsubDiscountAuth = socketService.on('discount-auth-request', (data) => {
      const curUser = authService.getCurrentUser();
      if (!curUser) return;
      const curRole = String(curUser.role || curUser.rol || '').trim().toLowerCase();
      const isAuthorizer = curUser.canAuthorizeDiscount === true || curRole === 'admin';
      if (!isAuthorizer) return;

      const curId = String(curUser.id || '').trim();
      if (data.solicitanteId && String(data.solicitanteId).trim() === curId) return;
      if (Array.isArray(data.autorizadorIds)) {
        const allowed = data.autorizadorIds.map((id) => String(id).trim());
        if (!allowed.includes(curId)) return;
      } else if (data.autorizadorId && String(data.autorizadorId).trim() !== curId) {
        return;
      }

      const eventName = data.eventoNombre || data.eventoId || 'Desconocido';
      const clientName = data.eventoCliente || '';
      const montoFormatted = `Q ${Number(data.montoDescuento || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}`;
      const amount = String(data.tipoDescuento || '').toUpperCase() === 'PERCENT'
        ? `${Number(data.valorDescuento || 0)}% (${montoFormatted})`
        : montoFormatted;

      toastDiscountRequest({
        solicitudId: data.solicitudId,
        eventName,
        clientName,
        amount,
        solicitanteName: data.solicitanteNombre || '',
        editado: Boolean(data.editado),
        onAction: () => navigate('/autorizaciones'),
      });

      window.dispatchEvent(new CustomEvent('discount-auth:count-updated'));
    });

    // 2. Escuchar respuestas de autorización (aprobado o rechazado)
    const unsubDiscountResponse = socketService.on('discount-auth-response', (data) => {
      window.dispatchEvent(new CustomEvent('discount-auth:count-updated'));
      window.dispatchEvent(new CustomEvent('discount-auth:status-updated', { detail: data }));

      const curUser = authService.getCurrentUser();
      if (!curUser) return;

      const curId = String(curUser.id || '').trim().toLowerCase();
      const curEmail = String(curUser.email || curUser.correo || '').trim().toLowerCase();
      const curUsername = String(curUser.username || '').trim().toLowerCase();
      const solId = String(data.solicitanteId || '').trim().toLowerCase();
      const solEmail = String(data.solicitanteCorreo || '').trim().toLowerCase();

      const isRequester = (curId && (curId === solId || curId === solEmail)) ||
                          (curEmail && (curEmail === solEmail || curEmail === solId)) ||
                          (curUsername && (curUsername === solId || curUsername === solEmail));

      // Solo notificar al vendedor solicitante (el autorizador ya ejecutó la acción en su modal)
      if (!isRequester) return;

      const eventName = data.eventoNombre || data.eventoId || 'Evento';
      const clientName = data.eventoCliente || '';
      const isApproved = data.estado === 'aprobado';
      const amount = String(data.tipoDescuento || '').toUpperCase() === 'PERCENT'
        ? `${Number(data.valorDescuento || 0)}% (Q ${Number(data.montoDescuento || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })})`
        : `Q ${Number(data.montoDescuento || data.valorDescuento || 0).toLocaleString('es-GT', { minimumFractionDigits: 2 })}`;

      toastDiscountResolution({
        isApproved,
        eventName,
        clientName,
        amount,
        motivo: data.motivo,
        isAuthorizerCopy: false,
        solicitanteName: data.solicitanteNombre || '',
      });
    });

    // 3. Actualización de contador de pendientes
    const unsubDiscountCount = socketService.on('discount-auth:count-updated', () => {
      window.dispatchEvent(new CustomEvent('discount-auth:count-updated'));
    });

    // 4. Cancelación de solicitud por parte del vendedor
    const unsubDiscountCanceled = socketService.on('discount-auth-canceled', (data) => {
      window.dispatchEvent(new CustomEvent('discount-auth:count-updated'));
      window.dispatchEvent(new CustomEvent('discount-auth:status-updated', { detail: { ...data, estado: 'cancelado' } }));
    });

    return () => {
      unsubTaskNotifSocket();
      window.removeEventListener('notificacion:created', onWindowNotif);
      unsubDiscountAuth();
      unsubDiscountResponse();
      unsubDiscountCount();
      unsubDiscountCanceled();
    };
  }, [navigate]);

  return null;
}
