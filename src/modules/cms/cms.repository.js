const { query } = require('../../config/db');

async function getAllCategories() {
  const result = await query(
    `SELECT c.category_id,
            c.category_code,
            c.category_name,
            c.category_name_mr,
            c.description,
            c.is_system_managed,
            c.is_active,
            c.created_on,
            c.updated_on,
            (SELECT COUNT(*) FROM dbo.cms_values v WHERE v.category_id = c.category_id) AS total_values,
            (SELECT COUNT(*) FROM dbo.cms_values v WHERE v.category_id = c.category_id AND v.is_active = 1) AS active_values
     FROM dbo.cms_categories c
     ORDER BY c.category_name ASC, c.category_id ASC`
  );
  return result.recordset || [];
}

async function getCategoryById(categoryId) {
  const result = await query(
    `SELECT category_id, category_code, category_name, category_name_mr, description,
            is_system_managed, is_active, created_on, updated_on
     FROM dbo.cms_categories
     WHERE category_id = @CategoryId`,
    { CategoryId: categoryId }
  );
  return result.recordset[0] || null;
}

async function getCategoryByCode(categoryCode) {
  const result = await query(
    `SELECT category_id, category_code, category_name, category_name_mr, description,
            is_system_managed, is_active, created_on, updated_on
     FROM dbo.cms_categories
     WHERE category_code = @CategoryCode`,
    { CategoryCode: String(categoryCode).toUpperCase() }
  );
  return result.recordset[0] || null;
}

async function createCategory({
  categoryCode,
  categoryName,
  categoryNameMr = null,
  description = null,
  isActive = true,
}) {
  const result = await query(
    `INSERT INTO dbo.cms_categories
        (category_code, category_name, category_name_mr, description, is_system_managed, is_active)
     OUTPUT INSERTED.*
     VALUES
        (@CategoryCode, @CategoryName, @CategoryNameMr, @Description, 0, @IsActive)`,
    {
      CategoryCode: categoryCode.toUpperCase(),
      CategoryName: categoryName,
      CategoryNameMr: categoryNameMr || null,
      Description: description || null,
      IsActive: isActive ? 1 : 0,
    }
  );
  return result.recordset[0] || null;
}

async function updateCategory(
  categoryId,
  { categoryCode, categoryName, categoryNameMr = null, description = null, isActive }
) {
  const result = await query(
    `UPDATE dbo.cms_categories
     SET category_code = @CategoryCode,
         category_name = @CategoryName,
         category_name_mr = @CategoryNameMr,
         description = @Description,
         is_active = @IsActive,
         updated_on = SYSDATETIME()
     OUTPUT INSERTED.*
     WHERE category_id = @CategoryId`,
    {
      CategoryId: categoryId,
      CategoryCode: categoryCode.toUpperCase(),
      CategoryName: categoryName,
      CategoryNameMr: categoryNameMr || null,
      Description: description || null,
      IsActive: isActive ? 1 : 0,
    }
  );
  return result.recordset[0] || null;
}

async function updateCategoryStatus(categoryId, isActive) {
  const result = await query(
    `UPDATE dbo.cms_categories
     SET is_active = @IsActive,
         updated_on = SYSDATETIME()
     OUTPUT INSERTED.*
     WHERE category_id = @CategoryId`,
    {
      CategoryId: categoryId,
      IsActive: isActive ? 1 : 0,
    }
  );
  return result.recordset[0] || null;
}

async function getValuesByCategoryId(categoryId) {
  const result = await query(
    `SELECT v.value_id,
            v.category_id,
            v.value_code,
            v.value_label,
            v.value_label_mr,
            v.display_order,
            v.is_system_managed,
            v.is_active,
            v.created_on,
            v.updated_on
     FROM dbo.cms_values v
     WHERE v.category_id = @CategoryId
     ORDER BY v.display_order ASC, v.value_label ASC`,
    { CategoryId: categoryId }
  );
  return result.recordset || [];
}

async function getValueById(valueId) {
  const result = await query(
    `SELECT v.*, c.category_code
     FROM dbo.cms_values v
     INNER JOIN dbo.cms_categories c ON c.category_id = v.category_id
     WHERE v.value_id = @ValueId`,
    { ValueId: valueId }
  );
  return result.recordset[0] || null;
}

