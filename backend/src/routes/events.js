import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  eventIdParamSchema,
  eventReminderParamsSchema,
  checkConflictsSchema,
  updateEventStatusSchema,
  updateEventQuoteSchema,
  createEventSchema,
  updateEventSchema,
  createEventHistorySchema,
  createEventReminderSchema,
  updateEventReminderSchema,
  toggleEventReminderSchema,
  saveEventChecklistSchema,
} from '../validators/eventsValidators.js';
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
  saveEventChecklist,
} from '../controllers/eventsController.js';

const router = Router();

// Blindaje de seguridad: todas las operaciones de eventos requieren autenticación
router.use(authenticate);

// Eventos base (rutas literales antes de /:id)
router.get('/', getEvents);
router.post('/', validate(createEventSchema), createEvent);
router.post('/check-conflicts', validate(checkConflictsSchema), checkEventConflicts);
router.get('/stats', getEventStats);
router.get('/weekly-services', getWeeklyServices);
router.get('/:id/reservation', validate(eventIdParamSchema, 'params'), getEventReservation);
router.get('/:id', validate(eventIdParamSchema, 'params'), getEventById);
router.put(
  '/:id',
  validate(eventIdParamSchema, 'params'),
  validate(updateEventSchema),
  updateEvent
);
router.delete('/:id', validate(eventIdParamSchema, 'params'), deleteEvent);
router.patch(
  '/:id/status',
  validate(eventIdParamSchema, 'params'),
  validate(updateEventStatusSchema),
  updateEventStatus
);
router.put(
  '/:id/quote',
  validate(eventIdParamSchema, 'params'),
  validate(updateEventQuoteSchema),
  updateEventQuote
);

// Historial de auditoría de evento
router.get('/:id/history', validate(eventIdParamSchema, 'params'), getEventHistory);
router.post(
  '/:id/history',
  validate(eventIdParamSchema, 'params'),
  validate(createEventHistorySchema),
  createEventHistory
);

// Recordatorios / Citas de evento
router.get('/:id/reminders', validate(eventIdParamSchema, 'params'), getEventReminders);
router.post(
  '/:id/reminders',
  validate(eventIdParamSchema, 'params'),
  validate(createEventReminderSchema),
  createEventReminder
);
router.put(
  '/:id/reminders/:reminderId',
  validate(eventReminderParamsSchema, 'params'),
  validate(updateEventReminderSchema),
  updateEventReminder
);
router.delete(
  '/:id/reminders/:reminderId',
  validate(eventReminderParamsSchema, 'params'),
  deleteEventReminder
);
router.patch(
  '/:id/reminders/:reminderId/toggle',
  validate(eventReminderParamsSchema, 'params'),
  validate(toggleEventReminderSchema),
  toggleEventReminder
);

// Checklist / Evaluación de evento
router.get('/:id/checklist', validate(eventIdParamSchema, 'params'), getEventChecklist);
router.put(
  '/:id/checklist',
  validate(eventIdParamSchema, 'params'),
  validate(saveEventChecklistSchema),
  saveEventChecklist
);

export default router;
