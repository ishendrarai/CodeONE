/**
 * src/services/googleCalendarService.js
 * Layer: Services / Integrations
 * Responsibility: Builds Google Calendar event links and inserts events via
 *                 Google Calendar API v3 with 1-hour reminder overrides.
 */

const axios = require('axios');

function formatGoogleCalendarDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function buildContestEventPayload(contest) {
  const start = contest.startTime instanceof Date ? contest.startTime : new Date(contest.startTime);
  const durationMs = Math.max(0, Number(contest.durationSeconds) || 0) * 1000;
  const end = new Date(start.getTime() + durationMs);
  const platformLabel = contest.platform
    ? `${contest.platform.charAt(0).toUpperCase()}${contest.platform.slice(1)}`
    : 'Competitive Programming';

  return {
    summary: `[${platformLabel}] ${contest.name}`,
    location: contest.url || '',
    description: [
      `Platform: ${platformLabel}`,
      contest.url ? `Contest Link: ${contest.url}` : '',
      'Reminder added via CodeONE Contest Hub.',
    ]
      .filter(Boolean)
      .join('\n'),
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 60 },
        { method: 'email', minutes: 60 },
      ],
    },
  };
}

function buildGoogleCalendarUrl(contest) {
  const event = buildContestEventPayload(contest);
  const startStr = formatGoogleCalendarDate(event.start.dateTime);
  const endStr = formatGoogleCalendarDate(event.end.dateTime);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.summary,
    dates: `${startStr}/${endStr}`,
    details: event.description,
  });
  if (event.location) {
    params.set('location', event.location);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

async function createGoogleCalendarEvent({ accessToken, contest }) {
  if (!accessToken) {
    const error = new Error('Google Calendar OAuth access token is required.');
    error.statusCode = 400;
    throw error;
  }

  const eventPayload = buildContestEventPayload(contest);
  const { data } = await axios.post(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    eventPayload,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 8000,
    },
  );

  return {
    eventId: data?.id,
    htmlLink: data?.htmlLink,
    summary: data?.summary || eventPayload.summary,
  };
}

module.exports = {
  buildContestEventPayload,
  buildGoogleCalendarUrl,
  createGoogleCalendarEvent,
};
