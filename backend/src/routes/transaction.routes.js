import { Router } from 'express';

import { requireAuth } from '../middlewares/auth.js';
import { requireGroupMember } from '../middlewares/groupAccess.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createTransactionSchema,
  groupIdParamsSchema,
} from '../validators/transaction.validator.js';
import * as transactionController from '../controllers/transaction.controller.js';

const router = Router();

router.post(
  '/:groupId/transactions',
  requireAuth,
  validate({ params: groupIdParamsSchema, body: createTransactionSchema }),
  requireGroupMember({ param: 'groupId' }),
  asyncHandler(transactionController.createGroupTransaction)
);

export default router;
