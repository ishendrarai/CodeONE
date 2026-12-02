/**
 * src/services/contestService.js
 * Layer: Frontend / Service Layer
 * Responsibility: API communication for contest calendar listings and user contest participations.
 * Interaction: Invoked by useContests hook and Contests page.
 */

import api from './api';

export async function fetchContests(params = {}) {
<<<<<<< Updated upstream
  const { data } = await api.get('/contests/upcoming', { params });
  return data.data;
}

export async function setContestReminder(contestId, enabled) {
  const { data } = await api.post(`/contests/${contestId}/reminder`, { enabled });
=======
  const { data } = await api.get('/contests', { params, timeout: 20000 });
>>>>>>> Stashed changes
  return data.data;
}

export async function fetchContestParticipations(params = {}) {
  const { data } = await api.get('/contests/participations', { params });
  return data.data;
}

