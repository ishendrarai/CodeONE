/**
 * src/controllers/contestController.js
 * Layer: Controllers / HTTP Transport
 * Responsibility: Handles upcoming and past contest calendar listings and user contest participations.
 * Interaction: Receives HTTP request, delegates to contestService.
 */

const contestService = require('../services/contestService');

async function getContests(req, res, next) {
  try {
    const { upcoming, platform, limit } = req.query;
    const contests = await contestService.getUpcomingContests({
      userId: req.user.sub,
      upcoming: upcoming === 'true',
      platform,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
    return res.status(200).json({ success: true, data: contests });
  } catch (err) {
    next(err);
  }
}

async function getUpcomingContests(req, res, next) {
  try {
    const { platform, limit } = req.query;
    const contests = await contestService.getUpcomingContests({
      userId: req.user.sub,
      platform,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
    return res.status(200).json({ success: true, data: contests });
  } catch (err) {
    next(err);
  }
}

async function setReminder(req, res, next) {
  try {
    const { contestId } = req.params;
    const { enabled } = req.body;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contestId)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'A valid contest ID is required.' },
      });
    }
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'The enabled field must be a boolean.' },
      });
    }
    const result = await contestService.setContestReminder(req.user.sub, contestId, enabled);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function getParticipations(req, res, next) {
  try {
    const participations = await contestService.getUserContestParticipations(req.user.sub, req.query);
    return res.status(200).json({ success: true, data: participations });
  } catch (err) {
    next(err);
  }
}

async function getGoogleCalendarLink(req, res, next) {
  try {
    const { contestId } = req.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contestId)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'A valid contest ID is required.' },
      });
    }
    const result = await contestService.getContestCalendarLink(contestId);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function addToGoogleCalendar(req, res, next) {
  try {
    const { contestId } = req.params;
    const { accessToken } = req.body || {};
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contestId)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'A valid contest ID is required.' },
      });
    }
    const result = await contestService.syncContestToGoogleCalendar(contestId, accessToken);
    return res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getContests,
  getUpcomingContests,
  setReminder,
  getParticipations,
  getGoogleCalendarLink,
  addToGoogleCalendar,
};
