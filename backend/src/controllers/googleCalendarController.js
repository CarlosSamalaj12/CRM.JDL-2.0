import { googleCallbackQuerySchema } from '../validators/googleCalendarValidators.js';
import * as gcalService from '../services/googleCalendarService.js';

function renderAuthCardHtml({ title, badgeClass, badgeText, heading, bodyHtml, headingGradient }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${gcalService.escapeHtml(title)}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: linear-gradient(135deg, #0b1c30 0%, #060b13 100%);
      color: #e2e8f0;
      height: 100vh;
      margin: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card {
      background: rgba(255, 255, 255, 0.05);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 24px;
      padding: 48px;
      max-width: 500px;
      width: 100%;
      text-align: center;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
    }
    h1 {
      font-size: 28px;
      margin-bottom: 16px;
      background: ${headingGradient};
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    p { line-height: 1.6; color: #94a3b8; }
    .token-box {
      background: rgba(0, 0, 0, 0.3);
      border: 1px solid rgba(255, 255, 255, 0.05);
      padding: 12px;
      border-radius: 12px;
      font-family: monospace;
      font-size: 13px;
      word-break: break-all;
      margin: 20px 0;
      text-align: left;
      user-select: all;
    }
    .badge {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      margin-bottom: 20px;
    }
    .badge.success {
      background: rgba(16, 185, 129, 0.15);
      color: #10b981;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .badge.warning {
      background: rgba(245, 158, 11, 0.15);
      color: #f59e0b;
      border: 1px solid rgba(245, 158, 11, 0.3);
    }
    .badge.info {
      background: rgba(24, 197, 188, 0.15);
      color: #18c5bc;
      border: 1px solid rgba(24, 197, 188, 0.3);
    }
    ol {
      text-align: left;
      color: #cbd5e1;
      padding-left: 20px;
      line-height: 1.8;
      font-size: 14px;
    }
    .btn {
      display: inline-block;
      margin-top: 20px;
      padding: 12px 28px;
      background: #18c5bc;
      color: #0b1c30;
      text-decoration: none;
      font-weight: 800;
      border-radius: 12px;
      box-shadow: 0 4px 15px rgba(24, 197, 188, 0.3);
      transition: all 0.2s ease;
    }
    .btn.warn {
      background: #f59e0b;
      box-shadow: 0 4px 15px rgba(245, 158, 11, 0.3);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge ${badgeClass}">${gcalService.escapeHtml(badgeText)}</div>
    <h1>${gcalService.escapeHtml(heading)}</h1>
    ${bodyHtml}
  </div>
</body>
</html>`;
}

export function startGoogleAuth(_req, res) {
  try {
    const authUrl = gcalService.getAuthUrl();
    console.log(`[${new Date().toLocaleTimeString()}] [GoogleCalendar] Redirigiendo a consentimiento OAuth2.`);
    return res.redirect(authUrl);
  } catch (error) {
    console.error('[GoogleCalendar] Error al generar URL de autenticación:', error.message);
    return res.status(500).send(`
      <div style="font-family: sans-serif; padding: 40px; text-align: center;">
        <h2 style="color: #dc2626;">Error al iniciar la autenticación</h2>
        <p>${gcalService.escapeHtml(error.message)}</p>
        <p>Asegúrate de tener configuradas las variables <b>GOOGLE_CLIENT_ID</b> y <b>GOOGLE_CLIENT_SECRET</b> en tu archivo .env.</p>
      </div>
    `);
  }
}

export async function handleGoogleAuthCallback(req, res) {
  const parsed = googleCallbackQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).send('Falta el código de autorización.');
  }

  try {
    const tokens = await gcalService.handleAuthCallback(parsed.data.code);

    if (tokens?.refresh_token) {
      gcalService.persistEnvValue('GOOGLE_REFRESH_TOKEN', tokens.refresh_token);
      console.log(`[${new Date().toLocaleTimeString()}] [GoogleCalendar] GOOGLE_REFRESH_TOKEN guardado en .env.`);

      return res.send(
        renderAuthCardHtml({
          title: 'Google Calendar OAuth',
          badgeClass: 'success',
          badgeText: 'Éxito',
          heading: 'Autenticación Exitosa',
          headingGradient: 'linear-gradient(90deg, #18c5bc 0%, #2563eb 100%)',
          bodyHtml: `
            <p>Hemos obtenido el <b>refresh_token</b> de Google y lo hemos guardado automáticamente en tu archivo <b>.env</b>.</p>
            <div class="token-box">${gcalService.escapeHtml(tokens.refresh_token)}</div>
            <p>Por favor, <b>reinicia tu servidor de Node</b> para cargar las nuevas variables de entorno y activar la sincronización en tiempo real.</p>
          `,
        })
      );
    }

    console.warn('[GoogleCalendar] Google no retornó un refresh_token nuevo (app ya vinculada).');
    return res.send(
      renderAuthCardHtml({
        title: 'Google Calendar OAuth',
        badgeClass: 'warning',
        badgeText: 'Atención',
        heading: 'Conexión Parcial',
        headingGradient: 'linear-gradient(90deg, #f59e0b 0%, #dc2626 100%)',
        bodyHtml: `
          <p>Google no ha devuelto un <b>refresh_token</b> nuevo porque tu cuenta ya estaba vinculada anteriormente.</p>
          <p>Para solucionar esto y obtener el token de conexión persistente:</p>
          <ol>
            <li>Ve a <a href="https://myaccount.google.com/connections" target="_blank" style="color: #18c5bc; font-weight: 700;">Conexiones de tu cuenta de Google</a>.</li>
            <li>Busca la aplicación de EMS y haz clic en <b>"Eliminar todo el acceso"</b>.</li>
            <li>Regresa aquí y haz clic en el siguiente botón para volver a autorizar de forma limpia.</li>
          </ol>
          <a href="/auth/google" class="btn warn">Volver a Intentar</a>
        `,
      })
    );
  } catch (error) {
    console.error('[GoogleCalendar] Error en el callback OAuth2:', error.message);
    return res.status(500).send(`Error en el callback de autenticación: ${gcalService.escapeHtml(error.message)}`);
  }
}

export async function syncGoogleCalendar(_req, res) {
  const calendarUrl = `${(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')}/calendar`;
  try {
    const totalEvents = await gcalService.countSyncableEvents();

    if (totalEvents === 0) {
      return res.send(
        renderAuthCardHtml({
          title: 'Google Calendar Sync',
          badgeClass: 'info',
          badgeText: 'Sincronización',
          heading: 'Sincronización Completa',
          headingGradient: 'linear-gradient(90deg, #18c5bc 0%, #2563eb 100%)',
          bodyHtml: `
            <p>No se encontraron eventos en la base de datos MariaDB para sincronizar.</p>
            <a href="${gcalService.escapeHtml(calendarUrl)}" class="btn">Volver al Calendario</a>
          `,
        })
      );
    }

    return res.send(
      renderAuthCardHtml({
        title: 'Google Calendar Sync',
        badgeClass: 'info',
        badgeText: 'Sincronización',
        heading: 'Sincronización Completa',
        headingGradient: 'linear-gradient(90deg, #18c5bc 0%, #2563eb 100%)',
        bodyHtml: `
          <p>Se verificaron <b>${totalEvents} eventos</b> registrados en MariaDB (la sincronización automática del calendario general está desactivada; los recordatorios personales se gestionan por cita).</p>
          <a href="${gcalService.escapeHtml(calendarUrl)}" class="btn">Volver al Calendario</a>
        `,
      })
    );
  } catch (error) {
    console.error('[GoogleCalendar] Error durante la sincronización:', error);
    return res.status(500).send(`Error de sincronización: ${gcalService.escapeHtml(error.message)}`);
  }
}

export async function inviteCalendarReminder(req, res) {
  const { date, time, eventName, email, notes, reminderId } = req.body;
  try {
    const result = await gcalService.createUserReminder({
      userEmail: email,
      eventName,
      date,
      time,
      notes: notes || '',
      reminderId,
    });

    if (!result.ok) {
      return res.status(500).json({ error: 'No se pudo crear la cita en Google Calendar' });
    }

    const modeMsg =
      result.mode === 'direct'
        ? `Cita creada directamente en el calendario de ${email}`
        : `Invitación enviada a ${email} (acepta el email para ver la cita en tu calendario)`;

    console.log(`[${new Date().toLocaleTimeString()}] [GoogleCalendar] ${modeMsg}`);
    return res.json({ ok: true, message: modeMsg, mode: result.mode });
  } catch (error) {
    console.error('[GoogleCalendar] Error creando cita:', error.message);
    return res.status(500).json({
      error: 'Error creando evento en Google Calendar',
      details: error.message,
    });
  }
}

export async function deleteCalendarReminder(req, res) {
  const { reminderId, email } = req.body;
  try {
    await gcalService.deleteUserReminder(reminderId, email);
    return res.json({ ok: true });
  } catch (error) {
    console.error('[GoogleCalendar] Error eliminando cita:', error.message);
    return res.status(500).json({
      error: 'Error eliminando cita de Google Calendar',
      details: error.message,
    });
  }
}
