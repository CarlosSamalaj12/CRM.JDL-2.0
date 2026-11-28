import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import {
  getEvents,
  getEventStats,
  getEventById,
  getEventReservation,
  checkEventConflicts,
  updateEventStatus,
  updateEventQuote,
  getWeeklyServices,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventHistory,
  createEventHistory,
  getEventReminders,
  createEventReminder,
  updateEventReminder,
  deleteEventReminder,
  toggleEventReminder,
  getEventChecklist,
  saveEventChecklist
} from '../controllers/eventsController.js';

const router = Router();

// Blindaje de seguridad: todas las operaciones de eventos requieren autenticación
router.use(authenticate);

// Eventos base
router.get('/', getEvents);
router.post('/', createEvent);
router.post('/check-conflicts', checkEventConflicts);
router.get('/stats', getEventStats);
router.get('/weekly-services', getWeeklyServices);
router.get('/:id/reservation', getEventReservation);
router.get('/:id', getEventById);
router.put('/:id', updateEvent);
router.delete('/:id', deleteEvent);
router.patch('/:id/status', updateEventStatus);
router.put('/:id/quote', updateEventQuote);

// Historial de auditoría de evento
router.get('/:id/history', getEventHistory);
router.post('/:id/history', createEventHistory);

// Recordatorios / Citas de evento
router.get('/:id/reminders', getEventReminders);
router.post('/:id/reminders', createEventReminder);
router.put('/:id/reminders/:reminderId', updateEventReminder);
router.delete('/:id/reminders/:reminderId', deleteEventReminder);
router.patch('/:id/reminders/:reminderId/toggle', toggleEventReminder);

// Checklist / Evaluación de evento
router.get('/:id/checklist', getEventChecklist);
router.put('/:id/checklist', saveEventChecklist);

export default router;

