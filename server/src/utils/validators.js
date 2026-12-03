/**
 * src/utils/validators.js
 * Layer: Utilities / Validation
 * Responsibility: Reusable Joi validation schemas for request bodies, queries, and parameters.
 * Interaction: Injected into validationMiddleware to protect route handlers from malformed input.
 */

const Joi = require('joi');

const { isValidTimezone } = require('./dateHelpers');

const timezoneSchema = Joi.string()
  .trim()
  .max(64)
  .custom((timezone, helpers) => (
    isValidTimezone(timezone) ? timezone : helpers.error('any.invalid')
  ))
  .messages({ 'any.invalid': 'timezone must be a valid IANA timezone.' });

const registerSchema = Joi.object({
  name: Joi.string().trim().max(100).required(),
  email: Joi.string().email().lowercase().trim().required(),
  handle: Joi.string().trim().min(2).max(100).pattern(/^[a-zA-Z0-9_.-]+$/),
  username: Joi.string().trim().min(2).max(100).pattern(/^[a-zA-Z0-9_.-]+$/),
  password: Joi.string()
    .min(12)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
    .required(),
  timezone: timezoneSchema,
  turnstileToken: Joi.string().trim().max(4096).allow('', null),
}).oxor('handle', 'username');

const loginSchema = Joi.object({
  email: Joi.string()
    .trim()
    .lowercase()
    .min(2)
    .max(150)
    .custom((value, helpers) => {
      if (value.includes('@')) {
        const { error } = Joi.string().email().validate(value);
        if (error) return helpers.error('string.email');
      } else if (!/^[a-z0-9_.-]{2,100}$/.test(value)) {
        return helpers.error('any.invalid');
      }
      return value;
    })
    .messages({
      'string.email': 'Enter a valid email address.',
      'any.invalid': 'Enter a valid email address or username.',
    }),
  username: Joi.string().trim().lowercase().min(2).max(100).pattern(/^[a-z0-9_.-]+$/),
  password: Joi.string().required(),
  turnstileToken: Joi.string().trim().max(4096).allow('', null),
}).or('email', 'username');

const platformAccountSchema = Joi.object({
  platform: Joi.string().valid('codeforces', 'atcoder', 'codewars').required(),
  username: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .pattern(/^[a-zA-Z0-9_.-]+$/)
    .required()
    .messages({
      'string.pattern.base': 'Handle may only contain letters, numbers, underscores, hyphens, and dots.',
    }),
});

const uuidParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

const verifyPlatformAccountSchema = Joi.object({
  verificationCode: Joi.string().trim().min(6).max(64).optional(),
  action: Joi.string().valid('initiate', 'verify').optional(),
  regenerate: Joi.boolean().optional(),
});

const syncLogsQuerySchema = Joi.object({
  platformAccountId: Joi.string().uuid().optional(),
  status: Joi.string()
    .valid(
      'pending',
      'running',
      'success',
      'partial',
      'failed',
      'rate_limited',
      'PENDING',
      'RUNNING',
      'COMPLETED',
      'FAILED'
    )
    .optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const userProblemUpdateSchema = Joi.object({
  status: Joi.string().valid('solved', 'in_progress', 'review_later', 'todo'),
  notes: Joi.string().max(2000).allow('', null),
  isBookmarked: Joi.boolean(),
});

const goalSchema = Joi.object({
  type: Joi.string().valid('daily', 'weekly', 'monthly').required(),
  target: Joi.number().integer().positive().required(),
  startDate: Joi.date().iso().required(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).required(),
});

const goalUpdateSchema = Joi.object({
  type: Joi.string().valid('daily', 'weekly', 'monthly'),
  target: Joi.number().integer().positive(),
  current: Joi.number().integer().min(0),
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso(),
}).min(1);

const userProfileUpdateSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100),
  avatarUrl: Joi.string().uri().allow(null, ''),
  settings: Joi.object({
    username: Joi.string()
      .trim()
      .lowercase()
      .pattern(/^[a-z0-9_]{3,24}$/)
      .allow('', null),
    timezone: timezoneSchema,
    theme: Joi.string().valid('light', 'dark', 'system'),
    dailyGoal: Joi.number().integer().min(1).max(50),
    privacy: Joi.object({
      profileVisibility: Joi.string().valid('public', 'private'),
      showRatings: Joi.boolean(),
      showSolvedHistory: Joi.boolean(),
      showPlatformHandles: Joi.boolean(),
    }),
    notifications: Joi.object({
      emailContestReminders: Joi.boolean(),
      emailWeeklyDigest: Joi.boolean(),
      inAppContestReminders: Joi.boolean(),
      inAppStreakAlerts: Joi.boolean(),
      inAppGoalUpdates: Joi.boolean(),
    }),
  }).unknown(true),
}).min(1);

const accountDeleteSchema = Joi.object({
  confirmText: Joi.string().valid('DELETE').required(),
  password: Joi.string().optional(),
});

const exportQuerySchema = Joi.object({
  format: Joi.string().valid('json', 'csv').default('json'),
});

const securityActivityQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const coachConversationSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).optional(),
});

const coachMessageSchema = Joi.object({
  content: Joi.string().trim().min(1).max(4000).required(),
});

module.exports = {
  registerSchema,
  loginSchema,
  platformAccountSchema,
  uuidParamSchema,
  verifyPlatformAccountSchema,
  syncLogsQuerySchema,
  userProblemUpdateSchema,
  goalSchema,
  goalUpdateSchema,
  userProfileUpdateSchema,
  accountDeleteSchema,
  exportQuerySchema,
  securityActivityQuerySchema,
  coachConversationSchema,
  coachMessageSchema,
};
