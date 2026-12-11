'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { authFetch } from '@/lib/apiClient';
import { ErBanner, ErButton, ErCard, ErFormField, ErInput, ErTextarea } from '@/components/er';

const FAQS = [
  {
    q: 'How does escrow protect my money?',
    a: 'Your delivery fare and optional Item Purchase Budget are held in escrow when you post an errand. Funds are only released to the Runner when you share your 4-digit Delivery PIN upon receiving your item.',
  },
  {
    q: 'What happens if the item costs less than my Item Purchase Budget?',
    a: 'Your Runner logs the actual receipt amount at pickup. When you share your 4-digit PIN, any unspent balance is refunded automatically to your wallet.',
  },
  {
    q: 'Can I cancel an errand?',
    a: 'You can cancel for a 100% automatic refund anytime before a Runner accepts. Once accepted, use Report Issue on the errand page.',
  },
  {
    q: 'How do I become a verified Runner?',
    a: 'Switch to Runner mode or open Verify Student ID to submit your UniUyo Matric / Reg Number, Student ID card photo, and selfie holding your ID.',
  },
];

export default function SupportPage() {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSent(false);

    if (!subject.trim() || !message.trim()) {
      toast.error('Please enter a subject and message.');
      return;
    }

    setSending(true);
    try {
      const res = await authFetch('/api/support', {
        method: 'POST',
        body: JSON.stringify({
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'Could not send support message');
      }

      setSent(true);
      setSubject('');
      setMessage('');
      toast.success('Support email sent! Check your inbox for confirmation.');
    } catch (err: any) {
      const msg = err?.message || 'Failed to send support message';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Help &amp; Support
        </h1>
        <p className="text-sm text-er-muted">
          Answers on escrow, Delivery PINs, CampusPass, and Runner verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <ErCard padding="lg" className="lg:col-span-7 space-y-5">
          <h2 className="text-lg font-bold text-er-text">Frequently asked questions</h2>
          <div className="space-y-4">
            {FAQS.map((item) => (
              <div key={item.q} className="pb-4 border-b border-er-divider last:border-b-0 last:pb-0 space-y-1">
                <h3 className="text-[15px] font-bold text-er-text">{item.q}</h3>
                <p className="text-sm text-er-muted leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </ErCard>

        <ErCard padding="lg" className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold text-er-text">Contact campus support</h2>

          {sent && (
            <ErBanner variant="info">
              Your email has been sent to campus support and a confirmation was sent to your inbox. For urgent active errand disputes, open{' '}
              <Link href="/dashboard/errands" className="underline font-bold">
                Activity
              </Link>{' '}
              and select Report Issue.
            </ErBanner>
          )}

          {errorMsg && <ErBanner variant="danger">{errorMsg}</ErBanner>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <ErFormField id="support-subject" label="Subject" required>
              <ErInput
                id="support-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Receipt question on #ER-4821"
                required
              />
            </ErFormField>
            <ErFormField id="support-message" label="Message" required>
              <ErTextarea
                id="support-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
                rows={4}
                required
              />
            </ErFormField>
            <ErButton
              type="submit"
              variant="primary"
              fullWidth
              isLoading={sending}
              loadingLabel="Sending…"
              isSuccess={sent}
            >
              Send message
            </ErButton>
          </form>
        </ErCard>
      </div>
    </div>
  );
}
