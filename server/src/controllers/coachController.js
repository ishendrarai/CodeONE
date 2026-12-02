/**
 * src/controllers/coachController.js
 * Layer: Controllers / HTTP Transport
 * Responsibility: Exposes authenticated Coach conversation and message operations.
 */

const coachService = require('../services/coachService');

function requestMetadata(req) {
  return { ipAddress: req.ip, userAgent: req.get('user-agent') || null };
}

async function listConversations(req, res, next) {
  try {
    const conversations = await coachService.listConversations(req.user.sub);
    return res.status(200).json({ success: true, data: { conversations } });
  } catch (error) {
    return next(error);
  }
}

async function createConversation(req, res, next) {
  try {
    const conversation = await coachService.createConversation(req.user.sub, req.body.title);
    return res.status(201).json({ success: true, data: conversation });
  } catch (error) {
    return next(error);
  }
}

async function getConversation(req, res, next) {
  try {
    const conversation = await coachService.getConversation(
      req.user.sub,
      req.params.id,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: conversation });
  } catch (error) {
    return next(error);
  }
}

async function sendMessage(req, res, next) {
  try {
    const result = await coachService.sendMessage(
      req.user.sub,
      req.params.id,
      req.body?.content,
      requestMetadata(req)
    );
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listConversations,
  createConversation,
  getConversation,
  sendMessage,
};
