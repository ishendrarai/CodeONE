/**
 * src/routes/coachRoutes.js
 * Layer: Routes / HTTP Endpoints
 * Responsibility: Mounts protected Coach conversation endpoints with strict per-user limits.
 */

const express = require('express');
const router = express.Router();
const coachController = require('../controllers/coachController');
const authMiddleware = require('../middleware/authMiddleware');
const { coachLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validationMiddleware');
const { coachConversationSchema, uuidParamSchema } = require('../utils/validators');

router.use(authMiddleware);
router.use(coachLimiter);

router.get('/conversations', coachController.listConversations);
router.post('/conversations', validate(coachConversationSchema), coachController.createConversation);
router.get('/conversations/:id', validate(uuidParamSchema, 'params'), coachController.getConversation);
router.post(
  '/conversations/:id/messages',
  validate(uuidParamSchema, 'params'),
  coachController.sendMessage
);

module.exports = router;
