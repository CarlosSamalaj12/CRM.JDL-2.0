import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  companyIdParamSchema,
  saveCompanySchema,
  saveQuickManagerSchema,
  toggleCompanyStatusSchema,
} from '../validators/companiesValidators.js';
import * as companiesController from '../controllers/companiesController.js';

const router = Router();

router.use(authenticate);

router.get('/', companiesController.listCompanies);
router.post('/', validate(saveCompanySchema), companiesController.saveCompany);
router.post(
  '/:id/managers',
  validate(companyIdParamSchema, 'params'),
  validate(saveQuickManagerSchema),
  companiesController.saveQuickManager
);
router.patch(
  '/:id/status',
  validate(companyIdParamSchema, 'params'),
  validate(toggleCompanyStatusSchema),
  companiesController.toggleCompanyStatus
);
router.delete(
  '/:id',
  authorizeRoles('admin'),
  validate(companyIdParamSchema, 'params'),
  companiesController.deleteCompany
);

export default router;
