import React, { useState, useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Send, Database } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Alert } from '../components/primitives/alert';
import { useAuth } from '../context/AuthContext';
import { SUGGESTED_PROMPTS } from '../data/mockCoach';
import {
  createCoachConversation,
  getCoachApiError,
  getCoachConversation,
  getCoachConversations,
  sendCoachMessage,
} from '../services/coachService';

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
      const { context } = result;
      setActiveDataUsed([
        { metric: 'Solved problems', value: context.solvedCount },
        { metric: 'Focus tags', value: context.weakTags.join(', ') || 'No clear focus yet' },
        { metric: 'Recent submissions', value: context.recentSubmissionCount },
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

  const handleSelectPrompt = (promptItem) => {
    handleSend(promptItem.label);
  };

  const handleCustomSubmit = (event) => {
    event.preventDefault();
    if (handleSend(inputText)) setInputText('');
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-ink">AI Consistency Coach</h1>
            <Badge variant="accent" size="xs">
              Saved Conversations
            </Badge>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Coaching grounded in your own saved practice activity.
          </p>
        </div>

        <div className="text-[11px] font-mono text-ink-muted bg-white border border-app-border px-3 py-1.5 rounded-lg">
          Conversation: <span className="font-bold text-ink">{conversation.data?.title || 'Training Coach'}</span>
        </div>
      </div>

      {conversations.isError && <Alert variant="destructive">{getCoachApiError(conversations.error, 'Could not load your coach conversations.')}</Alert>}
      {conversation.isError && <Alert variant="destructive">{getCoachApiError(conversation.error, 'Could not load this coach conversation.')}</Alert>}
      {sendMessageMutation.isError && <Alert variant="destructive">{getCoachApiError(sendMessageMutation.error, 'Could not send your message.')}</Alert>}
      {createConversationMutation.isError && (
        <Alert variant="destructive">
          <div className="flex items-center justify-between gap-3">
            <span>{getCoachApiError(createConversationMutation.error, 'Could not start a coach conversation.')}</span>
            <Button size="sm" onClick={() => createConversationMutation.mutate('Training Coach')}>Retry</Button>
          </div>
        </Alert>
      )}

      {/* Suggested Prompts Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {SUGGESTED_PROMPTS.map((p) => (
          <button
            key={p.id}
            onClick={() => handleSelectPrompt(p)}
            disabled={isTyping || !conversationId}
            className="text-left p-3 rounded-xl border border-app-border bg-white hover:border-app-border-strong hover:bg-app-hover transition-all space-y-1 group disabled:opacity-50"
          >
            <p className="text-xs font-semibold text-ink group-hover:text-accent flex items-center justify-between">
              <span>{p.label}</span>
              <span className="text-[10px] text-ink-muted font-mono">↗</span>
            </p>
            <p className="text-[10px] text-ink-secondary line-clamp-2 leading-relaxed">
              {p.summary}
            </p>
          </button>
        ))}
      </div>

      {/* Main Chat + Data Citation Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Chat Window (2 cols) */}
        <Card className="lg:col-span-2 p-0 flex flex-col h-[560px] bg-white overflow-hidden">
          {/* Chat Messages Log */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {messages.map((m) => {
              const isCoach = m.role === 'assistant';
              return (
                <div
                  key={m.id}
                  className={`flex items-start gap-3 ${isCoach ? '' : 'flex-row-reverse'}`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isCoach ? 'bg-ink text-white' : 'bg-accent text-white'
                    }`}
                  >
                    {isCoach ? <Bot size={15} /> : <span className="font-mono text-xs font-bold">KS</span>}
                  </div>

                  <div
                    className={`max-w-[85%] rounded-2xl p-4 text-xs leading-relaxed space-y-2 ${
                      isCoach
                        ? 'bg-app-bg border border-app-border text-ink'
                        : 'bg-ink text-white font-medium'
                    }`}
                  >
                    <div className="whitespace-pre-line font-sans">{m.content}</div>
                    {isCoach && activeDataUsed && (
                      <p className="inline-flex items-center gap-1 pt-1 text-[10px] font-mono text-ink-secondary">
                        <Database size={11} />
                        <span>Grounded in your saved practice data</span>
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-ink text-white flex items-center justify-center shrink-0">
                  <Bot size={15} />
                </div>
                <div className="bg-app-bg border border-app-border rounded-2xl p-3 flex items-center gap-1.5 text-ink-muted text-xs font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-ping" />
                  <span>Coach is reviewing your saved practice activity...</span>
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Input Bar */}
          <form onSubmit={handleCustomSubmit} className="p-3 border-t border-app-border bg-white flex items-center gap-2">
            <input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask about your contest history, rating drops, or weak topics..."
              disabled={isTyping || !conversationId}
              className="flex-1 text-xs text-ink placeholder:text-ink-muted bg-app-bg border border-app-border rounded-xl px-4 h-10 focus:outline-none focus:border-accent"
            />
            <Button type="submit" variant="primary" size="md" disabled={isTyping || !conversationId || !inputText.trim()} aria-label="Send message">
              <Send size={14} />
            </Button>
          </form>
        </Card>

        {/* Right Data Citation Panel (1 col) */}
        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-center justify-between border-b border-app-border pb-3">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-accent" />
              <h2 className="text-xs font-bold text-ink">Grounded User Telemetry</h2>
            </div>
            <span className="text-[10px] font-mono text-verdict-ac font-semibold">Zero Hallucinations</span>
          </div>

          <p className="text-[11px] text-ink-secondary leading-relaxed">
            Recommendations use only the practice data associated with your account.
          </p>

          <div className="space-y-2 pt-1">
            {activeDataUsed ? (
              activeDataUsed.map((item, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-app-bg border border-app-border text-xs font-mono">
                  <p className="text-[10px] text-ink-muted uppercase">{item.metric}</p>
                  <p className="font-bold text-ink mt-0.5">{item.value}</p>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-xs font-mono text-ink-muted bg-app-bg border border-app-border rounded-xl">
                Select a suggested prompt on the left to inspect the telemetry metrics used.
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