async function getValueByCode(categoryId, valueCode) {
  const result = await query(
    `SELECT value_id, category_id, value_code
     FROM dbo.cms_values
     WHERE category_id = @CategoryId AND value_code = @ValueCode`,
    { CategoryId: categoryId, ValueCode: valueCode.toUpperCase() }
  );
  return result.recordset[0] || null;
}

async function createValue({
  categoryId,
  valueCode,
  valueLabel,
  valueLabelMr = null,
  displayOrder = 1,
  isActive = true,
}) {
  const result = await query(
    `INSERT INTO dbo.cms_values
        (category_id, value_code, value_label, value_label_mr, display_order, is_system_managed, is_active)
     OUTPUT INSERTED.*
     VALUES
        (@CategoryId, @ValueCode, @ValueLabel, @ValueLabelMr, @DisplayOrder, 0, @IsActive)`,
    {
      CategoryId: categoryId,
      ValueCode: valueCode.toUpperCase(),
      ValueLabel: valueLabel,
      ValueLabelMr: valueLabelMr || null,
      DisplayOrder: displayOrder,
      IsActive: isActive ? 1 : 0,
    }
  );
  return result.recordset[0] || null;
}

async function updateValue(
  valueId,
  { valueCode, valueLabel, valueLabelMr = null, displayOrder = 1, isActive = true }
) {
  const result = await query(
    `UPDATE dbo.cms_values
     SET value_code = @ValueCode,
         value_label = @ValueLabel,
         value_label_mr = @ValueLabelMr,
         display_order = @DisplayOrder,
         is_active = @IsActive,
         updated_on = SYSDATETIME()
     OUTPUT INSERTED.*
     WHERE value_id = @ValueId`,
    {
      ValueId: valueId,
      ValueCode: valueCode.toUpperCase(),
      ValueLabel: valueLabel,
      ValueLabelMr: valueLabelMr || null,
      DisplayOrder: displayOrder,
      IsActive: isActive ? 1 : 0,
    }
  );
  return result.recordset[0] || null;
}

async function updateValueStatus(valueId, isActive) {
  const result = await query(
    `UPDATE dbo.cms_values
     SET is_active = @IsActive,
         updated_on = SYSDATETIME()
     OUTPUT INSERTED.*
     WHERE value_id = @ValueId`,
    {
      ValueId: valueId,
      IsActive: isActive ? 1 : 0,
    }
  );
  return result.recordset[0] || null;
}

async function deleteValue(valueId) {
  const result = await query(
    `DELETE FROM dbo.cms_values
     OUTPUT DELETED.*
     WHERE value_id = @ValueId`,
    { ValueId: valueId }
  );
  return result.recordset[0] || null;
}

async function syncStateMaster(stateCode, stateName, isActive) {
  await query(
    `MERGE dbo.state AS target
     USING (SELECT @StateCode AS StateCode) AS src
     ON target.StateCode = src.StateCode
     WHEN MATCHED THEN
        UPDATE SET StateName = @StateName, Status = @Status
     WHEN NOT MATCHED AND @Status = 1 THEN
        INSERT (StateName, StateCode, Status)
        VALUES (@StateName, @StateCode, 1);`,
    {
      StateCode: stateCode.toUpperCase(),
      StateName: stateName,
      Status: isActive ? 1 : 0,
    }
  );
}

async function getActiveMasterData(categoryCode = null) {
  const result = await query(
    `SELECT c.category_code,
            c.category_name,
            c.category_name_mr,
            v.value_id,
            v.value_code,
            v.value_label,
            v.value_label_mr,
            v.display_order
     FROM dbo.cms_categories c
     INNER JOIN dbo.cms_values v ON v.category_id = c.category_id
     WHERE c.is_active = 1
       AND v.is_active = 1
       AND (@CategoryCode IS NULL OR c.category_code = @CategoryCode)
     ORDER BY c.category_code ASC, v.display_order ASC, v.value_label ASC`,
    { CategoryCode: categoryCode ? String(categoryCode).toUpperCase() : null }
  );
  return result.recordset || [];
}

module.exports = {
  getAllCategories,
  getCategoryById,
  getCategoryByCode,
  createCategory,
  updateCategory,
  updateCategoryStatus,
  getValuesByCategoryId,
  getValueById,
  getValueByCode,
  createValue,
  updateValue,
  updateValueStatus,
  deleteValue,
  syncStateMaster,
  getActiveMasterData,
};
