import { Router } from 'express';
import {
  getCategories,
  createAppliance,
  getAppliances,
  getApplianceById,
  updateAppliance,
  deleteAppliance,
  addWarranty,
  updateWarranty,
  deleteWarranty,
  addServiceRecord,
  updateServiceRecord,
  deleteServiceRecord
} from './appliance.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember, requireHouseholdRole } from '../../middleware/householdAuth.js';

// Router for centralized appliance categories
export const categoryRouter = Router();
categoryRouter.use(authenticate);
categoryRouter.get('/', getCategories);

// Router for household appliances
const applianceRouter = Router();
applianceRouter.use(authenticate);

// 1. Appliance CRUD
applianceRouter.get('/:householdId/appliances', requireHouseholdMember, getAppliances);
applianceRouter.post('/:householdId/appliances', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), createAppliance);
applianceRouter.get('/:householdId/appliances/:applianceId', requireHouseholdMember, getApplianceById);
applianceRouter.patch('/:householdId/appliances/:applianceId', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), updateAppliance);
applianceRouter.delete('/:householdId/appliances/:applianceId', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), deleteAppliance);

// 2. Appliance Warranties
applianceRouter.post(
  '/:householdId/appliances/:applianceId/warranties',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  addWarranty
);
applianceRouter.patch(
  '/:householdId/appliances/:applianceId/warranties/:warrantyId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateWarranty
);
applianceRouter.delete(
  '/:householdId/appliances/:applianceId/warranties/:warrantyId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteWarranty
);

// 3. Appliance Service History
applianceRouter.post(
  '/:householdId/appliances/:applianceId/services',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  addServiceRecord
);
applianceRouter.patch(
  '/:householdId/appliances/:applianceId/services/:serviceId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateServiceRecord
);
applianceRouter.delete(
  '/:householdId/appliances/:applianceId/services/:serviceId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteServiceRecord
);

export default applianceRouter;
