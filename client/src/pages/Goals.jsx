import React, { useState, useEffect, useCallback } from 'react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import ProgressRing from '../components/ui/ProgressRing';
<<<<<<< Updated upstream
import { Plus, Trash2, AlertCircle, Target } from 'lucide-react';
import { fetchGoals, createGoal, deleteGoal } from '../services/goalService';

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
=======
import { Plus, Trash2 } from 'lucide-react';
import { useGoals, useCreateGoal, useUpdateGoal, useDeleteGoal } from '../hooks/useGoals';

export default function Goals() {
  const goalsQuery = useGoals(false);
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const deleteGoal = useDeleteGoal();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [goalType, setGoalType] = useState('weekly');
  const [targetCount, setTargetCount] = useState('10');

  const goals = goalsQuery.data || [];

  const handleCreate = (e) => {
    e.preventDefault();
    const start = new Date();
    const days = goalType === 'daily' ? 1 : goalType === 'monthly' ? 30 : 7;
    const end = new Date(start.getTime() + days * 86400000);
    createGoal.mutate(
      {
        type: goalType,
        target: Number(targetCount) || 5,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      },
      {
        onSuccess: () => {
          setIsModalOpen(false);
          setTargetCount('10');
        },
      }
    );
  };

  const incrementProgress = (goal) => {
    const nextCount = goal.currentCount + 1;
    updateGoal.mutate({
      goalId: goal.id,
      updates: { currentCount: nextCount, isCompleted: nextCount >= goal.targetCount },
    });
>>>>>>> Stashed changes
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Practice Goals</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
<<<<<<< Updated upstream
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
=======
            Track daily, weekly, and monthly problem-solving targets in PostgreSQL.
          </p>
        </div>
        <Button size="sm" leftIcon={<Plus size={14} />} onClick={() => setIsModalOpen(true)}>
          New Goal
        </Button>
      </div>

      {goalsQuery.isPending ? (
        <div className="p-8 text-center text-xs text-ink-secondary">Loading goals...</div>
      ) : goals.length === 0 ? (
        <Card className="p-8 bg-white text-center text-xs text-ink-secondary">
          No goals created yet. Click &ldquo;New Goal&rdquo; to set a target.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentCount / Math.max(1, goal.targetCount)) * 100));
            return (
              <Card key={goal.id} className="p-5 bg-white flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={goal.isCompleted ? 'success' : 'accent'} size="xs" className="capitalize">
                      {goal.type}
                    </Badge>
                    <span className="text-sm font-semibold text-ink">
                      {goal.currentCount} / {goal.targetCount} problems
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => incrementProgress(goal)}>
                      +1 Solved
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteGoal.mutate(goal.id)}>
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
                <ProgressRing percentage={pct} size={56} />
              </Card>
            );
          })}
        </div>
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create Practice Goal">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Cadence</label>
            <select
              value={goalType}
              onChange={(e) => setGoalType(e.target.value)}
              className="w-full h-9 rounded-lg border border-app-border px-3 text-sm"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
>>>>>>> Stashed changes
          </div>
          <Input
            label="Target Problems"
            type="number"
            min="1"
            value={targetCount}
            onChange={(e) => setTargetCount(e.target.value)}
            required
          />
          <Button type="submit" disabled={createGoal.isPending}>
            {createGoal.isPending ? 'Saving...' : 'Create Goal'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
