const AppError = require('../errors/AppError');
const configService = require('../../modules/config/config.service');

async function requireOpenWindow(req, res, next) {
  try {
    const windowInfo = await configService.getVerificationWindow();
    if (!windowInfo.isOpen) {
      return next(
        new AppError(
          windowInfo.message || 'The annual life verification window is currently closed.',
          403,
          'VERIFICATION_WINDOW_CLOSED',
          {
            openingDate: windowInfo.openingDate,
            closingDate: windowInfo.closingDate,
            year: windowInfo.year,
          }
        )
      );
    }
    req.verificationWindow = windowInfo;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { requireOpenWindow };
