import React, { useState, useEffect, useCallback } from 'react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import ProgressRing from '../components/ui/ProgressRing';
import { Plus, Trash2, AlertCircle, Target } from 'lucide-react';
import { fetchGoals, createGoal, deleteGoal } from '../services/goalService';
import { useUpdateGoal } from '../hooks/useGoals';

function getPeriodRange(type) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = new Date(start);

  if (type === 'weekly') {
    end.setUTCDate(start.getUTCDate() + 6);
  } else if (type === 'monthly') {
    end.setUTCMonth(start.getUTCMonth() + 1);
    end.setUTCDate(end.getUTCDate() - 1);
  }

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function getGoalLabel(type) {
  if (type === 'daily') return 'Daily Practice Target';
  if (type === 'weekly') return 'Weekly Practice Volume';
  return 'Monthly Milestone';
}

function getPeriodBadge(type) {
  if (type === 'daily') return 'Daily';
  if (type === 'weekly') return 'Weekly';
  return 'Monthly';
}

export default function Goals() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [newTarget, setNewTarget] = useState('5');
  const [newPeriod, setNewPeriod] = useState('weekly');
  const [saving, setSaving] = useState(false);
  const updateGoal = useUpdateGoal();

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchGoals(false);
      setGoals(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to load goals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const handleCreateGoal = async (e) => {
    e.preventDefault();
    const targetNum = parseInt(newTarget, 10);
    if (!targetNum || targetNum < 1) return;

    setSaving(true);
    setErrorMsg('');
    try {
      const { startDate, endDate } = getPeriodRange(newPeriod);
      const res = await createGoal({
        type: newPeriod,
        target: targetNum,
        startDate,
        endDate,
      });
      if (res?.data) {
        setGoals((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
      setNewTarget('5');
    } catch (err) {
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to create goal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = async (goalId) => {
    setErrorMsg('');
    try {
      await deleteGoal(goalId);
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
    } catch (err) {
      setErrorMsg(err?.response?.data?.error?.message || 'Failed to delete goal.');
    }
  };

  const incrementProgress = (goal) => {
    const current = Number(goal.current) || 0;
    const target = Number(goal.target) || 0;
    if (current >= target) return;

    updateGoal.mutate(
      { goalId: goal.id, updates: { current: current + 1 } },
      {
        onSuccess: loadGoals,
        onError: (err) => {
          setErrorMsg(err?.response?.data?.error?.message || 'Failed to update goal progress.');
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Practice Goals</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            Set daily, weekly, or monthly problem targets tracked automatically against your solved problems.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setModalOpen(true)}
          leftIcon={<Plus size={13} />}
        >
          Create New Goal
        </Button>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Goals Cards Grid */}
      {loading ? (
        <Card className="p-8 text-center text-xs font-mono text-ink-muted">
          Loading coding goals...
        </Card>
      ) : goals.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <Target size={22} className="mx-auto text-ink-muted" />
          <p className="text-xs font-semibold text-ink">No goals set yet</p>
          <p className="text-xs text-ink-secondary">
            Create a daily, weekly, or monthly target to track your solving progress.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g) => {
            const progressPercent =
              g.progressPercent ??
              (g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0);
            const isDone = g.current >= g.target;
            const startLabel = g.startDate ? String(g.startDate).slice(0, 10) : '';
            const endLabel = g.endDate ? String(g.endDate).slice(0, 10) : '';

            return (
              <Card key={g.id} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-ink truncate">
                      {getGoalLabel(g.type)}
                    </h3>
                    <Badge variant={isDone ? 'success' : 'neutral'} size="xs">
                      {getPeriodBadge(g.type)}
                    </Badge>
                  </div>
                  <p className="text-[11px] font-mono text-ink-secondary">
                    Completed <span className="font-bold text-ink">{g.current}</span> of{' '}
                    <span className="font-bold text-ink">{g.target}</span> problems
                  </p>
                  {startLabel && endLabel && (
                    <p className="text-[10px] font-mono text-ink-muted">
                      {startLabel} → {endLabel}
                    </p>
                  )}
                  <div className="w-full h-1.5 bg-app-bg border border-app-border rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isDone ? 'bg-verdict-ac' : 'bg-accent'
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Progress Ring + Delete */}
                <div className="flex items-center gap-3 shrink-0">
                  <ProgressRing progress={progressPercent} size={48} strokeWidth={4}>
                    <span className="font-mono text-[10px] font-bold text-ink">
                      {progressPercent}%
                    </span>
                  </ProgressRing>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => incrementProgress(g)}
                    disabled={isDone || updateGoal.isPending}
                  >
                    +1 Solved
                  </Button>
                  <button
                    type="button"
                    aria-label={`Delete ${getGoalLabel(g.type)}`}
                    onClick={() => handleDeleteGoal(g.id)}
                    className="p-1.5 rounded text-ink-muted hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Goal Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Set Practice Target">
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Target Problems
              </label>
              <Input
                type="number"
                min="1"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Time Horizon
              </label>
              <select
                value={newPeriod}
                onChange={(e) => setNewPeriod(e.target.value)}
                className="w-full h-9 rounded-lg border border-app-border bg-white px-3 text-xs font-mono text-ink focus:border-accent focus:outline-none"
              >
                <option value="daily">Daily Goal</option>
                <option value="weekly">Weekly Goal</option>
                <option value="monthly">Monthly Milestone</option>
              </select>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Goal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
