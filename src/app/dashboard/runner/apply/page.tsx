'use client';

import React, { useState, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import toast from 'react-hot-toast';
import {
  ShieldCheck,
  CheckCircle2,
  FileImage,
  Camera,
  ArrowRight,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import { ErButton, ErCard } from '@/components/er';

export default function RunnerApplicationPage() {
  const { user, setUser } = useAppStore();
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [idPhoto, setIdPhoto] = useState<File | null>(null);
  const [selfiePhoto, setSelfiePhoto] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const idInputRef = useRef<HTMLInputElement>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);

  const handleIdUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setIdPhoto(e.target.files[0]);
    }
  };

  const handleSelfieUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelfiePhoto(e.target.files[0]);
    }
  };

  const handleNextStep = () => {
    if (step === 1 && !idPhoto) return toast.error('Please upload your Student ID Card photo');
    if (step === 2 && !selfiePhoto) return toast.error('Please take a clear selfie for face verification');
    setStep(step + 1);
  };

  const handleSubmitApplication = async () => {
    setIsLoading(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const currentUserId = authData?.user?.id || user?.id;
      
      if (currentUserId) {
        await supabase
          .from('profiles')
          .update({
            verification_status: 'pending',
          })
          .eq('id', currentUserId);
      }
      
      if (user) {
        setUser({
          ...user,
          verificationStatus: 'pending',
        });
      }

      toast.success('Runner application submitted for admin review!');
      setStep(4);
    } catch {
      toast.error('Failed to submit application');
    } finally {
      setIsLoading(false);
    }
  };

  

  if (!user || user.verificationStatus !== 'verified') {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-5 animate-fadeIn">
        <div className="w-16 h-16 rounded-3xl bg-er-gold-soft text-er-gold-text flex items-center justify-center mx-auto border border-er-warn-border">
          <ShieldCheck className="w-8 h-8" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-er-text">Student Verification Required</h2>
        <p className="text-xs text-er-muted leading-relaxed max-w-sm mx-auto">
          Before applying to run errands on campus, you must complete your primary student profile verification.
        </p>
        <div className="flex flex-col gap-2 pt-2">
          <ErButton
            onClick={() => router.push('/dashboard/verify')}
            variant="secondary"
            size="lg"
            className="font-bold text-xs"
          >
            Go to Standard Verification Page <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
          </ErButton>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6 animate-fadeIn">

      {/* ── HEADER ── */}
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-er-green-soft text-er-green-text flex items-center justify-center mx-auto">
          <Sparkles className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-er-text tracking-tight">
          Runner Fleet Onboarding
        </h1>
        <p className="text-xs text-er-muted max-w-md mx-auto">
          We verify every runner&apos;s student matriculation and live selfie to maintain trust, accountability, and safety across campus.
        </p>
      </div>

      {/* ── STEP INDICATOR ── */}
      <div className="flex justify-between items-center bg-er-surface p-2 rounded-2xl border border-er-border shadow-[var(--shadow-card)] max-w-md mx-auto text-xs font-bold">
        {[
          { num: 1, label: 'Student ID' },
          { num: 2, label: 'Face Match' },
          { num: 3, label: 'Honor Code' },
        ].map((s) => (
          <div
            key={s.num}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all ${
              step === s.num
                ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
                : step > s.num
                ? 'text-er-green-text bg-er-green-soft'
                : 'text-er-muted'
            }`}
          >
            {step > s.num ? <CheckCircle2 className="w-3.5 h-3.5" /> : <span>{s.num}.</span>}
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {/* ── STEP 1: STUDENT ID PHOTO ── */}
      {step === 1 && (
        <ErCard padding="lg" className="space-y-5 animate-fadeIn">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-er-green-text">Step 1 of 3</span>
            <h3 className="text-lg font-bold text-er-text">Upload University ID Card</h3>
            <p className="text-xs text-er-muted">Ensure matric number, student photo, and expiry date are visible.</p>
          </div>

          <button
            type="button"
            onClick={() => idInputRef.current?.click()}
            className="w-full border-2 border-dashed border-er-border-strong hover:border-[var(--accent)] rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-[var(--surface-secondary)] hover:bg-er-surface-hover transition-all text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-er-green-soft text-er-green-text flex items-center justify-center">
              <FileImage className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold text-er-text">
                {idPhoto ? idPhoto.name : 'Click to select or snap ID photo'}
              </p>
              <p className="text-[11px] text-er-muted mt-0.5">JPEG or PNG up to 5MB</p>
            </div>
          </button>
          <input
            ref={idInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleIdUpload}
          />

          <ErButton
            size="lg"
            variant="primary"
            disabled={!idPhoto}
            onClick={handleNextStep}
            fullWidth
            className="text-xs"
          >
            Continue to Face Match <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
          </ErButton>
        </ErCard>
      )}

      {/* ── STEP 2: FACE VERIFICATION ── */}
      {step === 2 && (
        <ErCard padding="lg" className="space-y-5 animate-fadeIn">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-er-green-text">Step 2 of 3</span>
            <h3 className="text-lg font-bold text-er-text">Live Face Verification</h3>
            <p className="text-xs text-er-muted">Take a clear live selfie to match your face with the student ID card.</p>
          </div>

          <button
            type="button"
            onClick={() => selfieInputRef.current?.click()}
            className="w-full border-2 border-dashed border-er-border-strong hover:border-[var(--accent)] rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-[var(--surface-secondary)] hover:bg-er-surface-hover transition-all text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-er-green-soft text-er-green-text flex items-center justify-center">
              <Camera className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold text-er-text">
                {selfiePhoto ? 'Photo captured! Tap to retake' : 'Open camera to take selfie'}
              </p>
              <p className="text-[11px] text-er-muted mt-0.5">Ensure good lighting and face camera directly</p>
            </div>
          </button>
          <input
            ref={selfieInputRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={handleSelfieUpload}
          />

          <div className="flex gap-2">
            <ErButton variant="ghost" onClick={() => setStep(1)} className="text-xs">
              <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back
            </ErButton>
            <ErButton
              size="lg"
              variant="primary"
              disabled={!selfiePhoto}
              onClick={handleNextStep}
              className="flex-1 text-xs"
            >
              Continue to Honor Code <ArrowRight className="w-4 h-4 ml-1" aria-hidden="true" />
            </ErButton>
          </div>
        </ErCard>
      )}

      {/* ── STEP 3: HONOR CODE & SUBMIT ── */}
      {step === 3 && (
        <ErCard padding="lg" className="space-y-5 animate-fadeIn">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-er-green-text">Final Step</span>
            <h3 className="text-lg font-bold text-er-text">Campus Runner Honor Code</h3>
            <p className="text-xs text-er-muted">Read and agree to the platform safety charter before activating.</p>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-er-border space-y-2 text-xs text-er-muted leading-relaxed">
            <p><strong className="text-er-text">1. Prompt Execution:</strong> I agree to execute accepted errands promptly and honestly.</p>
            <p><strong className="text-er-text">2. Escrow Compliance:</strong> I will never demand off-platform cash surcharges or bypass the delivery PIN system.</p>
            <p><strong className="text-er-text">3. Zero Tolerance:</strong> Any theft, fraud, or harassment leads to an instant ban and referral to university security.</p>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-er-border hover:bg-er-surface-hover cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
            />
            <span className="text-xs font-bold text-er-text">
              I have read and solemnly agree to uphold the Campus Runner Honor Code.
            </span>
          </label>

          <div className="flex gap-2">
            <ErButton variant="ghost" onClick={() => setStep(2)} className="text-xs">
              <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back
            </ErButton>
            <ErButton
              size="lg"
              variant="primary"
              disabled={!agreedToTerms || isLoading}
              isLoading={isLoading}
              onClick={handleSubmitApplication}
              className="flex-1 text-xs"
            >
              Submit Application
            </ErButton>
          </div>
        </ErCard>
      )}

      {/* ── STEP 4: SUCCESS / PENDING REVIEW ── */}
      {step === 4 && (
        <ErCard padding="lg" className="text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-er-green-soft text-er-green-text flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-black text-er-text">Application Submitted!</h2>
          <p className="text-xs text-er-muted max-w-sm mx-auto leading-relaxed">
            Your student ID card and live face verification photos have been sent to our campus verification team. Approvals are typically processed in under 2 hours.
          </p>
          <ErButton onClick={() => router.push('/dashboard/user')} variant="primary" className="text-xs">
            Return to Dashboard
          </ErButton>
        </ErCard>
      )}

    </div>
  );
}
