import api from './api';

export async function fetchCatalogueProblems(params = {}) {
  const query = {};
  if (params.platform && params.platform !== 'all') query.platform = params.platform;
  if (params.difficulty && params.difficulty !== 'all') query.difficulty = params.difficulty;
  if (params.status && params.status !== 'all') query.status = params.status;
  if (params.bookmarked) query.bookmarked = 'true';
  if (params.search && params.search.trim()) query.search = params.search.trim();
  if (params.tags && params.tags.trim()) query.tags = params.tags.trim();
  if (params.tab && params.tab !== 'all') query.tab = params.tab;
  if (params.page) query.page = params.page;
  if (params.limit) query.limit = params.limit;

  const response = await api.get('/problems', { params: query });
  return response.data;
}

export async function updateUserProblem(problemId, payload) {
  const response = await api.patch(`/user-problems/${problemId}`, payload);
  return response.data;
}
