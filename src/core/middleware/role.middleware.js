const AppError = require('../errors/AppError');

function normalizeRole(role) {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'PENSIONER' || upper === 'EMPLOYEE' || upper === 'USER') return 'USER';
  return upper;
}

function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map(normalizeRole);
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    const userRole = normalizeRole(req.user.roleCode || req.user.roleName);
    if (!normalizedAllowed.includes(userRole)) {
      return next(
        new AppError(
          'You do not have permission to access this resource.',
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

module.exports = {
  normalizeRole,
  requireRole,
};
