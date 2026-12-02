<<<<<<< Updated upstream
import React, { useState, useEffect, useCallback } from 'react';
=======
import React, { useState, useEffect } from 'react';
>>>>>>> Stashed changes
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Bookmark,
  BookmarkCheck,
  FileText,
  ExternalLink,
<<<<<<< Updated upstream
  AlertCircle,
=======
>>>>>>> Stashed changes
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Tabs from '../components/ui/Tabs';
import Drawer from '../components/ui/Drawer';
<<<<<<< Updated upstream
import { fetchCatalogueProblems, updateUserProblem } from '../services/problemService';
=======
import { fetchCatalogueProblems, updateUserProblemState } from '../services/problemService';
>>>>>>> Stashed changes
import { getDifficultyBadgeClass } from '../lib/format';

const STATUS_OPTIONS = [
  { value: 'todo', label: 'Todo' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review_later', label: 'Review Later' },
  { value: 'solved', label: 'Solved' },
];

export default function Problems() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'all';

  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
<<<<<<< Updated upstream
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
=======
>>>>>>> Stashed changes

  const [activeNotesProblem, setActiveNotesProblem] = useState(null);
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const TABS = [
    { id: 'all', label: 'All Problems' },
    { id: 'upsolve', label: 'Upsolve Queue' },
    { id: 'recommended', label: 'Recommended Next' },
  ];

<<<<<<< Updated upstream
  const loadProblems = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchCatalogueProblems({
        tab: currentTab,
        search: searchQuery,
        platform: selectedPlatform,
        difficulty: selectedDifficulty,
        status: selectedStatus,
        bookmarked: bookmarkedOnly,
        page,
        limit: 20,
      });
      setProblems(Array.isArray(res?.data) ? res.data : []);
      if (res?.meta?.pagination) {
        setPagination(res.meta.pagination);
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to load problems.');
      setProblems([]);
    } finally {
      setLoading(false);
    }
  }, [
    currentTab,
    searchQuery,
    selectedPlatform,
    selectedDifficulty,
    selectedStatus,
    bookmarkedOnly,
    page,
  ]);

  useEffect(() => {
    loadProblems();
  }, [loadProblems]);
