/**
 * src/controllers/userController.js
 * Layer: Controllers / HTTP Transport
 * Responsibility: Handles current user profile retrieval and account settings modifications.
 * Interaction: Receives HTTP request, extracts caller identity from req.user.sub, delegates to userService.
 */

const userService = require('../services/userService');
const { logSecurityEvent } = require('../services/auditService');
const { clearRefreshCookie } = require('./authController');

function requestMetadata(req) {
  return { ipAddress: req.ip, userAgent: req.get('user-agent') || null };
}

async function getMe(req, res, next) {
  try {
    const user = await userService.getUserProfile(req.user.sub);
    return res.status(200).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const updated = await userService.updateUserSettings(req.user.sub, req.body, requestMetadata(req));
    return res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function getSessions(req, res, next) {
  try {
    const sessions = await userService.getUserSessions(req.user.sub, req.user);
    return res.status(200).json({ success: true, data: { sessions } });
  } catch (err) {
    return next(err);
  }
}

async function revokeSession(req, res, next) {
  try {
    const session = await userService.revokeUserSession(
      req.user.sub,
      req.params.id,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: session });
  } catch (err) {
    return next(err);
  }
}

async function revokeOtherSessions(req, res, next) {
  try {
    const result = await userService.revokeOtherUserSessions(
      req.user.sub,
      req.user,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function getSecurityActivity(req, res, next) {
  try {
    const { page, limit } = req.query;
    const activity = await userService.getSecurityActivity(req.user.sub, page, limit);
    return res.status(200).json({ success: true, data: activity });
  } catch (err) {
    return next(err);
  }
}

async function exportMe(req, res, next) {
  try {
    const data = await userService.getUserExportData(req.user.sub);
    await logSecurityEvent({
      actorUserId: req.user.sub,
      actorRole: 'user',
      action: 'USER_DATA_EXPORTED',
      resourceType: 'user_data',
      ...requestMetadata(req),
      metadata: { format: req.query.format },
    });

    const isCsv = req.query.format === 'csv';
    const content = isCsv ? userService.toCsv(data) : JSON.stringify(data, null, 2);
    const extension = isCsv ? 'csv' : 'json';
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': isCsv ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="codeone-export-${dateStamp}.${extension}"`,
    });
    return res.status(200).send(content);
  } catch (err) {
    return next(err);
  }
}

async function deleteMe(req, res, next) {
  try {
    await userService.deleteUserAccount(req.user.sub, req.body);
    clearRefreshCookie(res);
    return res.status(200).json({ success: true, message: 'Account deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

async function setupAuthenticator(req, res, next) {
  try {
    const result = await userService.setupAuthenticator(req.user.sub);
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function verifyAuthenticator(req, res, next) {
  try {
    const result = await userService.verifyAndEnableAuthenticator(
      req.user.sub,
      req.body,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function disableAuthenticator(req, res, next) {
  try {
    const result = await userService.disableAuthenticator(req.user.sub, requestMetadata(req));
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function requestEmailTwoFactorChallenge(req, res, next) {
  try {
    const result = await userService.requestEmailTwoFactorChallenge(
      req.user.sub,
      req.body,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function verifyEmailTwoFactorToggle(req, res, next) {
  try {
    const result = await userService.verifyEmailTwoFactorToggle(
      req.user.sub,
      req.body,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function requestPasswordChangeEmailCode(req, res, next) {
  try {
    const result = await userService.requestPasswordChangeEmailCode(
      req.user.sub,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const result = await userService.changePassword(
      req.user.sub,
      req.body,
      requestMetadata(req)
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function regenerateBackupCodes(req, res, next) {
  try {
    const result = await userService.regenerateBackupCodes(req.user.sub, requestMetadata(req));
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMe,
  updateMe,
  getSessions,
  revokeSession,
  revokeOtherSessions,
  getSecurityActivity,
  exportMe,
  deleteMe,
  setupAuthenticator,
  verifyAuthenticator,
  disableAuthenticator,
  requestEmailTwoFactorChallenge,
  verifyEmailTwoFactorToggle,
  regenerateBackupCodes,
  requestPasswordChangeEmailCode,
  changePassword,
};
