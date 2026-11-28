import authService from './authService';
import { loadState } from './stateService';
import api from './api';

export const reminderService = {
  async getAll() {
    try {
      const state = await loadState({ cacheBust: false });
      return state?.reminders || {};
    } catch (err) {
      console.error('Error al obtener recordatorios:', err);
      return {};
    }
  },

  async getByEventId(eventId) {
    const rawId = String(eventId || '').trim();
    const currentUser = authService.getCurrentUser();

    if (rawId) {
      try {
        const items = await api.get(`/api/events/${encodeURIComponent(rawId)}/reminders`);
        if (Array.isArray(items)) {
          if (currentUser?.role === 'admin') return items;
          return items.filter(r => {
            const creatorId = r.createdBy || r.createdByUserId;
            return !creatorId || creatorId === currentUser?.id;
          });
        }
      } catch (apiErr) {
        console.warn('[reminderService.getByEventId] Falló endpoint atómico, recurriendo a estado local:', apiErr);
      }
    }

    const reminders = await this.getAll();
    const allForEvent = reminders[rawId] || [];
    
    // Los administradores ven todas las citas del evento.
    // Los demás roles solo ven las que ellos crearon.
    if (currentUser?.role === 'admin') return allForEvent;
    return allForEvent.filter(r => {
      const creatorId = r.createdBy || r.createdByUserId;
      return !creatorId || creatorId === currentUser?.id;
    });
  },

  async add(eventId, reminderData) {
    const rawId = String(eventId || '').trim();
    const currentUser = authService.getCurrentUser();
    const createdBy = currentUser?.id || 'unknown';
    const creatorName = currentUser?.name || currentUser?.email || 'Usuario';

    const res = await api.post(`/api/events/${encodeURIComponent(rawId)}/reminders`, {
      date: reminderData.date,
      time: reminderData.time,
      channel: reminderData.channel || 'whatsapp',
      notes: reminderData.notes || '',
      createdBy
    });
    if (res?.reminder) {
      return { ...res.reminder, creatorName };
    }
    return res;
  },

  async delete(eventId, reminderId) {
    const rawId = String(eventId || '').trim();
    const remId = String(reminderId || '').trim();

    await api.delete(`/api/events/${encodeURIComponent(rawId)}/reminders/${encodeURIComponent(remId)}`);
    return true;
  },

  async markAsFinalizado(eventId, reminderId) {
    const rawId = String(eventId || '').trim();
    const remId = String(reminderId || '').trim();

    await api.patch(`/api/events/${encodeURIComponent(rawId)}/reminders/${encodeURIComponent(remId)}/toggle`, {
      finalizado: true
    });
    return true;
  },

  async update(eventId, reminderId, updatedData) {
    const rawId = String(eventId || '').trim();
    const remId = String(reminderId || '').trim();

    await api.put(`/api/events/${encodeURIComponent(rawId)}/reminders/${encodeURIComponent(remId)}`, {
      date: updatedData.date,
      time: updatedData.time,
      channel: updatedData.channel || 'whatsapp',
      notes: updatedData.notes || ''
    });
    return true;
  },

  async getUpcoming() {
    const reminders = await this.getAll();
    const allReminders = [];
    const now = new Date();
    const currentUser = authService.getCurrentUser();

    Object.entries(reminders).forEach(([eventId, eventReminders]) => {
      eventReminders.forEach(rem => {
        const creatorId = rem.createdBy || rem.createdByUserId;
        const isMine = !creatorId || creatorId === currentUser?.id;
        if (!isMine) return;
        if (rem.finalizado) return;

        const reminderDateTime = new Date(`${rem.date}T${rem.time}:00`);
        if (reminderDateTime >= now) {
          allReminders.push({ ...rem, eventId });
        }
      });
    });

    return allReminders.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.time}:00`);
      const dateB = new Date(`${b.date}T${b.time}:00`);
      return dateA - dateB;
    });
  }
};

export default reminderService;
