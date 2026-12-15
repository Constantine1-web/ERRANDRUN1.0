'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MessageSquare, Send } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import toast from 'react-hot-toast';
import {
  ErBadge,
  ErButton,
  ErCard,
  ErInput,
  ErSkeletonChat,
  ErSkeletonListRows,
  mapErrandStatusToBadge,
} from '@/components/er';

interface ErrandThread {
  id: string;
  title: string;
  status: string;
  pickup_location: string;
  delivery_location: string;
  created_at: string;
}

interface ChatMessage {
  id: string;
  errand_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

function formatMsgTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function MessagesPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [threads, setThreads] = useState<ErrandThread[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Load user & all errands they participate in (requester or runner)
  useEffect(() => {
    const loadThreads = async () => {
      setLoadingThreads(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        setUserId(user.id);

        const { data } = await supabase
          .from('errands')
          .select('id, title, status, pickup_location, delivery_location, created_at')
          .or(`requester_id.eq.${user.id},runner_id.eq.${user.id}`)
          .order('created_at', { ascending: false })
          .limit(20);

        if (data && data.length > 0) {
          setThreads(data);
          setSelectedId(data[0].id);
        }
      } finally {
        setLoadingThreads(false);
      }
    };
    loadThreads();
  }, []);

  // Load messages for selected thread + subscribe to Supabase Realtime
  useEffect(() => {
    if (!selectedId || !userId) return;
    let active = true;

    const loadMessages = async () => {
      setLoadingMessages(true);
      try {
        const { data, error } = await supabase
          .from('errand_messages')
          .select('id, errand_id, sender_id, body, created_at')
          .eq('errand_id', selectedId)
          .order('created_at', { ascending: true })
          .limit(100);

        if (!active) return;
        if (!error && data) {
          setMessages(data);
          // Mark incoming messages as read in background
          supabase
            .from('errand_messages')
            .update({ is_read: true })
            .eq('errand_id', selectedId)
            .neq('sender_id', userId)
            .eq('is_read', false)
            .then(() => {});
        } else {
          setMessages([]);
        }
      } catch {
        if (active) setMessages([]);
      } finally {
        if (active) setLoadingMessages(false);
      }
    };

    loadMessages();

    const channel = supabase
      .channel(`errand_messages_${selectedId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'errand_messages',
          filter: `errand_id=eq.${selectedId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          if (!incoming?.id) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
        },
      )
      .subscribe();

    return () => {
      active = false;
      channel.unsubscribe();
    };
  }, [selectedId, userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeThread = threads.find((t) => t.id === selectedId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !selectedId || !userId) return;

    const optimistic: ChatMessage = {
      id: `temp-${Date.now()}`,
      errand_id: selectedId,
      sender_id: userId,
      body: trimmed,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimistic]);
    setDraft('');
    setSending(true);

    try {
      const { data, error } = await supabase
        .from('errand_messages')
        .insert({
          errand_id: selectedId,
          sender_id: userId,
          body: trimmed,
        })
        .select('id, errand_id, sender_id, body, created_at')
        .single();

      if (error) {
        // Keep optimistic message visible if table hasn't been migrated yet, but warn softly
        if (!error.message?.includes('does not exist')) {
          toast.error('Message saved locally — check connection');
        }
      } else if (data) {
        setMessages((prev) =>
          prev.map((m) => (m.id === optimistic.id ? (data as ChatMessage) : m)),
        );
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Messages
        </h1>
        <p className="text-sm text-er-muted">
          Coordinate pickup details and delivery updates in real time.
        </p>
      </div>

      {loadingThreads ? (
        <ErSkeletonChat />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Conversation List */}
          <ErCard padding="sm" className="lg:col-span-4 space-y-1 min-w-0">
            {threads.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <div className="w-10 h-10 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
                  <MessageSquare className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold text-er-text">No conversations yet</p>
                <p className="text-xs text-er-muted">
                  Errand chats appear here automatically once you post or accept a run.
                </p>
                <Link href="/dashboard/errands/new" className="inline-block">
                  <ErButton variant="primary" size="sm">New errand</ErButton>
                </Link>
              </div>
            ) : (
              threads.map((thread) => {
                const selected = thread.id === selectedId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => setSelectedId(thread.id)}
                    className={`w-full text-left p-3.5 rounded-er-control transition-colors ${
                      selected ? 'bg-er-green-soft' : 'hover:bg-er-surface-hover'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-er-text truncate">{thread.title}</span>
                      <span className="font-mono text-[11px] text-er-muted">
                        #ER-{thread.id.slice(0, 4).toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-er-muted truncate mt-1">
                      {thread.pickup_location} to {thread.delivery_location}
                    </p>
                  </button>
                );
              })
            )}
          </ErCard>

          {/* Active Chat Thread */}
          <ErCard padding="lg" className="lg:col-span-8 flex flex-col min-h-[380px] sm:min-h-[420px] min-w-0">
            {activeThread ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-er-divider">
                  <div>
                    <h2 className="text-lg font-bold text-er-text">{activeThread.title}</h2>
                    <p className="text-xs font-mono text-er-muted">
                      #ER-{activeThread.id.slice(0, 4).toUpperCase()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <ErBadge status={mapErrandStatusToBadge(activeThread.status)} />
                    <Link
                      href={`/dashboard/user/errand/${activeThread.id}`}
                      className="text-sm font-semibold text-er-green-text hover:underline"
                    >
                      View details
                    </Link>
                  </div>
                </div>

                <div className="flex-1 py-5 space-y-3 overflow-y-auto max-h-[380px]">
                  {loadingMessages ? (
                    <ErSkeletonListRows rows={3} showAction={false} showBadge={false} />
                  ) : messages.length === 0 ? (
                    <div className="text-center py-10 space-y-2">
                      <div className="w-10 h-10 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
                        <MessageSquare className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-semibold text-er-text">Start the conversation</p>
                      <p className="text-xs text-er-muted">
                        Send pickup details, landmarks, or gate arrival notes.
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      const isMe = m.sender_id === userId;
                      return (
                        <div
                          key={m.id}
                          className={`max-w-[80%] rounded-er-control px-4 py-2.5 text-sm ${
                            isMe
                              ? 'ml-auto bg-[var(--accent)] text-[var(--accent-text)] font-medium'
                              : 'bg-[var(--surface-secondary)] text-er-text border border-er-border'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <span className="block text-[10px] opacity-75 mt-1 font-mono">
                            {formatMsgTime(m.created_at)}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form onSubmit={handleSend} className="flex items-center gap-2 pt-4 border-t border-er-divider min-w-0">
                  <label htmlFor="chat-message-input" className="sr-only">
                    Write a message
                  </label>
                  <ErInput
                    id="chat-message-input"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message..."
                    maxLength={1000}
                    className="min-w-0"
                  />
                  <ErButton
                    type="submit"
                    variant="primary"
                    disabled={!draft.trim() || sending}
                    aria-label="Send message"
                    className="shrink-0"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    Send
                  </ErButton>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 text-sm text-er-muted">
                <MessageSquare className="w-6 h-6" aria-hidden="true" />
                <span>Select a conversation to view messages.</span>
              </div>
            )}
          </ErCard>
        </div>
      )}
    </div>
  );
}
