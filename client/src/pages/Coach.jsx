import React, { useState, useEffect, useRef } from 'react';
import { Bot, Send } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { useDashboard, useTopicMastery } from '../hooks/useAnalytics';

const PROMPTS = [
  { id: 'solve_today', label: 'What should I solve today?' },
  { id: 'weak_topics', label: 'Which topics need work?' },
  { id: 'streak_status', label: 'How is my consistency?' },
];

export default function Coach() {
  const { user } = useAuth();
  const { data: dashboard } = useDashboard();
  const { data: topicData } = useTopicMastery();

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const chatBottomRef = useRef(null);

  useEffect(() => {
    setMessages([
      {
        id: 'msg_welcome',
        sender: 'coach',
        text: `Hello ${user?.name || 'Coder'}! You currently have ${dashboard?.totalSolved || 0} solved problems and a ${dashboard?.currentStreak || 0}-day streak across ${dashboard?.totalSubmissions || 0} synced submissions. Ask me about your live stats or pick a prompt below.`,
      },
    ]);
  }, [user?.name, dashboard?.totalSolved, dashboard?.currentStreak, dashboard?.totalSubmissions]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const buildLiveReply = (query) => {
    const q = query.toLowerCase();
    const weakTopics = topicData?.weakTopics || [];
    const recs = topicData?.recommendations || [];

    if (q.includes('weak') || q.includes('topic')) {
      if (weakTopics.length === 0) {
        return 'No weak topics detected yet — sync more Codeforces submissions (at least 3 attempts per tag) to generate topic diagnostics.';
      }
      return `Your lowest-accuracy topics right now: ${weakTopics
        .map((t) => `${t.topic} (${t.accuracy}% across ${t.attempts} attempts)`)
        .join(', ')}.`;
    }

    if (q.includes('solve') || q.includes('today') || q.includes('recommend')) {
      if (recs.length === 0) {
        return `You have solved ${dashboard?.totalSolved || 0} problems so far. Sync your Codeforces handle to unlock personalized recommendations.`;
      }
      return `Recommended next problems from your synced catalogue: ${recs
        .map((p) => `${p.title} (${p.difficultyRating || p.difficulty})`)
        .join(', ')}.`;
    }

    return `Live telemetry: ${dashboard?.totalSolved || 0} solved, ${dashboard?.acceptedSubmissions || 0}/${dashboard?.totalSubmissions || 0} accepted submissions, current streak ${dashboard?.currentStreak || 0} days (best ${dashboard?.longestStreak || 0} days).`;
  };

  const sendMessage = (text) => {
    if (!text.trim()) return;
    const reply = buildLiveReply(text);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text },
      { id: `c-${Date.now() + 1}`, sender: 'coach', text: reply },
    ]);
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendMessage(inputText);
    setInputText('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Consistency Coach</h1>
        <p className="text-xs text-ink-secondary mt-0.5">
          Rule-based coaching powered by your live synced submissions and topic accuracy.
        </p>
      </div>

      <Card className="p-5 bg-white space-y-4">
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-xl rounded-xl px-4 py-2.5 text-sm ${
                  msg.sender === 'user'
                    ? 'bg-accent text-white'
                    : 'bg-app-hover text-ink border border-app-border'
                }`}
              >
                {msg.sender === 'coach' && (
                  <div className="flex items-center gap-1.5 text-xs font-mono text-accent mb-1">
                    <Bot size={13} />
                    <span>CodeONE Coach</span>
                  </div>
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>
              </div>
            </div>
          ))}
          <div ref={chatBottomRef} />
        </div>

        <div className="flex flex-wrap gap-2">
          {PROMPTS.map((p) => (
            <Button key={p.id} size="sm" variant="secondary" onClick={() => sendMessage(p.label)}>
              {p.label}
            </Button>
          ))}
        </div>

        <form onSubmit={handleCustomSubmit} className="flex gap-2">
          <input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask about your weak topics, streak, or next problems..."
            className="flex-1 h-9 rounded-lg border border-app-border px-3 text-sm text-ink"
          />
          <Button type="submit" size="sm" rightIcon={<Send size={13} />}>
            Send
          </Button>
        </form>
      </Card>
    </div>
  );
}
