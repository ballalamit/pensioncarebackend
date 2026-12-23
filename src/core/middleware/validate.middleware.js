const AppError = require('../errors/AppError');

function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError('Validation failed.', 400, 'VALIDATION_ERROR', details));
    }
    req[target] = result.data;
    return next();
  };
}

module.exports = validate;
