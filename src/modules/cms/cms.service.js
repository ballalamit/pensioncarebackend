const AppError = require('../../core/errors/AppError');
const cmsRepository = require('./cms.repository');

function mapCategory(row) {
  return {
    categoryId: row.category_id,
    categoryCode: row.category_code,
    categoryName: row.category_name,
    categoryNameMr: row.category_name_mr || '',
    description: row.description || '',
    isSystemManaged: Boolean(row.is_system_managed),
    isActive: Boolean(row.is_active),
    totalValues: Number(row.total_values ?? 0),
    activeValues: Number(row.active_values ?? 0),
    createdAt: row.created_on || null,
    updatedAt: row.updated_on || null,
  };
}

function mapValue(row) {
  return {
    valueId: row.value_id,
    categoryId: row.category_id,
    valueCode: row.value_code,
    valueLabel: row.value_label,
    valueLabelMr: row.value_label_mr || '',
    displayOrder: Number(row.display_order ?? 1),
    isSystemManaged: Boolean(row.is_system_managed),
    isActive: Boolean(row.is_active),
    createdAt: row.created_on || null,
    updatedAt: row.updated_on || null,
  };
}

async function listCategories() {
  const rows = await cmsRepository.getAllCategories();
  return rows.map(mapCategory);
}

async function createCategory(payload) {
  const existing = await cmsRepository.getCategoryByCode(payload.categoryCode);
  if (existing) {
    throw new AppError('Category code already exists.', 409, 'CMS_CATEGORY_EXISTS');
  }
  const created = await cmsRepository.createCategory(payload);
  return mapCategory({ ...created, total_values: 0, active_values: 0 });
}

async function updateCategory(categoryId, payload) {
  const existing = await cmsRepository.getCategoryById(categoryId);
  if (!existing) {
    throw new AppError('CMS category not found.', 404, 'CMS_CATEGORY_NOT_FOUND');
  }
  if (existing.is_system_managed && existing.category_code !== payload.categoryCode.toUpperCase()) {
    throw new AppError(
      'System-managed category code cannot be changed.',
      400,
      'CMS_SYSTEM_PROTECTED'
    );
  }
  const duplicate = await cmsRepository.getCategoryByCode(payload.categoryCode);
  if (duplicate && duplicate.category_id !== categoryId) {
    throw new AppError('Category code already exists.', 409, 'CMS_CATEGORY_EXISTS');
  }
  const updated = await cmsRepository.updateCategory(categoryId, payload);
  return mapCategory(updated);
}

async function updateCategoryStatus(categoryId, isActive) {
  const existing = await cmsRepository.getCategoryById(categoryId);
  if (!existing) {
    throw new AppError('CMS category not found.', 404, 'CMS_CATEGORY_NOT_FOUND');
  }
  const updated = await cmsRepository.updateCategoryStatus(categoryId, isActive);
  return mapCategory(updated);
}

async function listCategoryValues(categoryId) {
  const category = await cmsRepository.getCategoryById(categoryId);
  if (!category) {
    throw new AppError('CMS category not found.', 404, 'CMS_CATEGORY_NOT_FOUND');
  }
  const rows = await cmsRepository.getValuesByCategoryId(categoryId);
  return {
    category: mapCategory(category),
    items: rows.map(mapValue),
  };
}

async function createValue(payload) {
  const category = await cmsRepository.getCategoryById(payload.categoryId);
  if (!category) {
    throw new AppError('CMS category not found.', 404, 'CMS_CATEGORY_NOT_FOUND');
  }
  const dup = await cmsRepository.getValueByCode(payload.categoryId, payload.valueCode);
  if (dup) {
    throw new AppError('Value code already exists in this category.', 409, 'CMS_VALUE_EXISTS');
  }
  const created = await cmsRepository.createValue(payload);
  if (category.category_code === 'STATE') {
    await cmsRepository.syncStateMaster(created.value_code, created.value_label, created.is_active);
  }
  return mapValue(created);
}

async function updateValue(valueId, payload) {
  const existing = await cmsRepository.getValueById(valueId);
  if (!existing) {
    throw new AppError('CMS value not found.', 404, 'CMS_VALUE_NOT_FOUND');
  }
  if (existing.is_system_managed && existing.value_code !== payload.valueCode.toUpperCase()) {
    throw new AppError(
      'System-managed value code cannot be modified.',
      400,
      'CMS_SYSTEM_PROTECTED'
    );
  }
  const dup = await cmsRepository.getValueByCode(existing.category_id, payload.valueCode);
  if (dup && dup.value_id !== valueId) {
    throw new AppError('Value code already exists in this category.', 409, 'CMS_VALUE_EXISTS');
  }
  const updated = await cmsRepository.updateValue(valueId, payload);
  if (existing.category_code === 'STATE') {
    await cmsRepository.syncStateMaster(updated.value_code, updated.value_label, updated.is_active);
  }
  return mapValue(updated);
}

async function updateValueStatus(valueId, isActive) {
  const existing = await cmsRepository.getValueById(valueId);
  if (!existing) {
    throw new AppError('CMS value not found.', 404, 'CMS_VALUE_NOT_FOUND');
  }
  const updated = await cmsRepository.updateValueStatus(valueId, isActive);
  if (existing.category_code === 'STATE') {
    await cmsRepository.syncStateMaster(updated.value_code, updated.value_label, updated.is_active);
  }
  return mapValue(updated);
}

async function deleteValue(valueId) {
  const existing = await cmsRepository.getValueById(valueId);
  if (!existing) {
    throw new AppError('CMS value not found.', 404, 'CMS_VALUE_NOT_FOUND');
  }
  if (existing.is_system_managed) {
    throw new AppError(
      'System-managed CMS values cannot be deleted; disable them instead.',
      400,
      'CMS_SYSTEM_PROTECTED'
    );
  }
  await cmsRepository.deleteValue(valueId);
  if (existing.category_code === 'STATE') {
    await cmsRepository.syncStateMaster(existing.value_code, existing.value_label, false);
  }
  return { deleted: true, valueId };
}

async function getActiveMasterData(categoryCode = null) {
  const rows = await cmsRepository.getActiveMasterData(categoryCode);
  const grouped = {};
  for (const row of rows) {
    if (!grouped[row.category_code]) {
      grouped[row.category_code] = {
        categoryCode: row.category_code,
        categoryName: row.category_name,
        categoryNameMr: row.category_name_mr || '',
        values: [],
      };
    }
    grouped[row.category_code].values.push({
      valueId: row.value_id,
      valueCode: row.value_code,
      valueLabel: row.value_label,
      valueLabelMr: row.value_label_mr || '',
      displayOrder: Number(row.display_order ?? 1),
    });
  }
  return categoryCode
    ? grouped[String(categoryCode).toUpperCase()]?.values || []
    : grouped;
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  updateCategoryStatus,
  listCategoryValues,
  createValue,
  updateValue,
  updateValueStatus,
  deleteValue,
  getActiveMasterData,
};
