/**
 * src/routes/submissionRoutes.js
 * Layer: Routes / HTTP Endpoints
 * Responsibility: Mounts /api/v1/submissions endpoint for submission history and manual imports.
 * Interaction: Protected by authMiddleware; delegates to submissionController.
 */

const express = require('express');
const router = express.Router();
const submissionController = require('../controllers/submissionController');
const authMiddleware = require('../middleware/authMiddleware');

router.use(authMiddleware);

router.get('/', submissionController.getSubmissions);
router.post(
  '/import',
  express.raw({ type: 'application/octet-stream', limit: '100kb', inflate: false }),
  submissionController.importSubmissions
);

module.exports = router;

