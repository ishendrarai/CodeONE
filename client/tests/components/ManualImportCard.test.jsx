import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import ManualImportCard from '../../src/components/profile/ManualImportCard';
import api from '../../src/services/api';

function renderImport() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ManualImportCard onClose={vi.fn()} />
    </QueryClientProvider>
  );
  return within(screen.getByRole('dialog', { name: 'Import submissions' }));
}

test('drops a CodeChef CSV and shows the server import result', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { imported: 1, duplicates: 2 } } });
  const dialog = renderImport();
  const user = userEvent.setup();
  await user.selectOptions(dialog.getByLabelText('Platform'), 'codechef');
  const file = new File(['submissionId,problemId'], 'codechef.csv', { type: 'text/csv' });
  fireEvent.drop(dialog.getByText(/Drop a JSON or CSV/).closest('label'), { dataTransfer: { files: [file] } });
  await user.click(dialog.getByRole('button', { name: 'Import submissions' }));

  expect(post).toHaveBeenCalledWith('/submissions/import', file, {
    params: { platform: 'codechef', format: 'csv' },
    headers: { 'Content-Type': 'application/octet-stream' },
  });
  expect(await dialog.findByRole('status')).toHaveTextContent('Imported 1 submission. Skipped 2 duplicates.');
});

test('reports validation errors and allows retry with the selected JSON file', async () => {
  const post = vi.spyOn(api, 'post').mockRejectedValue({
    response: { data: { error: { message: 'JSON item 1: submittedAt must have a UTC offset.' } } },
  });
  const dialog = renderImport();
  const user = userEvent.setup();
  const file = new File(['{}'], 'leetcode.json', { type: 'application/json' });
  await user.upload(dialog.getByLabelText(/Drop a JSON or CSV/), file);
  const submit = dialog.getByRole('button', { name: 'Import submissions' });
  await user.click(submit);

  expect(await dialog.findByRole('alert')).toHaveTextContent('JSON item 1: submittedAt');
  expect(dialog.getByText('leetcode.json')).toBeVisible();
  expect(submit).toBeEnabled();
  expect(post).toHaveBeenCalledOnce();
});
