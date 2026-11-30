import * as discountAuthService from '../services/discountAuthService.js';

export async function solicitar(req, res) {
  try {
    const payload = req.body;
    const result = await discountAuthService.solicitarAutorizacion(payload);

    if (req.io) {
      try {
        if (result.autorizadorIds?.length > 0) {
          req.io.emit('discount-auth-request', {
            solicitudId: result.solicitudId,
            eventoId: payload.eventoId,
            solicitanteId: payload.solicitanteId,
            solicitanteNombre: result.solicitanteNombre || '',
            tipoDescuento: payload.tipoDescuento,
            valorDescuento: payload.valorDescuento,
            montoDescuento: payload.montoDescuento,
            montoAnterior: result.prevMonto,
            editado: result.isUpdated,
            eventoNombre: payload.eventoNombre || '',
            eventoCliente: payload.eventoCliente || '',
            eventoFecha: payload.eventoFecha || '',
            eventoSalon: payload.eventoSalon || '',
            eventoTotal: payload.eventoTotal,
            autorizadorIds: result.autorizadorIds,
          });
        }
        for (const uid of result.clearedUserIds || []) {
          req.io.to(`usuario:${uid}`).emit('notificacion:updated');
        }
        for (const n of result.notifications || []) {
          req.io.to(`usuario:${n.targetUserId}`).emit('notificacion:created', n.payload);
        }
        req.io.emit('discount-auth:count-updated');
      } catch (socketErr) {
        console.warn('[DISCOUNT-AUTH] Advertencia emitiendo socket discount-auth-request:', socketErr.message);
      }
    }

    return res.json({
      ok: true,
      solicitudId: result.solicitudId,
      isUpdated: result.isUpdated,
      prevMonto: result.prevMonto,
    });
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al solicitar:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function cancelar(req, res) {
  try {
    const result = await discountAuthService.cancelarAutorizacion(req.body);
    if (!result.found) {
      return res.json({ ok: true, message: result.message });
    }

    if (req.io) {
      req.io.emit('discount-auth-canceled', {
        solicitudId: result.solicitudId,
        eventoId: result.eventoId,
        solicitanteId: result.solicitanteId,
        eventoNombre: result.eventoNombre,
      });
      for (const uid of result.clearedUserIds || []) {
        req.io.to(`usuario:${uid}`).emit('notificacion:updated');
      }
      req.io.emit('discount-auth:count-updated');
    }

    return res.json({ ok: true, solicitudId: result.solicitudId });
  } catch (err) {
    console.error('[DISCOUNT-AUTH] Error al cancelar:', err.message);
    return res.status(500).json({ message: err.message });
  }
}

export async function responder(req, res) {
  try {
    const { responsePayload, clearedUserIds, requesterNotification } =
      await discountAuthService.responderAutorizacion(req.body);
    if (req.io) {
      if (responsePayload) {
        const socketData = { ...responsePayload };
        delete socketData.hasSolicitanteUser;
        req.io.emit('discount-auth-response', socketData);
      }
      for (const uid of clearedUserIds || []) {
        req.io.to(`usuario:${uid}`).emit('notificacion:updated');
      }
      if (requesterNotification) {
        req.io
          .to(`usuario:${requesterNotification.targetUserId}`)
          .emit('notificacion:created', requesterNotification.payload);
      }
      req.io.emit('discount-auth:count-updated');
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al responder:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function conteoPendientes(req, res) {
  try {
    const data = await discountAuthService.contarPendientes(req.query.userId);
    return res.json(data);
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener conteo:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function listarPendientes(req, res) {
  try {
    const rows = await discountAuthService.listarPendientes(req.query.userId);
    return res.json(rows);
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener pendientes:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function listarHistorial(_req, res) {
  try {
    const rows = await discountAuthService.listarHistorial();
    return res.json(rows);
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener historial:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function estadoEvento(req, res) {
  try {
    const data = await discountAuthService.obtenerEstadoEvento(req.params.eventoId);
    return res.json(data);
  } catch (error) {
    console.error('[DISCOUNT-AUTH] Error al obtener estado:', error.message);
    return res.status(500).json({ message: error.message });
  }
}
