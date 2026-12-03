/**
 * src/controllers/analyticsController.js
 * Layer: Controllers / HTTP Transport
 * Responsibility: Handles analytics dashboard queries, streaks, 365-day heatmaps,
 *                 platform breakdowns, and Level 1 topic weakness insights.
 * Interaction: Receives HTTP request, delegates to analyticsService, streakService, and weaknessDetectionService.
 */

const analyticsService = require('../services/analyticsService');
const streakService = require('../services/streakService');
const AppError = require('../utils/appError');
const { ERROR_CODES } = require('../utils/constants');
const weaknessDetectionService = require('../services/weaknessDetectionService');

async function getDashboard(req, res, next) {
  try {
    const summary = await analyticsService.getDashboardSummary(req.user.sub, {
      fallbackTimezone: req.get('x-timezone'),
    });
    return res.status(200).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

async function getStreaks(req, res, next) {
  try {
    const { year } = req.query;
    if (year !== undefined && (typeof year !== 'string' || !/^[1-9]\d{3}$/.test(year))) {
      throw new AppError('year must be a four-digit year.', 400, ERROR_CODES.VALIDATION_ERROR);
    }
    const data = await streakService.getStreakSummary(req.user.sub, {
      year: year === undefined ? undefined : Number(year),
      fallbackTimezone: req.get('x-timezone'),
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function getPlatformAnalytics(req, res, next) {
  try {
    const analytics = await analyticsService.getPlatformAnalytics(req.user.sub, req.params.platform);
    return res.status(200).json({ success: true, data: analytics });
  } catch (err) {
    next(err);
  }
}

async function getRatings(req, res, next) {
  try {
    const ratings = await analyticsService.getRatingTrajectories(req.user.sub, req.query.platform);
    return res.status(200).json({ success: true, data: ratings });
  } catch (err) {
    next(err);
  }
}

async function getTopics(req, res, next) {
  try {
    const weakTopics = await weaknessDetectionService.detectWeakTopics(req.user.sub);
    const recommendations = await weaknessDetectionService.getDailyRecommendations(req.user.sub);
    return res.status(200).json({
      success: true,
      data: {
        weakTopics,
        recommendations,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getStreaks,
  getPlatformAnalytics,
  getRatings,
  getTopics,
};
