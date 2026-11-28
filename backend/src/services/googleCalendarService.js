import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { google } from 'googleapis';
import pool from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');

let initialized = false;
let calendar = null;
let oauth2Client = null;

function getCalendarConfig() {
  return {
    clientEmail: process.env.GOOGLE_CLIENT_EMAIL,
    privateKey: process.env.GOOGLE_PRIVATE_KEY,
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    refreshToken: process.env.GOOGLE_REFRESH_TOKEN,
    calendarId: process.env.GOOGLE_CALENDAR_ID,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/auth/google/callback',
    timeZone: process.env.GOOGLE_CALENDAR_TIMEZONE || 'America/Mexico_City',
  };
}

function ensureInitialized() {
  if (initialized) return { calendar, oauth2Client, ...getCalendarConfig() };
  initialized = true;

  const cfg = getCalendarConfig();

  if (cfg.clientId && cfg.clientSecret) {
    try {
      oauth2Client = new google.auth.OAuth2(cfg.clientId, cfg.clientSecret, cfg.redirectUri);

      if (cfg.refreshToken) {
        oauth2Client.setCredentials({ refresh_token: cfg.refreshToken });
        calendar = google.calendar({ version: 'v3', auth: oauth2Client });
        console.log('[GoogleCalendar] API OAuth2 inicializada y lista para sincronizar.');
      } else {
        console.log(
          '[GoogleCalendar] OAuth2 configurado sin REFRESH_TOKEN. Visita /auth/google para autorizar.'
        );
      }
    } catch (error) {
      console.error('[GoogleCalendar] Error al inicializar OAuth2:', error);
    }
  } else if (cfg.clientEmail && cfg.privateKey) {
    try {
      let key = cfg.privateKey;
      if (key.startsWith('"') && key.endsWith('"')) {
        key = key.substring(1, key.length - 1);
      }
      key = key.replace(/\\n/g, '\n');

      const auth = new google.auth.JWT({
        email: cfg.clientEmail,
        key,
        scopes: ['https://www.googleapis.com/auth/calendar'],
      });

      calendar = google.calendar({ version: 'v3', auth });
      console.log('[GoogleCalendar] API Service Account inicializada y lista para sincronizar.');
    } catch (error) {
      console.error('[GoogleCalendar] Error al inicializar Service Account:', error);
    }
  } else {
    console.log(
      '[GoogleCalendar] Sincronización inactiva (faltan credenciales OAuth2 o Service Account en .env).'
    );
  }

  return { calendar, oauth2Client, ...cfg };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getAuthUrl() {
  const { oauth2Client: client } = ensureInitialized();
  if (!client) {
    throw new Error('GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET no están configuradas en el .env.');
  }
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://www.googleapis.com/auth/calendar'],
  });
}

export async function handleAuthCallback(code) {
  const { oauth2Client: client } = ensureInitialized();
  if (!client) {
    throw new Error('OAuth2 no está configurado.');
  }
  const { tokens } = await client.getToken(code);
  if (tokens?.refresh_token) {
    client.setCredentials({ refresh_token: tokens.refresh_token });
    calendar = google.calendar({ version: 'v3', auth: client });
  }
  return tokens;
}

