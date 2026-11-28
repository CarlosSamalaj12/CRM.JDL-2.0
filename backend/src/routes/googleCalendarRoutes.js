import { Router } from 'express';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  calendarInviteSchema,
  deleteReminderSchema,
} from '../validators/googleCalendarValidators.js';
import * as ctrl from '../controllers/googleCalendarController.js';

// Rutas de API protegidas montadas en /api/calendar
const calendarRouter = Router();
calendarRouter.use(authenticate);

calendarRouter.post('/invite', validate(calendarInviteSchema), ctrl.inviteCalendarReminder);
calendarRouter.post('/delete-reminder', validate(deleteReminderSchema), ctrl.deleteCalendarReminder);

// Rutas OAuth2 montadas en /auth (redirección directa de Google OAuth)
export const googleAuthRouter = Router();
googleAuthRouter.get('/google', ctrl.startGoogleAuth);
googleAuthRouter.get('/google/callback', ctrl.handleGoogleAuthCallback);
googleAuthRouter.get('/google/sync', ctrl.syncGoogleCalendar);

export default calendarRouter;
