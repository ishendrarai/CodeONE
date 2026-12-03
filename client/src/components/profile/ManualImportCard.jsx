import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../ui/Button';
import { getUserApiError } from '../../services/userService';
import { importSubmissions, MANUAL_IMPORT_PLATFORMS } from '../../services/submissionService';

const MAX_FILE_BYTES = 100 * 1024;
const CSV_HEADER = 'submissionId,problemId,title,verdict,submittedAt,language,difficulty';

export default function ManualImportCard({ onClose }) {
  const queryClient = useQueryClient();
  const [platform, setPlatform] = useState(MANUAL_IMPORT_PLATFORMS[0].id);
  const [selection, setSelection] = useState(null);
  const [selectionError, setSelectionError] = useState('');
  const [dragging, setDragging] = useState(false);
  const upload = useMutation({
    mutationFn: importSubmissions,
    onSuccess: () => {
      setSelection(null);
      for (const key of ['analytics', 'platform-accounts', 'problems', 'submissions']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });

  function chooseFile(files) {
    upload.reset();
    setSelection(null);
    setSelectionError('');
    if (!files.length) return;
    if (files.length !== 1) {
      setSelectionError('Choose one file at a time.');
      return;
    }
    const file = files[0];
    const format = /\.(json|csv)$/i.exec(file.name)?.[1].toLowerCase();
    if (!format || !file.size || file.size > MAX_FILE_BYTES) {
      setSelectionError('Choose a non-empty JSON or CSV file up to 100 KB.');
      return;
    }
    setSelection({ file, format });
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (!upload.isPending) chooseFile(event.dataTransfer.files);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (selection && !upload.isPending) upload.mutate({ platform, ...selection });
  }

  function close() {
    if (!upload.isPending) onClose();
  }

  const problemIdHint = MANUAL_IMPORT_PLATFORMS.find(({ id }) => id === platform).problemIdHint;
  return (
    <Modal open title="Import submissions" onClose={close} className="max-h-[90vh] overflow-auto">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-medium text-ink">
          Platform
          <select
            autoFocus
            value={platform}
            onChange={(event) => {
              setPlatform(event.target.value);
              upload.reset();
            }}
            disabled={upload.isPending}
            className="mt-1 block w-full rounded-lg border border-app-border bg-app-card p-2"
          >
            {MANUAL_IMPORT_PLATFORMS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>

        <label
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center text-sm focus-within:ring-2 focus-within:ring-accent ${dragging ? 'border-accent bg-accent-subtle' : 'border-app-border'}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!upload.isPending) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <Upload size={20} aria-hidden="true" className="pointer-events-none text-accent" />
          <span className="pointer-events-none">Drop a JSON or CSV file here, or browse files</span>
          <input
            type="file"
            accept=".json,.csv"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(event) => {
              chooseFile(event.target.files);
              event.target.value = '';
            }}
          />
        </label>

        {selection && <p className="break-all text-sm text-ink-secondary">{selection.file.name}</p>}
        {selectionError && <p role="alert" className="text-sm text-red-600">{selectionError}</p>}
        {upload.isError && (
          <p role="alert" className="text-sm text-red-600">
            {getUserApiError(upload.error, 'Unable to import submissions. Please try again.')}
          </p>
        )}
        {upload.isSuccess && (
          <p role="status" className="text-sm text-ink">
            Imported {upload.data.imported} {upload.data.imported === 1 ? 'submission' : 'submissions'}.
            {' '}Skipped {upload.data.duplicates} {upload.data.duplicates === 1 ? 'duplicate' : 'duplicates'}.
          </p>
        )}

        <details className="space-y-2 text-xs text-ink-secondary">
          <summary className="cursor-pointer font-medium text-ink">File format and CSV template</summary>
          <p>Use UTF-8, up to 100 KB and 500 submissions. CSV uses a header row. JSON uses an array of objects with the same fields.</p>
          <p className="break-words font-mono">{CSV_HEADER}</p>
          <p>Use {problemIdHint} for <code>problemId</code>. Give each submission a stable <code>submissionId</code> and use a timestamp with an offset, such as <code>2026-01-15T09:30:00+05:30</code>. Language and difficulty are optional.</p>
          <a
            download="codeone-submissions.csv"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(CSV_HEADER + '\n')}`}
            className="inline-block font-medium text-accent hover:underline"
          >
            Download CSV template
          </a>
        </details>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={upload.isPending}>
            {upload.isSuccess ? 'Done' : 'Cancel'}
          </Button>
          <Button type="submit" disabled={!selection} loading={upload.isPending}>
            {upload.isPending ? 'Importing…' : 'Import submissions'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
