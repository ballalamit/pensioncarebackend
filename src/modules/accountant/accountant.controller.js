const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const accountantService = require('./accountant.service');

const getDashboard = asyncHandler(async (req, res) => {
  const data = await accountantService.getDashboard(req.query.year);
  return sendSuccess(res, { data });
});

const listRecords = asyncHandler(async (req, res) => {
  const data = await accountantService.listRecords(req.query);
  return sendSuccess(res, { data: data.items, meta: data.pagination });
});

const exportCsv = asyncHandler(async (req, res) => {
  const csv = await accountantService.exportRecordsCsv(req.query);
  const year = req.query.year || new Date().getFullYear();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="mmrda-life-verification-${year}.csv"`
  );
  return res.status(200).send(csv);
});

const recordClearance = asyncHandler(async (req, res) => {
  const data = await accountantService.recordClearance(
    req.user,
    req.params.applicationNumber,
    req.body
  );
  return sendSuccess(res, {
    message: `Accountant clearance marked as ${req.body.decision}.`,
    data,
  });
});

module.exports = {
  getDashboard,
  listRecords,
  exportCsv,
  recordClearance,
};
