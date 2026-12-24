const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { query } = require('./config/db');
const { notFoundHandler, errorHandler } = require('./core/middleware/error.middleware');
const { createRateLimiter } = require('./core/middleware/rateLimit.middleware');

const authRoutes = require('./modules/auth/auth.routes');
const configRoutes = require('./modules/config/config.routes');
const pensionerRoutes = require('./modules/pensioner/pensioner.routes');
const applicationsRoutes = require('./modules/applications/applications.routes');
const aadhaarRoutes = require('./modules/aadhaar/aadhaar.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const accountantRoutes = require('./modules/accountant/accountant.routes');
const notificationsRoutes = require('./modules/notifications/notifications.routes');

function createApp() {
  const app = express();

  const corsOptions = {
    origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'ngrok-skip-browser-warning',
    ],
    exposedHeaders: ['Content-Disposition'],
    optionsSuccessStatus: 204,
  };

  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  app.get('/health', async (req, res) => {
    try {
      await query('SELECT 1 AS ok');
      return res.status(200).json({
        success: true,
        service: 'pensioncarebackend',
        db: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(503).json({
        success: false,
        service: 'pensioncarebackend',
        db: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  });

  const authRateLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });

  const api = express.Router();
  api.use('/auth', authRateLimiter, authRoutes);
  api.use('/', configRoutes);
  api.use('/pensioner/applications', applicationsRoutes);
  api.use('/pensioner/notifications', notificationsRoutes);
  api.use('/pensioner', pensionerRoutes);
  api.use('/notifications', notificationsRoutes);
  api.use('/aadhaar', aadhaarRoutes);
  api.use('/admin', adminRoutes);
  api.use('/accountant', accountantRoutes);

  app.use(env.apiPrefix, api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
