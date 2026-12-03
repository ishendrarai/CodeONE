/**
 * src/routes/index.js
 * Layer: Routes / Router Aggregator
 * Responsibility: Mounts all modular API resource routers under the /api/v1 versioned prefix.
 * Interaction: Imported and mounted into the Express pipeline in server/src/app.js.
 */

const express = require('express');
const router = express.Router();
const prisma = require('../config/database');

const authRoutes = require('./authRoutes');
const adminRoutes = require('./adminRoutes');
const userRoutes = require('./userRoutes');
const platformAccountRoutes = require('./platformAccountRoutes');
const problemRoutes = require('./problemRoutes');
const userProblemRoutes = require('./userProblemRoutes');
const submissionRoutes = require('./submissionRoutes');
const analyticsRoutes = require('./analyticsRoutes');
const contestRoutes = require('./contestRoutes');
const goalRoutes = require('./goalRoutes');
const notificationRoutes = require('./notificationRoutes');
const syncRoutes = require('./syncRoutes');
const coachRoutes = require('./coachRoutes');

router.use('/auth', authRoutes);
router.use('/admin', adminRoutes);
router.use('/users', userRoutes);
router.use('/platform-accounts', platformAccountRoutes);
router.use('/problems', problemRoutes);
router.use('/user-problems', userProblemRoutes);
router.use('/submissions', submissionRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/contests', contestRoutes);
router.use('/goals', goalRoutes);
router.use('/notifications', notificationRoutes);
router.use('/sync', syncRoutes);
router.use('/coach', coachRoutes);

// Health check endpoint
router.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      status: 'healthy',
      database: 'up',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  } catch {
    return res.status(503).json({
      status: 'unhealthy',
      database: 'down',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  }
});

module.exports = router;
