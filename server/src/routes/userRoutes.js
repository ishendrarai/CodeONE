/**
 * src/routes/userRoutes.js
 * Layer: Routes / HTTP Endpoints
 * Responsibility: Mounts /api/v1/users endpoints for user profile and settings.
 * Interaction: Protected by authMiddleware; delegates to userController.
 */

const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');
const validate = require('../middleware/validationMiddleware');
const {
  accountDeleteSchema,
  exportQuerySchema,
  securityActivityQuerySchema,
  uuidParamSchema,
} = require('../utils/validators');

router.use(authMiddleware);

router.get('/me', userController.getMe);
router.patch('/me', userController.updateMe);
router.get('/me/sessions', userController.getSessions);
router.delete('/me/sessions/:id', validate(uuidParamSchema, 'params'), userController.revokeSession);
router.delete('/me/sessions', userController.revokeOtherSessions);
router.get(
  '/me/security-activity',
  validate(securityActivityQuerySchema, 'query'),
  userController.getSecurityActivity
);
router.get('/me/export', validate(exportQuerySchema, 'query'), userController.exportMe);
router.delete('/me', validate(accountDeleteSchema), userController.deleteMe);

module.exports = router;
