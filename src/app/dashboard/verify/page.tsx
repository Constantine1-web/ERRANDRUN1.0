'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock, ShieldCheck } from 'lucide-react';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import toast from 'react-hot-toast';
import {
  ErAuthSplit,
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErFileInput,
  ErFormField,
  ErInput,
  ErSelect,
  ErSkeletonFormCard,
} from '@/components/er';

type VerificationState = 'unverified' | 'pending_review' | 'rejected' | 'verified' | 'expired';

interface ApplicationSummary {
  id: string;
  reg_number: string;
  transport_method: string;
  status: string;
  admin_notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

const MATRIC_REGEX = /^\d{2}\/([A-Z]{2,5}\/)+\d{3,4}$/;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export default function VerificationPage() {
  const router = useRouter();
  const { user, setUser } = useAppStore();

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [verifyState, setVerifyState] = useState<VerificationState>('unverified');
  const [application, setApplication] = useState<ApplicationSummary | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  const [matricNumber, setMatricNumber] = useState(user?.studentId || '');
  const [transportMethod, setTransportMethod] = useState<'foot' | 'bicycle' | 'shuttle' | 'motorcycle'>('foot');
  const [idFile, setIdFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [idPreview, setIdPreview] = useState<string | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!idFile) {
      setIdPreview(null);
      return;
    }
    const url = URL.createObjectURL(idFile);
    setIdPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [idFile]);

  useEffect(() => {
    if (!selfieFile) {
      setSelfiePreview(null);
      return;
    }
    const url = URL.createObjectURL(selfieFile);
    setSelfiePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selfieFile]);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await authFetch('/api/verification/status');
        if (res.status === 401) {
          router.replace('/login?next=/dashboard/verify');
          return;
        }
        const json = await res.json();
        if (!active || !json?.success) return;

        setVerifyState(json.state || 'unverified');
        setApplication(json.application || null);
        setExpiresAt(json.profile?.verificationExpiresAt || null);

        const initialMatric = json.application?.reg_number || json.profile?.studentId || '';
        if (initialMatric) setMatricNumber(initialMatric);
        if (json.application?.transport_method) {
          setTransportMethod(json.application.transport_method);
        }

