import api from './api';

export const MANUAL_IMPORT_PLATFORMS = [
  { id: 'leetcode', name: 'LeetCode', problemIdHint: 'the problem slug (for example, two-sum)' },
  { id: 'codechef', name: 'CodeChef', problemIdHint: 'the problem code (for example, FLOW001)' },
];

export async function importSubmissions({ platform, format, file }) {
  const { data } = await api.post('/submissions/import', file, {
    params: { platform, format },
    headers: { 'Content-Type': 'application/octet-stream' },
  });
  return data.data;
}