=======
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCatalogueProblems({
      search: searchQuery || undefined,
      platform: selectedPlatform !== 'all' ? selectedPlatform : undefined,
      difficulty: selectedDifficulty !== 'all' ? selectedDifficulty : undefined,
      limit: 50,
    })
      .then((res) => {
        if (!active) return;
        setProblems(Array.isArray(res?.data) ? res.data : []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setProblems([]);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentTab, searchQuery, selectedPlatform, selectedDifficulty]);
>>>>>>> Stashed changes

  const handleTabChange = (tabId) => {
    setPage(1);
    if (tabId === 'all') {
      searchParams.delete('tab');
      setSearchParams(searchParams);
    } else {
      setSearchParams({ tab: tabId });
    }
  };

  const toggleBookmark = async (problem) => {
    const nextBookmarked = !problem.isBookmarked;
    setProblems((prev) =>
<<<<<<< Updated upstream
      prev.map((p) =>
        p.id === problem.id ? { ...p, isBookmarked: nextBookmarked, bookmarked: nextBookmarked } : p
      )
    );
    try {
      await updateUserProblem(problem.id, { isBookmarked: nextBookmarked });
    } catch (err) {
      setProblems((prev) =>
        prev.map((p) =>
          p.id === problem.id
            ? { ...p, isBookmarked: problem.isBookmarked, bookmarked: problem.isBookmarked }
            : p
        )
      );
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to update bookmark.');
    }
  };

  const handleStatusChange = async (problem, nextStatus) => {
    const prevStatus = problem.status;
    setProblems((prev) =>
      prev.map((p) => (p.id === problem.id ? { ...p, status: nextStatus } : p))
    );
    try {
      await updateUserProblem(problem.id, { status: nextStatus });
    } catch (err) {
      setProblems((prev) =>
        prev.map((p) => (p.id === problem.id ? { ...p, status: prevStatus } : p))
      );
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to update problem status.');
=======
      prev.map((p) => (p.id === problem.id ? { ...p, isBookmarked: nextBookmarked } : p))
    );
    try {
      await updateUserProblemState(problem.id, { isBookmarked: nextBookmarked });
    } catch {
      // Revert on failure
      setProblems((prev) =>
        prev.map((p) => (p.id === problem.id ? { ...p, isBookmarked: !nextBookmarked } : p))
      );
>>>>>>> Stashed changes
    }
  };

  const openNotesDrawer = (problem) => {
    setActiveNotesProblem(problem);
    setNoteContent(problem.notes || '');
  };

  const saveNotes = async () => {
    if (!activeNotesProblem) return;
<<<<<<< Updated upstream
    setSavingNote(true);
    setErrorMsg('');
    try {
      await updateUserProblem(activeNotesProblem.id, { notes: noteContent });
      setProblems((prev) =>
        prev.map((p) => (p.id === activeNotesProblem.id ? { ...p, notes: noteContent } : p))
      );
      setActiveNotesProblem(null);
    } catch (err) {
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to save notes.');
    } finally {
      setSavingNote(false);
    }
=======
    await updateUserProblemState(activeNotesProblem.id, { notes: noteContent }).catch(() => {});
    setProblems((prev) =>
      prev.map((p) => (p.id === activeNotesProblem.id ? { ...p, notes: noteContent } : p))
    );
    setActiveNotesProblem(null);
>>>>>>> Stashed changes
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Problem Catalogue</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            Synced problems from your connected competitive programming accounts.
          </p>
        </div>
      </div>

      <Tabs tabs={TABS} activeTab={currentTab} onChange={handleTabChange} />

<<<<<<< Updated upstream
      {/* Error Banner */}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="flex-1 w-full sm:max-w-xs">
          <Input
            id="problems-search"
            name="search"
            aria-label="Search problems or algorithmic tags"
            value={searchQuery}
            onChange={(e) => {
              setPage(1);
              setSearchQuery(e.target.value);
            }}
            placeholder="Search problems or algorithmic tags..."
=======
      <Card className="p-4 bg-white flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search problems by title or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
>>>>>>> Stashed changes
            leftIcon={<Search size={14} />}
          />
        </div>
        <select
          value={selectedPlatform}
          onChange={(e) => setSelectedPlatform(e.target.value)}
          className="h-9 rounded-lg border border-app-border bg-white px-3 text-xs text-ink"
        >
          <option value="all">All Platforms</option>
          <option value="codeforces">Codeforces</option>
        </select>
        <select
          value={selectedDifficulty}
          onChange={(e) => setSelectedDifficulty(e.target.value)}
          className="h-9 rounded-lg border border-app-border bg-white px-3 text-xs text-ink"
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </Card>

<<<<<<< Updated upstream
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
          <select
            id="problems-platform-filter"
            name="platform"
            aria-label="Filter by platform"
            value={selectedPlatform}
            onChange={(e) => {
              setPage(1);
              setSelectedPlatform(e.target.value);
            }}
            className="h-9 px-3 rounded-lg border border-app-border bg-white text-xs font-mono text-ink focus:outline-none focus:border-accent"
          >
            <option value="all">All Platforms</option>
            <option value="codeforces">Codeforces</option>
            <option value="atcoder">AtCoder</option>
            <option value="codewars">Codewars</option>
          </select>

          <select
            id="problems-difficulty-filter"
            name="difficulty"
            aria-label="Filter by difficulty"
            value={selectedDifficulty}
            onChange={(e) => {
              setPage(1);
              setSelectedDifficulty(e.target.value);
            }}
            className="h-9 px-3 rounded-lg border border-app-border bg-white text-xs font-mono text-ink focus:outline-none focus:border-accent"
          >
            <option value="all">All Difficulties</option>
            <option value="easy">Easy (&lt; 1400)</option>
            <option value="medium">Medium (1400–1800)</option>
            <option value="hard">Hard (&gt; 1800)</option>
          </select>

          <select
            id="problems-status-filter"
            name="status"
            aria-label="Filter by status"
            value={selectedStatus}
            onChange={(e) => {
              setPage(1);
              setSelectedStatus(e.target.value);
            }}
            className="h-9 px-3 rounded-lg border border-app-border bg-white text-xs font-mono text-ink focus:outline-none focus:border-accent"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setPage(1);
              setBookmarkedOnly((prev) => !prev);
            }}
            className={`h-9 px-3 rounded-lg border text-xs font-mono inline-flex items-center gap-1.5 transition-colors ${
              bookmarkedOnly
                ? 'border-accent bg-accent/10 text-accent font-semibold'
                : 'border-app-border bg-white text-ink-secondary hover:text-ink'
            }`}
          >
            <Bookmark size={13} />
            <span>Bookmarked</span>
          </button>
        </div>
      </div>

      {/* Problems Table */}
      <Card className="overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-app-border bg-app-bg text-[10px] uppercase text-ink-muted">
                <th className="py-2.5 px-4 font-semibold w-10">BM</th>
                <th className="py-2.5 px-4 font-semibold">Problem Title</th>
                <th className="py-2.5 px-4 font-semibold">Platform</th>
                <th className="py-2.5 px-4 font-semibold">Difficulty</th>
                <th className="py-2.5 px-4 font-semibold">Rating</th>
                <th className="py-2.5 px-4 font-semibold">Tags</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-app-border">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-ink-muted">
                    Loading problem set...
                  </td>
                </tr>
              ) : problems.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-ink-muted">
                    No problems matching filter criteria.
                  </td>
                </tr>
              ) : (
                problems.map((p) => (
                  <tr key={p.id} className="hover:bg-app-bg transition-colors">
                    {/* Bookmark Icon */}
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        aria-label={`Bookmark ${p.title}`}
                        onClick={() => toggleBookmark(p)}
                        className="text-ink-muted hover:text-ink transition-colors"
                      >
                        {p.isBookmarked ? (
                          <BookmarkCheck size={14} className="text-accent fill-accent" />
                        ) : (
                          <Bookmark size={14} />
                        )}
                      </button>
                    </td>

                    {/* Title & Link */}
                    <td className="py-3 px-4 font-medium text-ink">
                      <div className="flex items-center gap-2">
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-accent hover:underline flex items-center gap-1.5"
                        >
                          <span>{p.title}</span>
                          <ExternalLink size={11} className="text-ink-muted" />
                        </a>
                        {p.isUpsolve && (
                          <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-red-50 text-red-600 border border-red-200 font-bold">
                            UPSOLVE
                          </span>
                        )}
                        {p.isRecommended && (
                          <span
                            title={p.recommendationReason || 'Recommended next problem'}
                            className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-accent/10 text-accent border border-accent/20 font-bold"
                          >
                            RECOMMENDED
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Platform */}
                    <td className="py-3 px-4 capitalize text-ink-secondary">{p.platform}</td>

                    {/* Difficulty Badge */}
                    <td className="py-3 px-4">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${getDifficultyBadgeClass(
                          p.difficulty
                        )}`}
                      >
                        {p.difficulty}
                      </span>
                    </td>

                    {/* Rating */}
                    <td className="py-3 px-4 text-ink-secondary font-bold">
                      {p.rating ?? '—'}
                    </td>

                    {/* Tags */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 flex-wrap max-w-xs">
                        {(p.tags || []).slice(0, 2).map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-0.5 bg-app-bg border border-app-border rounded text-[10px] text-ink-secondary truncate"
                          >
                            {t}
                          </span>
                        ))}
                        {(p.tags || []).length > 2 && (
                          <span className="text-[10px] text-ink-muted">+{p.tags.length - 2}</span>
                        )}
                      </div>
                    </td>

                    {/* Status Selector */}
                    <td className="py-3 px-4">
                      <select
                        id={`problem-status-${p.id}`}
                        name={`problemStatus-${p.id}`}
                        aria-label={`Status for ${p.title}`}
                        value={p.status || 'todo'}
                        onChange={(e) => handleStatusChange(p, e.target.value)}
                        className="h-7 px-2 rounded border border-app-border bg-white text-[11px] font-mono text-ink focus:outline-none focus:border-accent"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Notes Action */}
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openNotes(p)}
                        className="inline-flex items-center gap-1 text-[11px] text-ink-secondary hover:text-ink px-2 py-1 rounded hover:bg-app-hover border border-transparent hover:border-app-border"
                      >
                        <FileText size={12} className={p.notes ? 'text-accent' : 'text-ink-muted'} />
                        <span>{p.notes ? 'Notes' : 'Add Note'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-app-border px-4 py-3 text-xs font-mono text-ink-secondary">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} problems)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
=======
      <Card className="bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-ink-secondary">Loading synced problems...</div>
        ) : problems.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-secondary">
            No problems found in the database. Connect and sync your Codeforces handle to populate problems.
          </div>
        ) : (
          <div className="divide-y divide-app-border">
            {problems.map((problem) => (
              <div key={problem.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-ink-muted">{problem.problemId}</span>
                    <span className="font-medium text-sm text-ink truncate">{problem.title}</span>
                    <Badge className={getDifficultyBadgeClass(problem.difficulty)} size="xs">
                      {problem.difficultyRating || problem.difficulty}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(problem.tags || []).map((tag) => (
                      <Badge key={tag} size="xs">{tag}</Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button size="sm" variant="ghost" onClick={() => toggleBookmark(problem)}>
                    {problem.isBookmarked ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openNotesDrawer(problem)}>
                    <FileText size={14} />
                  </Button>
                  {problem.url && (
                    <a href={problem.url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="secondary" rightIcon={<ExternalLink size={12} />}>
                        Open
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            ))}
>>>>>>> Stashed changes
          </div>
        )}
      </Card>

      <Drawer
        isOpen={Boolean(activeNotesProblem)}
        onClose={() => setActiveNotesProblem(null)}
        title={activeNotesProblem ? `Notes: ${activeNotesProblem.title}` : 'Problem Notes'}
      >
        <div className="space-y-4">
<<<<<<< Updated upstream
          <div className="p-3 bg-app-bg border border-app-border rounded-xl text-xs space-y-1 font-mono">
            <p className="font-bold text-ink">{activeNotesProblem?.title}</p>
            <p className="text-ink-muted">
              Rating: {activeNotesProblem?.rating ?? '—'} • Platform: {activeNotesProblem?.platform}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1">
              Personal Takeaways & Editorial Hints
            </label>
            <textarea
              rows={8}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Record your algorithmic approach, where you got stuck, edge-case invariants, time complexity..."
              className="w-full rounded-xl border border-app-border p-3 text-xs font-mono text-ink bg-white focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setActiveNotesProblem(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" disabled={savingNote} onClick={saveNotes}>
              {savingNote ? 'Saving...' : 'Save Note'}
            </Button>
          </div>
=======
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            rows={8}
            className="w-full rounded-lg border border-app-border p-3 text-sm text-ink"
            placeholder="Write your approach, complexity, or edge cases..."
          />
          <Button onClick={saveNotes}>Save Notes</Button>
>>>>>>> Stashed changes
        </div>
      </Drawer>
    </div>
  );
}
