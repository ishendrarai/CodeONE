import api from './api';

export async function fetchGoals(activeOnly = false) {
  const response = await api.get('/goals', {
    params: activeOnly ? { active: 'true' } : undefined,
  });
  return response.data;
}

export async function createGoal(payload) {
  const response = await api.post('/goals', payload);
  return response.data;
}

export async function updateGoal(goalId, payload) {
  const response = await api.patch(`/goals/${goalId}`, payload);
  return response.data;
}

export async function deleteGoal(goalId) {
  const response = await api.delete(`/goals/${goalId}`);
  return response.data;
}
