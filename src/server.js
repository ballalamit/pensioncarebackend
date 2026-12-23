const env = require('./config/env');
const { getPool, closePool } = require('./config/db');
const createApp = require('./app');

async function startServer() {
  env.validateProductionConfig();
  const app = createApp();

  try {
    await getPool();
    console.info(`[DB] Connected to ${env.db.server}/${env.db.database}`);
  } catch (err) {
    console.warn(`[DB] Initial connection warning: ${err.message}`);
  }

  const server = app.listen(env.port, () => {
    console.info(
      `[Server] pensioncarebackend listening on port ${env.port} (${env.nodeEnv}) at ${env.apiPrefix}`
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`[Server] ${signal} received, shutting down gracefully...`);
    const forceTimer = setTimeout(() => {
      console.error('[Server] Forced exit after shutdown timeout.');
      process.exit(1);
    }, 10_000);
    if (forceTimer.unref) forceTimer.unref();

    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('[UnhandledRejection]', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('[UncaughtException]', err);
    shutdown('uncaughtException');
  });
}

startServer();
