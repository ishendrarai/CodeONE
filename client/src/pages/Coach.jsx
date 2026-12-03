import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Database, Send } from 'lucide-react';
import { Alert } from '../components/primitives/alert';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  createCoachConversation,
  getCoachApiError,
  getCoachConversation,
  getCoachConversations,
  sendCoachMessage,
} from '../services/coachService';

const PROMPTS = [
  { id: 'solve_today', label: 'What should I solve today?' },
  { id: 'weak_topics', label: 'Which topics need work?' },
  { id: 'streak_status', label: 'How is my consistency?' },
];

export default function Coach() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState(null);
  const [activeDataUsed, setActiveDataUsed] = useState(null);
  const [inputText, setInputText] = useState('');
  const chatBottomRef = useRef(null);
  const conversations = useQuery({
    queryKey: ['coach', user?.id, 'conversations'],
    queryFn: ({ signal }) => getCoachConversations(signal),
    enabled: Boolean(user?.id),
  });
  const conversation = useQuery({
    queryKey: ['coach', user?.id, 'conversation', conversationId],
    queryFn: ({ signal }) => getCoachConversation(conversationId, signal),
    enabled: Boolean(user?.id && conversationId),
  });
  const createConversationMutation = useMutation({
    mutationFn: createCoachConversation,
    onSuccess: (created) => setConversationId(created.id),
  });
  const sendMessageMutation = useMutation({
    mutationFn: ({ content }) => sendCoachMessage(conversationId, content),
    onSuccess: async (result) => {
      const context = result.context || {};
      setActiveDataUsed([
        { metric: 'Solved problems', value: context.solvedCount ?? 0 },
        { metric: 'Focus tags', value: context.weakTags?.join(', ') || 'No clear focus yet' },
        { metric: 'Recent submissions', value: context.recentSubmissionCount ?? 0 },
      ]);
      await queryClient.invalidateQueries({
        queryKey: ['coach', user?.id, 'conversation', conversationId],
      });
    },
  });
  const isTyping = sendMessageMutation.isPending;
  const messages = conversation.data?.messages?.length
    ? conversation.data.messages
    : [{
        id: 'msg_welcome',
        role: 'assistant',
        content: 'I can help you plan practice using your saved problems, topic activity, and submissions. Choose a prompt or ask a question to get started.',
      }];

  useEffect(() => {
    if (conversationId || !conversations.data || createConversationMutation.isPending || createConversationMutation.isError) {
      return;
    }
    if (conversations.data.length) {
      setConversationId(conversations.data[0].id);
      return;
    }
    createConversationMutation.mutate('Training Coach');
  }, [
    conversationId,
    conversations.data,
    createConversationMutation.isError,
    createConversationMutation.isPending,
    createConversationMutation.mutate,
  ]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [conversation.data?.messages, isTyping]);

  const handleSend = (content) => {
    if (!conversationId || !content.trim() || isTyping) return false;
    sendMessageMutation.mutate({ content: content.trim() });
    return true;
  };

  const handleCustomSubmit = (event) => {
    event.preventDefault();
    if (handleSend(inputText)) setInputText('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-ink">Consistency Coach</h1>
            <Badge variant="accent" size="xs">Saved conversations</Badge>
          </div>
          <p className="mt-0.5 text-xs text-ink-secondary">
            AI coaching grounded in your saved practice activity.
          </p>
        </div>
        <div className="rounded-lg border border-app-border bg-app-card px-3 py-1.5 text-[11px] font-mono text-ink-muted">
          Conversation: <span className="font-bold text-ink">{conversation.data?.title || 'Training Coach'}</span>
        </div>
      </div>

      {conversations.isError && (
        <Alert variant="destructive">{getCoachApiError(conversations.error, 'Could not load your coach conversations.')}</Alert>
      )}
      {conversation.isError && (
        <Alert variant="destructive">{getCoachApiError(conversation.error, 'Could not load this coach conversation.')}</Alert>
      )}
      {sendMessageMutation.isError && (
        <Alert variant="destructive">{getCoachApiError(sendMessageMutation.error, 'Could not send your message.')}</Alert>
      )}
      {createConversationMutation.isError && (
        <Alert variant="destructive">
          <div className="flex items-center justify-between gap-3">
            <span>{getCoachApiError(createConversationMutation.error, 'Could not start a coach conversation.')}</span>
            <Button size="sm" onClick={() => createConversationMutation.mutate('Training Coach')}>Retry</Button>
          </div>
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PROMPTS.map((prompt) => (
          <Button
            key={prompt.id}
            size="sm"
            variant="secondary"
            onClick={() => handleSend(prompt.label)}
            disabled={isTyping || !conversationId}
          >
            {prompt.label}
          </Button>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="space-y-4 bg-app-card p-5 lg:col-span-2">
          {conversations.isPending && (
            <p role="status" className="text-sm text-ink-secondary">Loading your conversations…</p>
          )}
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {messages.map((message) => {
              const isCoach = message.role === 'assistant';
              return (
                <div key={message.id} className={`flex ${isCoach ? 'justify-start' : 'justify-end'}`}>
                  <div
                    className={`max-w-xl rounded-xl px-4 py-2.5 text-sm ${
                      isCoach
                        ? 'border border-app-border bg-app-hover text-ink'
                        : 'bg-accent text-white'
                    }`}
                  >
                    {isCoach && (
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-mono text-accent">
                        <Bot size={13} />
                        <span>CodeONE Coach</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                </div>
              );
            })}
            {isTyping && (
              <p role="status" className="text-xs font-mono text-ink-secondary">
                Coach is reviewing your saved practice activity…
              </p>
            )}
            <div ref={chatBottomRef} />
          </div>

          <form onSubmit={handleCustomSubmit} className="flex gap-2 border-t border-app-border pt-4">
            <input
              value={inputText}
              onChange={(event) => setInputText(event.target.value)}
              placeholder="Ask about your contest history, weak topics, streak, or next problems..."
              disabled={isTyping || !conversationId}
              className="h-9 flex-1 rounded-lg border border-app-border bg-app-bg px-3 text-sm text-ink"
            />
            <Button
              type="submit"
              size="sm"
              rightIcon={<Send size={13} />}
              aria-label="Send message"
              disabled={isTyping || !conversationId || !inputText.trim()}
            >
              Send
            </Button>
          </form>
        </Card>

        <Card className="space-y-4 bg-app-card p-5">
          <div className="flex items-center justify-between border-b border-app-border pb-3">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-accent" />
              <h2 className="text-xs font-bold text-ink">Grounded User Telemetry</h2>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-secondary">
            Recommendations use practice data associated with your account.
          </p>
          <div className="space-y-2 pt-1">
            {activeDataUsed ? (
              activeDataUsed.map((item) => (
                <div key={item.metric} className="rounded-lg border border-app-border bg-app-bg p-2.5 text-xs font-mono">
                  <p className="text-[10px] uppercase text-ink-muted">{item.metric}</p>
                  <p className="mt-0.5 font-bold text-ink">{item.value}</p>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-app-border bg-app-bg p-6 text-center text-xs font-mono text-ink-muted">
                Send a prompt to inspect the practice metrics used.
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