export function persistEnvValue(key, value) {
  const envPath = path.join(PROJECT_ROOT, '.env');
  let content = '';
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, 'utf8');
  }

  const escapedKey = String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escapedKey}=.*$`, 'm');
  if (regex.test(content)) {
    content = content.replace(regex, `${key}=${value}`);
  } else if (content.endsWith('\n') || content.length === 0) {
    content += `${key}=${value}\n`;
  } else {
    content += `\n${key}=${value}\n`;
  }
  fs.writeFileSync(envPath, content, 'utf8');
}

export async function countSyncableEvents() {
  const [rows] = await pool.query('SELECT COUNT(*) AS total FROM eventos');
  return Number(rows?.[0]?.total || 0);
}

/**
 * Convierte el ID del CRM a un ID compatible con Google Calendar (a-z, 0-9).
 */
export function getGoogleEventId(crmId) {
  return `evt${String(crmId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;
}

/**
 * Mapea el estado del evento del CRM a los colores de Google Calendar (ID 1-11).
 */
export function getStatusColorId(status) {
  switch (status) {
    case 'Confirmado':
      return '10';
    case 'Reserva sin Cotizacion':
      return '9';
    case '1er Cotizacion':
      return '2';
    case 'Seguimiento':
      return '6';
    case 'Pre reserva':
      return '3';
    case 'Lista de Espera':
      return '5';
    case 'Cancelado':
    case 'Perdido':
      return '11';
    case 'Mantenimiento':
      return '8';
    default:
      return '7';
  }
}

/**
 * Retorna fechas/horas formateadas garantizando que el fin sea posterior al inicio.
 */
export function getEventStartAndEnd(event) {
  const startStr = `${event.date}T${event.startTime || '10:00'}:00`;
  let endStr = `${event.endDate || event.date}T${event.endTime || '12:00'}:00`;

  const startTimeMs = new Date(startStr).getTime();
  const endTimeMs = new Date(endStr).getTime();

  if (Number.isNaN(startTimeMs) || Number.isNaN(endTimeMs) || endTimeMs <= startTimeMs) {
    const d = new Date(startStr);
    d.setHours(d.getHours() + 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    endStr = `${yyyy}-${mm}-${dd}T${hh}:${min}:00`;
  }

  return { startStr, endStr };
}

export async function createGoogleEvent(event, isFallback = false, attendeeEmail = null) {
  const { calendar: cal, calendarId, timeZone } = ensureInitialized();
  if (!cal) return;

  const eventId = getGoogleEventId(event.id);
  const colorId = getStatusColorId(event.status);
  const { startStr, endStr } = getEventStartAndEnd(event);

  const resource = {
    id: eventId,
    summary: `${event.name} [${event.salon}]`,
    description: `Estado: ${event.status}\nCliente: ${event.clientName || 'No registrado'}\nTeléfono: ${event.clientPhone || 'No registrado'}\nPAX: ${event.pax || 'N/A'}\n\nNotas:\n${event.notes || 'Ninguna'}`,
    start: { dateTime: startStr, timeZone },
    end: { dateTime: endStr, timeZone },
    colorId,
  };

  if (attendeeEmail && typeof attendeeEmail === 'string' && attendeeEmail.includes('@')) {
    resource.attendees = [{ email: attendeeEmail }];
  }

  try {
    await cal.events.insert({
      calendarId,
      requestBody: resource,
      sendUpdates: attendeeEmail ? 'all' : 'none',
    });
    console.log(
      `[GoogleCalendar] Evento creado -> "${event.name}" [${event.salon}]${
        attendeeEmail ? ` | Invitación: ${attendeeEmail}` : ''
      }`
    );
  } catch (error) {
    if (error.code === 409 && !isFallback) {
      await updateGoogleEvent(event, true);
    } else {
      console.error(`[GoogleCalendar] Error al crear evento "${event.name}":`, error.message);
    }
  }
}

export async function updateGoogleEvent(event, isFallback = false) {
  const { calendar: cal, calendarId, timeZone } = ensureInitialized();
  if (!cal) return;

  const eventId = getGoogleEventId(event.id);
  const colorId = getStatusColorId(event.status);
  const { startStr, endStr } = getEventStartAndEnd(event);

  const resource = {
    summary: `${event.name} [${event.salon}]`,
    description: `Estado: ${event.status}\nCliente: ${event.clientName || 'No registrado'}\nTeléfono: ${event.clientPhone || 'No registrado'}\nPAX: ${event.pax || 'N/A'}\n\nNotas:\n${event.notes || 'Ninguna'}`,
    start: { dateTime: startStr, timeZone },
    end: { dateTime: endStr, timeZone },
    colorId,
  };

  try {
    await cal.events.update({
      calendarId,
      eventId,
      requestBody: resource,
    });
    console.log(`[GoogleCalendar] Evento actualizado -> "${event.name}" [${event.salon}]`);
  } catch (error) {
    if (error.code === 404 && !isFallback) {
      await createGoogleEvent(event, true);
    } else {
      console.error(`[GoogleCalendar] Error al actualizar evento "${event.name}":`, error.message);
    }
  }
}

export async function deleteGoogleEvent(crmId) {
  const { calendar: cal, calendarId } = ensureInitialized();
  if (!cal) return;

  const eventId = getGoogleEventId(crmId);
  try {
    await cal.events.delete({ calendarId, eventId });
    console.log(`[GoogleCalendar] Evento eliminado -> ID: ${crmId}`);
  } catch (error) {
    if (error.code !== 404) {
      console.error(`[GoogleCalendar] Error al eliminar evento ID ${crmId}:`, error.message);
    }
  }
}

export async function syncEventsToGoogle(oldEvents, newEvents) {
  const { calendar: cal } = ensureInitialized();
  if (!cal) return;

  const oldMap = new Map(oldEvents.map((e) => [e.id, e]));
  const newMap = new Map(newEvents.map((e) => [e.id, e]));

  for (const newEv of newEvents) {
    const oldEv = oldMap.get(newEv.id);
    if (!oldEv) {
      await createGoogleEvent(newEv);
    } else {
      const hasChanged =
        oldEv.name !== newEv.name ||
        oldEv.salon !== newEv.salon ||
        oldEv.date !== newEv.date ||
        oldEv.endDate !== newEv.endDate ||
        oldEv.startTime !== newEv.startTime ||
        oldEv.endTime !== newEv.endTime ||
        oldEv.status !== newEv.status ||
        oldEv.notes !== newEv.notes ||
        oldEv.clientName !== newEv.clientName ||
        oldEv.clientPhone !== newEv.clientPhone ||
        oldEv.pax !== newEv.pax;

      if (hasChanged) {
        await updateGoogleEvent(newEv);
      }
    }
  }

  for (const oldEv of oldEvents) {
    if (!newMap.has(oldEv.id)) {
      await deleteGoogleEvent(oldEv.id);
    }
  }
}

export async function createUserReminder({ userEmail, eventName, date, time, notes, reminderId }) {
  const { calendar: cal, calendarId, timeZone } = ensureInitialized();
  if (!cal) {
    console.warn('[GoogleCalendar] No inicializado. Revisa las credenciales en .env');
    return { ok: false, mode: null };
  }

  if (!userEmail || !userEmail.includes('@')) {
    console.warn('[GoogleCalendar] Email del usuario inválido:', userEmail);
    return { ok: false, mode: null };
  }

  const startDt = new Date(`${date}T${time}:00`);
  if (Number.isNaN(startDt.getTime())) {
    console.error('[GoogleCalendar] Fecha/hora inválida:', date, time);
    return { ok: false, mode: null };
  }

  const endDt = new Date(startDt.getTime() + 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDt = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

  const googleEventId = reminderId ? getGoogleEventId(reminderId) : undefined;

  const resource = {
    summary: eventName,
    description: notes || '',
    start: { dateTime: fmtDt(startDt), timeZone },
    end: { dateTime: fmtDt(endDt), timeZone },
    colorId: '2',
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 30 },
        { method: 'email', minutes: 60 },
      ],
    },
  };

  if (googleEventId) {
    resource.id = googleEventId;
  }

  // Intento 1: escribir directamente al calendario personal del usuario
  try {
    await cal.events.insert({
      calendarId: userEmail,
      requestBody: resource,
      sendUpdates: 'none',
    });
    console.log(`[GoogleCalendar][directo] Cita "${eventName}" creada en ${userEmail}`);
    return { ok: true, mode: 'direct', googleEventId };
  } catch (errDirect) {
    if (errDirect.code === 403 || errDirect.code === 404) {
      console.log(`[GoogleCalendar] Sin acceso directo a ${userEmail}. Cambiando a modo invitación.`);
    } else {
      console.error('[GoogleCalendar][directo] Error inesperado:', errDirect.message);
    }
  }

  // Intento 2 (fallback): crear en calendario anfitrión y enviar invitación
  try {
    resource.attendees = [{ email: userEmail }];
    await cal.events.insert({
      calendarId,
      requestBody: resource,
      sendUpdates: 'all',
    });
    console.log(`[GoogleCalendar][invitación] Cita "${eventName}" enviada a ${userEmail}`);
    return { ok: true, mode: 'invite', googleEventId };
  } catch (errInvite) {
    console.error('[GoogleCalendar][invitación] Error:', errInvite.message);
    return { ok: false, mode: null };
  }
}

export async function deleteUserReminder(reminderId, userEmail) {
  const { calendar: cal, calendarId } = ensureInitialized();
  if (!cal || !reminderId) {
    return { ok: false };
  }

  const googleEventId = getGoogleEventId(reminderId);
  const calendarsToTry = [];

  if (userEmail && userEmail.includes('@')) {
    calendarsToTry.push(userEmail);
  }
  calendarsToTry.push(calendarId || 'primary');

  for (const calId of calendarsToTry) {
    try {
      await cal.events.delete({
        calendarId: calId,
        eventId: googleEventId,
      });
      console.log(`[GoogleCalendar] Cita eliminada de "${calId}" -> ID: ${reminderId}`);
    } catch (err) {
      if (err.code !== 404) {
        console.error(
          `[GoogleCalendar] Error al eliminar cita "${reminderId}" de "${calId}":`,
          err.message
        );
      }
    }
  }

  return { ok: true };
}
