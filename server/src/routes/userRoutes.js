/**
 * src/routes/userRoutes.js
 * Layer: Routes / HTTP Endpoints
 * Responsibility: Mounts /api/v1/users endpoints for user profile and settings.
 * Interaction: Protected by authMiddleware; delegates to userController.
 */

const express = require('express');
const Joi = require('joi');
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
router.post('/me/authenticator/setup', userController.setupAuthenticator);
router.post(
  '/me/authenticator/verify',
  validate(
    Joi.object({
      setupToken: Joi.string().trim().min(10).required(),
      code: Joi.string().trim().pattern(/^\d{6}$/).required(),
    })
  ),
  userController.verifyAuthenticator
);
router.delete('/me/authenticator', userController.disableAuthenticator);
router.delete('/me', validate(accountDeleteSchema), userController.deleteMe);

module.exports = router;
