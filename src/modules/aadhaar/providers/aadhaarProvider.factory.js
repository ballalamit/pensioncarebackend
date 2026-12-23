const env = require('../../../config/env');
const MockAadhaarProvider = require('./mockAadhaar.provider');

const providers = {
  mock: () => new MockAadhaarProvider(),
};

function getAadhaarProvider(name = env.aadhaar.provider) {
  const factory = providers[String(name || 'mock').toLowerCase()];
  if (!factory) {
    throw new Error(`Unsupported Aadhaar provider: ${name}`);
  }
  return factory();
}

module.exports = { getAadhaarProvider };
