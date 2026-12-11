'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import toast from 'react-hot-toast';
import { ShieldAlert, Search, RefreshCw } from 'lucide-react';
import { ErButton, ErCard, ErInput, ErSkeleton } from '@/components/er';

export function FinancialLedgerHub() {
  const [settings, setSettings] = useState<Record<string, boolean> | null>(null);
  const [loading, setLoading] = useState(true);
  const [lookupId, setLookupId] = useState('');
  const [traceResult, setTraceResult] = useState<unknown>(null);
  const [tracing, setTracing] = useState(false);

  const fetchSettings = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('financial_settings').select('*').eq('id', 1).single();
    if (error) {
      toast.error('Failed to load financial settings');
    } else {
      setSettings(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const toggleCircuitBreaker = async (field: string, currentValue: boolean) => {
    try {
      const { error } = await supabase
        .from('financial_settings')
        .update({ [field]: !currentValue })
        .eq('id', 1);

      if (error) throw error;
      toast.success('Circuit breaker updated');
      fetchSettings();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to toggle circuit breaker');
    }
  };

  const runOneNairaTrace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;

    setTracing(true);
    try {
      const { data, error } = await supabase.rpc('trace_one_naira_story', { p_lookup_id: lookupId.trim() });
      if (error) throw error;
      setTraceResult(data);
    } catch (err: any) {
      toast.error(err?.message || 'Trace failed');
    } finally {
      setTracing(false);
    }
  };

  const breakers = [
    { id: 'wallet_funding_paused', label: 'Student Wallet Funding' },
    { id: 'withdrawals_paused', label: 'Runner Withdrawals' },
    { id: 'automated_payouts_paused', label: 'Automated Payouts' },
    { id: 'automated_refunds_paused', label: 'Automated Refunds' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-er-muted">
          Control treasury circuit breakers and inspect double-entry ledger traces.
        </p>
        <ErButton size="sm" variant="secondary" onClick={fetchSettings}>
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Refresh
        </ErButton>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Circuit Breakers Card */}
        <ErCard padding="lg" className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-er-control bg-er-danger-soft text-er-danger-text flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-er-text">Circuit Breakers</h2>
              <p className="text-xs text-er-muted">Instantly pause or resume platform money movement</p>
            </div>
          </div>

          {loading ? (
            <div role="status" aria-label="Loading financial settings" className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-3 border-b border-er-divider last:border-b-0"
                >
                  <ErSkeleton className="h-4 w-44" />
                  <ErSkeleton className="h-9 w-20 rounded-er-control" />
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-er-divider">
              {breakers.map((breaker) => {
                const isPaused = Boolean(settings?.[breaker.id]);
                return (
                  <div key={breaker.id} className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
                    <div>
                      <p className="text-sm font-bold text-er-text">{breaker.label}</p>
                      <p className="text-xs text-er-muted">
                        {isPaused ? 'Paused — operations halted' : 'Active — operating normally'}
                      </p>
                    </div>
                    <ErButton
                      variant={isPaused ? 'danger-outline' : 'toggle'}
                      active={!isPaused}
                      size="sm"
                      aria-pressed={!isPaused}
                      onClick={() => toggleCircuitBreaker(breaker.id, isPaused)}
                    >
                      {isPaused ? 'Paused' : 'Active'}
                    </ErButton>
                  </div>
                );
              })}
            </div>
          )}
        </ErCard>

        {/* One Naira Story Tracer */}
        <ErCard variant="navy" padding="lg" className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-er-control bg-[var(--sidebar-elevated)] text-er-green flex items-center justify-center shrink-0">
              <Search className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-er-inverse">One Naira Story Trace</h2>
              <p className="text-xs text-er-navy-muted">Trace double-entry journal rows by ID</p>
            </div>
          </div>

          <form onSubmit={runOneNairaTrace} className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="ledger-trace-id" className="sr-only">
              Operation ID, User ID, or Errand ID
            </label>
            <ErInput
              id="ledger-trace-id"
              type="text"
              placeholder="Operation ID, User ID, or Errand ID"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
            />
            <ErButton
              type="submit"
              variant="primary"
              size="md"
              isLoading={tracing}
              loadingLabel="Tracing…"
              disabled={!lookupId.trim()}
            >
              Trace
            </ErButton>
          </form>

          {traceResult ? (
            <div className="bg-[var(--sidebar-elevated)] rounded-er-control p-4 text-xs font-mono text-er-green overflow-auto max-h-60 border border-[var(--border-sidebar)]">
              <pre>{JSON.stringify(traceResult, null, 2)}</pre>
            </div>
          ) : !tracing ? (
            <p className="text-xs text-er-navy-muted py-3">
              Enter an Operation, User, or Errand ID to trace its full immutable double-entry lifecycle.
            </p>
          ) : null}
        </ErCard>
      </div>
    </div>
  );
}
