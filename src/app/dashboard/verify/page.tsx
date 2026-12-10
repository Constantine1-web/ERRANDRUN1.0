'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { useAppStore } from '@/lib/store';
import toast from 'react-hot-toast';
import {
  ErAuthSplit,
  ErBanner,
  ErButton,
  ErFileInput,
  ErFormField,
  ErInput,
} from '@/components/er';

export default function VerificationPage() {
  const router = useRouter();
  const { user, setUser } = useAppStore();

  const [matricNumber, setMatricNumber] = useState(user?.studentId || '');
  const [idFile, setIdFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (matricNumber.trim().length < 5) {
      setErrorMsg('Enter a valid Matric / Reg Number (e.g. 20/ENG/123).');
      return;
    }
    if (!idFile || !selfieFile) {
      setErrorMsg('Please attach both your Student ID card and a selfie holding your ID.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) {
        router.push('/login');
        return;
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          student_id: matricNumber.trim().toUpperCase(),
          verification_status: 'pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', authUser.id);

      if (error) throw error;

      if (user) {
        setUser({
          ...user,
          studentId: matricNumber.trim().toUpperCase(),
          verificationStatus: 'pending',
        });
      }

      setSubmitted(true);
      toast.success('Verification submitted for review');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const status = submitted ? 'pending' : user?.verificationStatus;

  return (
    <ErAuthSplit
      headlineTop={'Verified once.\nTrusted on'}
      headlineAccent="every run."
      description="Every Runner is a verified student. Send your student ID so requesters know who is coming."
    >
      {status === 'verified' ? (
        <div className="space-y-5">
          <h2 className="text-3xl font-bold text-er-text">Student ID verified</h2>
          <ErBanner variant="info">
            Your UniUyo student identity is verified. You can request errands and accept runs.
          </ErBanner>
          <div className="flex flex-col gap-3">
            <ErButton variant="primary" fullWidth onClick={() => router.push('/dashboard/runner')}>
              Go to Runner Dashboard
            </ErButton>
            <Link
              href="/dashboard/user"
              className="text-center text-sm font-semibold text-er-green-text underline py-2"
            >
              Back to requesting
            </Link>
          </div>
        </div>
      ) : status === 'pending' && submitted ? (
        <div className="space-y-5">
          <h2 className="text-3xl font-bold text-er-text">Verification submitted</h2>
          <ErBanner variant="info">
            Our campus operations team is reviewing your Student ID and selfie. You will be notified once approved.
          </ErBanner>
          <ErButton variant="primary" fullWidth onClick={() => router.push('/dashboard/user')}>
            Back to requesting
          </ErButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <h2 className="text-3xl font-bold text-er-text tracking-tight">Verify your student ID</h2>
            <p className="text-sm text-er-muted">Required before you can accept errands.</p>
          </div>

          {status === 'rejected' && (
            <ErBanner variant="danger">
              Your previous verification was rejected. Please re-upload a clear photo of your Student ID and selfie.
            </ErBanner>
          )}

          {errorMsg && <ErBanner variant="danger">{errorMsg}</ErBanner>}

          <ErFormField id="verify-matric" label="Matric / Reg Number" required>
            <ErInput
              id="verify-matric"
              value={matricNumber}
              onChange={(e) => setMatricNumber(e.target.value)}
              placeholder="20/ENG/123"
              required
            />
          </ErFormField>

          <ErFormField id="verify-id-card" label="Student ID card" required>
            <ErFileInput
              id="verify-id-card"
              accept="image/*"
              onChange={(e) => setIdFile(e.target.files?.[0] || null)}
              required
            />
          </ErFormField>

          <ErFormField id="verify-selfie" label="Selfie holding your ID" required>
            <ErFileInput
              id="verify-selfie"
              accept="image/*"
              capture="user"
              onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
              required
            />
          </ErFormField>

          <ErButton
            type="submit"
            variant="primary"
            fullWidth
            isLoading={submitting}
            loadingLabel="Submitting…"
            isSuccess={submitted}
          >
            Submit for verification
          </ErButton>

          <div className="text-center pt-1">
            <Link
              href="/dashboard/user"
              className="text-sm font-semibold text-er-green-text underline"
            >
              Back to requesting
            </Link>
          </div>
        </form>
      )}
    </ErAuthSplit>
  );
}
