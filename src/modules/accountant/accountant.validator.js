const { z } = require('zod');

const clearanceSchema = z.object({
  decision: z.enum(['CLEARED', 'ON_HOLD']),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

module.exports = { clearanceSchema };
