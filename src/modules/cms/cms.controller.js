const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const cmsService = require('./cms.service');

const listCategories = asyncHandler(async (req, res) => {
  const data = await cmsService.listCategories();
  return sendSuccess(res, { data });
});

const createCategory = asyncHandler(async (req, res) => {
  const data = await cmsService.createCategory(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'CMS category created.',
    data,
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const data = await cmsService.updateCategory(Number(req.params.id), req.body);
  return sendSuccess(res, { message: 'CMS category updated.', data });
});

const updateCategoryStatus = asyncHandler(async (req, res) => {
  const data = await cmsService.updateCategoryStatus(
    Number(req.params.id),
    req.body.isActive
  );
  return sendSuccess(res, { message: 'CMS category status updated.', data });
});

const listCategoryValues = asyncHandler(async (req, res) => {
  const data = await cmsService.listCategoryValues(Number(req.params.id));
  return sendSuccess(res, { data });
});

const createValue = asyncHandler(async (req, res) => {
  const data = await cmsService.createValue(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'CMS value created.',
    data,
  });
});

const updateValue = asyncHandler(async (req, res) => {
  const data = await cmsService.updateValue(Number(req.params.id), req.body);
  return sendSuccess(res, { message: 'CMS value updated.', data });
});

const updateValueStatus = asyncHandler(async (req, res) => {
  const data = await cmsService.updateValueStatus(
    Number(req.params.id),
    req.body.isActive
  );
  return sendSuccess(res, { message: 'CMS value status updated.', data });
});

const deleteValue = asyncHandler(async (req, res) => {
  const data = await cmsService.deleteValue(Number(req.params.id));
  return sendSuccess(res, { message: 'CMS value deleted.', data });
});

const getPublicMasterData = asyncHandler(async (req, res) => {
  const categoryCode = req.query.categoryCode ? String(req.query.categoryCode).trim() : null;
  const data = await cmsService.getActiveMasterData(categoryCode);
  return sendSuccess(res, { data });
});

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
  getPublicMasterData,
};
