const env = require('../../config/env');
const AppError = require('../errors/AppError');

function createRateLimiter({ windowMs = 60_000, max = 60, message = 'Too many requests. Please try again later.' } = {}) {
  const hits = new Map();

  // Periodic cleanup of expired entries to prevent unbounded memory growth
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs);
  if (timer.unref) timer.unref();

  return (req, res, next) => {
    if (env.nodeEnv === 'test') return next();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(new AppError(message, 429, 'RATE_LIMIT_EXCEEDED'));
    }
    return next();
  };
}

module.exports = { createRateLimiter };
