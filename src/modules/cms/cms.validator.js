const { z } = require('zod');

const codeRegex = /^[A-Z0-9_]{2,60}$/;

const createCategorySchema = z.object({
  categoryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(codeRegex, 'Use 2-60 uppercase letters, digits, or underscores.'),
  categoryName: z.string().trim().min(2).max(150),
  categoryNameMr: z.string().trim().max(150).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const updateCategorySchema = createCategorySchema;

const statusSchema = z.object({
  isActive: z.boolean(),
});

const createValueSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  valueCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{1,80}$/, 'Use uppercase letters, digits, or underscores.'),
  valueLabel: z.string().trim().min(1).max(200),
  valueLabelMr: z.string().trim().max(200).optional().nullable(),
  displayOrder: z.coerce.number().int().min(1).max(9999).optional().default(1),
  isActive: z.boolean().optional().default(true),
});

const updateValueSchema = z.object({
  valueCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{1,80}$/, 'Use uppercase letters, digits, or underscores.'),
  valueLabel: z.string().trim().min(1).max(200),
  valueLabelMr: z.string().trim().max(200).optional().nullable(),
  displayOrder: z.coerce.number().int().min(1).max(9999).optional().default(1),
  isActive: z.boolean().optional().default(true),
});

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  statusSchema,
  createValueSchema,
  updateValueSchema,
};
