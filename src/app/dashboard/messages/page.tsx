'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { ErBadge, ErButton, ErCard, ErInput, mapErrandStatusToBadge } from '@/components/er';

interface ThreadItem {
  id: string;
  title: string;
  status: string;
  pickup_location: string;
  delivery_location: string;
  updated_at: string;
}

interface ChatMessage {
  id: string;
  sender: 'me' | 'runner';
  body: string;
  time: string;
}

export default function MessagesPage() {
  const [threads, setThreads] = useState<ThreadItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messagesByThread, setMessagesByThread] = useState<Record<string, ChatMessage[]>>({});
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadThreads = async () => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
          .from('errands')
          .select('id, title, status, pickup_location, delivery_location, updated_at')
          .or(`requester_id.eq.${user.id},runner_id.eq.${user.id}`)
          .order('updated_at', { ascending: false })
          .limit(15);

        if (data && data.length > 0) {
          setThreads(data);
          setSelectedId(data[0].id);
        }
      } finally {
        setLoading(false);
      }
    };
    loadThreads();
  }, []);

  const activeThread = threads.find((t) => t.id === selectedId) || null;
  const activeMessages = selectedId ? messagesByThread[selectedId] || [] : [];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    const msg: ChatMessage = {
      id: `${Date.now()}`,
      sender: 'me',
      body: draft.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
    };
    setMessagesByThread((prev) => ({
      ...prev,
      [selectedId]: [...(prev[selectedId] || []), msg],
    }));
    setDraft('');
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Messages
        </h1>
        <p className="text-sm text-er-muted">Coordinate pickup details and delivery updates with your Runner.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Conversation List */}
        <ErCard padding="sm" className="lg:col-span-4 space-y-1">
          {loading ? (
            <p className="p-4 text-sm text-er-muted">Loading conversations...</p>
          ) : threads.length === 0 ? (
            <div className="p-4 space-y-3">
              <p className="text-sm text-er-muted">No errand conversations yet.</p>
              <Link href="/dashboard/errands/new">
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
        <ErCard padding="lg" className="lg:col-span-8 flex flex-col min-h-[420px]">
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

              <div className="flex-1 py-5 space-y-3 overflow-y-auto">
                {activeMessages.length === 0 ? (
                  <p className="text-sm text-er-muted text-center py-10">
                    Send a message about pickup instructions or meeting point.
                  </p>
                ) : (
                  activeMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[80%] rounded-er-control px-4 py-2.5 text-sm ${
                        m.sender === 'me'
                          ? 'ml-auto bg-er-navy text-er-inverse'
                          : 'bg-er-bg text-er-text border border-er-border'
                      }`}
                    >
                      <p>{m.body}</p>
                      <span className="block text-[10px] opacity-70 mt-1 font-mono">{m.time}</span>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSend} className="flex items-center gap-2.5 pt-4 border-t border-er-divider">
                <label htmlFor="chat-message-input" className="sr-only">
                  Write a message
                </label>
                <ErInput
                  id="chat-message-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                />
                <ErButton type="submit" variant="primary" disabled={!draft.trim()}>
                  Send
                </ErButton>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-er-muted">
              Select a conversation to view messages.
            </div>
          )}
        </ErCard>
      </div>
    </div>
  );
}
