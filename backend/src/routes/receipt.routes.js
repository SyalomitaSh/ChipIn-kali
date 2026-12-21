import { Router } from 'express';

import { requireAuth } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { uploadReceipt } from '../middlewares/uploadReceipt.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { groupIdParamsSchema } from '../validators/receipt.validator.js';
import * as receiptController from '../controllers/receipt.controller.js';

const router = Router();

router.post(
  '/:groupId/receipts',
  requireAuth,
  validate({ params: groupIdParamsSchema }),
  uploadReceipt,
  asyncHandler(receiptController.uploadGroupReceipt)
);

export default router;
