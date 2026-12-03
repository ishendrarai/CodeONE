/**
 * src/app.js
 * Layer: Application Core / Express Bootstrap
 * Responsibility: Configures Express middleware pipeline in deterministic security order:
 *                 helmet -> cors -> express.json -> requestLogger -> generalLimiter -> /api/v1 -> errorHandler.
 * Interaction: Exported for runtime server startup and Supertest integration test suites.
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const routes = require('./routes');
const requestLogger = require('./middleware/logger');
const { generalLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');
const configurePassport = require('./config/passport');
const prisma = require('./config/database');

const app = express();
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// CORS allowlist configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);

// Body and Cookie parsers
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser(process.env.COOKIE_SECRET));

// Observability and Rate limiting
app.use(requestLogger);
app.use('/api', generalLimiter);

// Passport OAuth initialization
const passport = configurePassport();
app.use(passport.initialize());

// Root health check endpoint
app.get('/health', async (req, res) => {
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

// Mount modular API under /api/v1
app.use('/api/v1', routes);

// 404 handler for unmatched routes in standard error format
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
});

// Global centralized error handler (must be registered last)
app.use(errorHandler);

module.exports = app;