        if (user && json.profile) {
          setUser({
            ...user,
            role: json.profile.role || user.role,
            studentId: json.profile.studentId || user.studentId,
            verificationStatus: json.profile.verificationStatus || user.verificationStatus,
          });
        }
      } catch {
        // Leave default unverified form accessible on transient network errors
      } finally {
        if (active) setLoadingStatus(false);
      }
    };

    loadStatus();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const handleFilePick = (
    file: File | null,
    setter: (f: File | null) => void,
    label: string,
  ) => {
    setErrorMsg(null);
    if (!file) {
      setter(null);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setErrorMsg(`${label} must be an image file (JPEG, PNG, or WebP).`);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg(`${label} must be 5 MB or smaller.`);
      return;
    }
    setter(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanMatric = matricNumber.trim().toUpperCase();
    if (!MATRIC_REGEX.test(cleanMatric)) {
      setErrorMsg('Enter a valid Matric / Reg Number (e.g. 20/ENG/123 or 21/MS/CO/123).');
      return;
    }
    if (!idFile || !selfieFile) {
      setErrorMsg('Please attach both your Student ID card and a selfie holding your ID.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('matricNumber', cleanMatric);
      formData.append('transportMethod', transportMethod);
      formData.append('idCard', idFile);
      formData.append('selfie', selfieFile);

      const res = await authFetch('/api/verification/submit', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Verification submission failed');
      }

      if (user) {
        setUser({
          ...user,
          studentId: cleanMatric,
          verificationStatus: 'pending',
        });
      }

      setApplication(data.application || { id: '', reg_number: cleanMatric, transport_method: transportMethod, status: 'pending' });
      setVerifyState('pending_review');
      setJustSubmitted(true);
      toast.success('Verification documents uploaded for review');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ErAuthSplit
      headlineTop={'Verified once.\nTrusted on'}
      headlineAccent="every run."
      description="Every Runner is a verified student. Send your student ID and selfie so requesters know who is coming."
    >
      {loadingStatus ? (
        <ErSkeletonFormCard fields={4} />
      ) : verifyState === 'verified' ? (
        <div className="space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-er-control bg-er-green-soft text-er-green-text flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-er-text">Student ID verified</h2>
              {matricNumber && (
                <p className="font-mono text-xs text-er-muted mt-0.5">{matricNumber}</p>
              )}
            </div>
          </div>

          <ErBanner variant="info">
            Your UniUyo student identity is verified. You can request errands and accept runs across campus.
            {expiresAt
              ? ` Valid until ${new Date(expiresAt).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}.`
              : ''}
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
      ) : verifyState === 'pending_review' ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-er-control bg-er-gold-soft text-er-gold-text flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-er-text">
                {justSubmitted ? 'Verification submitted' : 'Under review'}
              </h2>
            </div>
            <ErBadge status="pending" label="Pending review" />
          </div>

          <ErBanner variant="info">
            Our campus operations team is checking your Student ID and selfie. You will be notified as soon as your account is approved.
          </ErBanner>

          {application && (
            <ErCard padding="md" className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-er-muted">Matric / Reg No.</span>
                <span className="font-mono font-bold text-er-text">{application.reg_number}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-er-muted">Campus Transport</span>
                <span className="font-semibold text-er-text capitalize">{application.transport_method}</span>
              </div>
              {application.updated_at && (
                <div className="flex justify-between gap-3">
                  <span className="text-er-muted">Submitted</span>
                  <span className="font-mono text-er-text">
                    {new Date(application.updated_at).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              )}
            </ErCard>
          )}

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

          {verifyState === 'rejected' && (
            <ErBanner variant="danger">
              <strong>Verification not approved:</strong>{' '}
              {application?.admin_notes
                ? application.admin_notes
                : 'Your previous verification was rejected. Please re-upload a clear photo of your Student ID and selfie.'}
            </ErBanner>
          )}

          {verifyState === 'expired' && (
            <ErBanner variant="highlight">
              Your annual student verification has expired. Upload fresh ID photos to renew Runner access.
            </ErBanner>
          )}

          {errorMsg && <ErBanner variant="danger">{errorMsg}</ErBanner>}

          <ErFormField
            id="verify-matric"
            label="Matric / Reg Number"
            hint="Format: 20/ENG/123 or 21/MS/CO/123"
            required
          >
            <ErInput
              id="verify-matric"
              value={matricNumber}
              onChange={(e) => setMatricNumber(e.target.value)}
              placeholder="20/ENG/123"
              required
            />
          </ErFormField>

          <ErFormField id="verify-transport" label="Primary campus transport">
            <ErSelect
              id="verify-transport"
              value={transportMethod}
              onChange={(e) => setTransportMethod(e.target.value as any)}
            >
              <option value="foot">On Foot</option>
              <option value="bicycle">Bicycle</option>
              <option value="shuttle">Campus Shuttle</option>
              <option value="motorcycle">Motorcycle</option>
            </ErSelect>
          </ErFormField>

          <ErFormField id="verify-id-card" label="Student ID card" hint="Clear front photo (JPEG/PNG/WebP, max 5MB)" required>
            <ErFileInput
              id="verify-id-card"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) =>
                handleFilePick(e.target.files?.[0] || null, setIdFile, 'Student ID card')
              }
              required
            />
            {idPreview && (
              <div className="mt-2 rounded-er-control border border-er-border bg-[var(--surface-secondary)] p-2 flex items-center gap-3">
                <img
                  src={idPreview}
                  alt="Selected student ID preview"
                  className="w-16 h-12 rounded object-cover border border-er-border shrink-0"
                />
                <span className="text-xs font-medium text-er-text truncate">{idFile?.name}</span>
              </div>
            )}
          </ErFormField>

          <ErFormField id="verify-selfie" label="Selfie holding your ID" hint="Face & ID clearly visible in good lighting" required>
            <ErFileInput
              id="verify-selfie"
              accept="image/jpeg,image/png,image/webp"
              capture="user"
              onChange={(e) =>
                handleFilePick(e.target.files?.[0] || null, setSelfieFile, 'Selfie holding ID')
              }
              required
            />
            {selfiePreview && (
              <div className="mt-2 rounded-er-control border border-er-border bg-[var(--surface-secondary)] p-2 flex items-center gap-3">
                <img
                  src={selfiePreview}
                  alt="Selected selfie holding ID preview"
                  className="w-16 h-12 rounded object-cover border border-er-border shrink-0"
                />
                <span className="text-xs font-medium text-er-text truncate">{selfieFile?.name}</span>
              </div>
            )}
          </ErFormField>

          <ErButton
            type="submit"
            variant="primary"
            fullWidth
            isLoading={submitting}
            loadingLabel="Uploading & submitting…"
            isSuccess={justSubmitted}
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
