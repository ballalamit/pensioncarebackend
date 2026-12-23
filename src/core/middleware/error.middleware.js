const AppError = require('../errors/AppError');
const env = require('../../config/env');

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const isAppError = err instanceof AppError;
  let statusCode = isAppError ? err.statusCode : 500;
  let code = isAppError ? err.code : 'INTERNAL_ERROR';
  let message = err.message || 'An unexpected error occurred.';
  let details = isAppError ? err.details : null;

  if (!isAppError && err && err.name === 'ZodError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed.';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (!isAppError && err && (err.code === 'ESOCKET' || err.code === 'ELOGIN' || err.code === 'ETIMEOUT')) {
    statusCode = 503;
    code = 'DATABASE_UNAVAILABLE';
    message = 'Database connection unavailable.';
  }

  if (statusCode >= 500 && env.nodeEnv !== 'test') {
    console.error('[Unhandled Error]', err);
  }

  res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(details ? { details } : {}),
    ...(env.nodeEnv === 'development' && statusCode >= 500 ? { stack: err.stack } : {}),
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
