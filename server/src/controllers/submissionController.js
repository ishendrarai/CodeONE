/**
 * src/controllers/submissionController.js
 * Layer: Controllers / HTTP Transport
 * Responsibility: Handles the caller's submission history and imports.
 * Interaction: Receives HTTP request, extracts req.user.sub, delegates to submissionService.
 */

const submissionService = require('../services/submissionService');
const AppError = require('../utils/appError');
const { ERROR_CODES } = require('../utils/constants');

async function getSubmissions(req, res, next) {
  try {
    const { platform, verdict, page = 1, limit = 20 } = req.query;
    const result = await submissionService.getSubmissions(
      req.user.sub,
      { platform, verdict },
      { page: parseInt(page, 10), limit: parseInt(limit, 10) }
    );
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function importSubmissions(req, res, next) {
  try {
    if (!req.is('application/octet-stream')) {
      throw new AppError('Send the file as application/octet-stream.', 415, ERROR_CODES.VALIDATION_ERROR);
    }
    const { platform, format } = req.query;
    const result = await submissionService.recordBatchSubmissions(req.user.sub, platform, format, req.body);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSubmissions,
  importSubmissions,
};

