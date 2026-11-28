import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  bulkImportCompaniesSchema,
  bulkImportManagersSchema,
} from '../validators/companiesValidators.js';
import * as companiesController from '../controllers/companiesController.js';

const router = Router();

router.use(authenticate, authorizeRoles('admin'));

router.post('/companies', validate(bulkImportCompaniesSchema), companiesController.bulkImportCompanies);
router.post('/managers', validate(bulkImportManagersSchema), companiesController.bulkImportManagers);

export default router;
