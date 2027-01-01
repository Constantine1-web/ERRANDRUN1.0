'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { calculateDistance, calculateErrandEscrowQuote, formatCurrency } from '@/utils/pricing';
import type { ErrandCategory } from '@/types';
import toast from 'react-hot-toast';
import { MapPicker } from '@/components/MapPicker';
import {
  ErBanner,
  ErButton,
  ErCard,
  ErFormField,
  ErInput,
  ErModal,
  ErSkeletonFormCard,
  ErStepper,
  ErTextarea,
} from '@/components/er';

const WIZARD_STEPS = [
  { number: 1, label: 'The Basics' },
  { number: 2, label: 'Pickup' },
  { number: 3, label: 'Dropoff' },
  { number: 4, label: 'Preferences' },
  { number: 5, label: 'Review & Pay' },
];

const CATEGORIES: { label: string; value: ErrandCategory }[] = [
  { label: 'Food & Meals', value: 'food_delivery' },
  { label: 'Printing & Documents', value: 'academic' },
  { label: 'Queue Stand-in', value: 'campus_errand' },
  { label: 'Shopping Assistance', value: 'personal' },
  { label: 'Deliveries', value: 'personal' },
  { label: 'Administrative Errands', value: 'custom' },
];

const DRAFT_STORAGE_KEY = 'er_new_errand_draft_v1';

function NewErrandContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState(1);
  const [draftHydrated, setDraftHydrated] = useState(false);

  // Step 1
  const [selectedCategoryLabel, setSelectedCategoryLabel] = useState('Food & Meals');
  const [category, setCategory] = useState<ErrandCategory>('food_delivery');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Step 2 (Pickup)
  const [pickupLocation, setPickupLocation] = useState('');
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [pickupInstructions, setPickupInstructions] = useState('');
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);

  // Step 3 (Dropoff)
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [dropoffCoords, setDropoffCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropoffMapPickerOpen, setDropoffMapPickerOpen] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  // Step 4 (Preferences)
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [heavyBulky, setHeavyBulky] = useState(false);
  const [itemBudgetInput, setItemBudgetInput] = useState('0');

  // CampusPass + submission state
  const [hasCampusPass, setHasCampusPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdSuccess, setCreatedSuccess] = useState(false);
  const [insufficientModal, setInsufficientModal] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });
  const [verifyRequiredModal, setVerifyRequiredModal] = useState(false);

  // Restore draft from sessionStorage (URL query params override if present)
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.step === 'number' && d.step >= 1 && d.step <= 5) setStep(d.step);
        if (d.selectedCategoryLabel) setSelectedCategoryLabel(d.selectedCategoryLabel);
        if (d.category) setCategory(d.category);
        if (typeof d.title === 'string') setTitle(d.title);
        if (typeof d.description === 'string') setDescription(d.description);
        if (typeof d.pickupLocation === 'string') setPickupLocation(d.pickupLocation);
        if (typeof d.nearbyLandmark === 'string') setNearbyLandmark(d.nearbyLandmark);
        if (typeof d.pickupInstructions === 'string') setPickupInstructions(d.pickupInstructions);
        if (d.pickupCoords) setPickupCoords(d.pickupCoords);
        if (typeof d.dropoffLocation === 'string') setDropoffLocation(d.dropoffLocation);
        if (d.dropoffCoords) setDropoffCoords(d.dropoffCoords);
        if (typeof d.recipientName === 'string') setRecipientName(d.recipientName);
        if (typeof d.recipientPhone === 'string') setRecipientPhone(d.recipientPhone);
        if (typeof d.deliveryInstructions === 'string') setDeliveryInstructions(d.deliveryInstructions);
        if (typeof d.expressDelivery === 'boolean') setExpressDelivery(d.expressDelivery);
        if (typeof d.heavyBulky === 'boolean') setHeavyBulky(d.heavyBulky);
        if (typeof d.itemBudgetInput === 'string') setItemBudgetInput(d.itemBudgetInput);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setDraftHydrated(true);
    }
  }, []);

  useEffect(() => {
    const paramCat = searchParams.get('category') as ErrandCategory | null;
    const paramQ = searchParams.get('q');
    if (paramQ) setTitle(paramQ);
    if (paramCat) {
      const match = CATEGORIES.find((c) => c.value === paramCat);
      if (match) {
        setCategory(match.value);
        setSelectedCategoryLabel(match.label);
      }
    }
  }, [searchParams]);

  // Persist wizard draft to sessionStorage on every field or step change
  useEffect(() => {
    if (!draftHydrated) return;
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          step,
          selectedCategoryLabel,
          category,
          title,
          description,
          pickupLocation,
          nearbyLandmark,
          pickupInstructions,
          pickupCoords,
          dropoffLocation,
          dropoffCoords,
          recipientName,
          recipientPhone,
          deliveryInstructions,
          expressDelivery,
          heavyBulky,
          itemBudgetInput,
        }),
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    draftHydrated,
    step,
    selectedCategoryLabel,
    category,
    title,
    description,
    pickupLocation,
    nearbyLandmark,
    pickupInstructions,
    pickupCoords,
    dropoffLocation,
    dropoffCoords,
    recipientName,
    recipientPhone,
    deliveryInstructions,
    expressDelivery,
    heavyBulky,
    itemBudgetInput,
  ]);

  useEffect(() => {
    authFetch('/api/subscriptions/campus-pass')
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data?.activePass) setHasCampusPass(true);
      })
      .catch(() => {});
  }, []);

  const itemBudget = useMemo(() => {
    const n = Number(itemBudgetInput || 0);
    return Number.isFinite(n) && n > 0 ? Math.min(100000, Math.round(n)) : 0;
  }, [itemBudgetInput]);

  // Exact same deterministic formula used server-side in POST /api/errands/create
  const distanceKm = useMemo(() => {
    if (pickupCoords?.lat && pickupCoords?.lng && dropoffCoords?.lat && dropoffCoords?.lng) {
      return calculateDistance(pickupCoords.lat, pickupCoords.lng, dropoffCoords.lat, dropoffCoords.lng);
    }
    return 1.0;
  }, [pickupCoords, dropoffCoords]);

  const pricing = useMemo(
    () =>
      calculateErrandEscrowQuote({
        distanceKm,
        isBulky: heavyBulky,
        isExpress: expressDelivery,
        itemBudget,
        hasCampusPass,
      }),
    [distanceKm, heavyBulky, expressDelivery, hasCampusPass, itemBudget],
  );

  const handleContinue = () => {
    if (step === 1 && title.trim().length < 3) {
      toast.error('Please enter a title (at least 3 characters).');
      return;
    }
    if (step === 2 && pickupLocation.trim().length < 2) {
      toast.error('Please enter a pickup location.');
      return;
    }
    if (step === 3 && dropoffLocation.trim().length < 2) {
      toast.error('Please enter a dropoff location.');
      return;
    }
    setStep((prev) => Math.min(prev + 1, 5));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error('Please sign in first.');
        router.push('/login');
        return;
      }

      const combinedNotes = [
        nearbyLandmark && `Landmark: ${nearbyLandmark}`,
        pickupInstructions && `Pickup: ${pickupInstructions}`,
        deliveryInstructions && `Delivery: ${deliveryInstructions}`,
      ]
        .filter(Boolean)
        .join(' | ');

      const res = await authFetch('/api/errands/create', {
        method: 'POST',
        body: JSON.stringify({
          category,
          title: title.trim(),
          description: description.trim() || selectedCategoryLabel,
          pickup_location: pickupLocation.trim(),
          delivery_location: dropoffLocation.trim(),
          pickup_coordinates: pickupCoords,
          delivery_coordinates: dropoffCoords,
          priority: expressDelivery ? 'urgent' : 'normal',
          has_queue: selectedCategoryLabel === 'Queue Stand-in',
          is_bulky: heavyBulky,
          item_budget: itemBudget,
          notes: combinedNotes || undefined,
          guest_name: recipientName.trim() || undefined,
          guest_phone: recipientPhone.trim() || undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (res.status === 403 && data?.error?.toLowerCase().includes('verified')) {
          setVerifyRequiredModal(true);
          setSubmitting(false);
          return;
        }
        if (data?.error?.toLowerCase().includes('insufficient')) {
          setInsufficientModal({ open: true, message: data.error });
          setSubmitting(false);
          return;
        }
        throw new Error(data?.error || 'Failed to create errand');
      }

      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
      setCreatedSuccess(true);
      toast.success('Errand requested! Escrow secured.');
      setTimeout(() => {
        router.push(`/dashboard/user/errand/${data.errandId}?created=1`);
      }, 420);
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit errand');
      setSubmitting(false);
    }
  };

  const currentHeading = WIZARD_STEPS[step - 1]?.label ?? 'New errand';

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Page Title */}
      <div className="space-y-1">
        <p className="text-sm text-er-muted">
          <Link href="/dashboard/errands" className="hover:underline">
            Activity
          </Link>{' '}
          / New errand
        </p>
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          {currentHeading}
        </h1>
      </div>

      {/* 5-Step Progress Bar */}
      <ErStepper steps={WIZARD_STEPS} currentStep={step} />

      {/* STEP 1: The Basics */}
      {step === 1 && (
        <ErCard padding="lg" className="space-y-6">
          <div className="space-y-2.5">
            <span className="block text-sm font-bold text-er-text">Category</span>
            <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Errand category">
              {CATEGORIES.map((cat) => {
                const selected = selectedCategoryLabel === cat.label;
                return (
                  <button
                    key={cat.label}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setSelectedCategoryLabel(cat.label);
                      setCategory(cat.value);
                    }}
                    className={[
                      'min-h-[44px] px-4 rounded-er-control text-sm font-semibold border transition-colors',
                      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                      selected
                        ? 'border-[var(--text)] bg-er-surface text-er-text border-2 shadow-[var(--shadow-card)]'
                        : 'border-er-border bg-er-surface text-er-text hover:bg-er-surface-hover',
                    ].join(' ')}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <ErFormField id="errand-title" label="Title" required>
            <ErInput
              id="errand-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Jollof rice and chicken"
              required
            />
          </ErFormField>

          <ErFormField id="errand-description" label="Description">
            <ErTextarea
              id="errand-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What should your Runner know?"
              rows={4}
            />
          </ErFormField>
        </ErCard>
      )}

      {/* STEP 2: Pickup */}
      {step === 2 && (
        <ErCard padding="lg" className="space-y-5">
          <ErFormField id="pickup-location" label="Pickup location" required>
            <ErInput
              id="pickup-location"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              placeholder="Main Cafeteria"
              required
            />
          </ErFormField>

          <ErFormField id="nearby-landmark" label="Nearby landmark">
            <ErInput
              id="nearby-landmark"
              value={nearbyLandmark}
              onChange={(e) => setNearbyLandmark(e.target.value)}
              placeholder="e.g. beside the main entrance"
            />
          </ErFormField>

          <ErFormField id="pickup-instructions" label="Pickup instructions">
            <ErTextarea
              id="pickup-instructions"
              value={pickupInstructions}
              onChange={(e) => setPickupInstructions(e.target.value)}
              placeholder="Counter, order name, anything to collect"
              rows={3}
            />
          </ErFormField>

          {/* Interactive Campus Map Pin Surface */}
          <button
            type="button"
            onClick={() => setMapPickerOpen(true)}
            aria-label="Pin pickup location on campus map"
            className="w-full h-40 rounded-er-control bg-er-map border border-er-border relative overflow-hidden flex flex-col items-center justify-center gap-2 hover:border-[var(--accent)] transition-colors"
          >
            <div className="absolute inset-y-0 left-1/3 w-2 bg-er-surface" aria-hidden="true" />
            <div className="absolute inset-x-0 top-1/2 h-2 bg-er-surface" aria-hidden="true" />
            <span className="relative z-10 w-4 h-4 rounded-full bg-er-green border-2 border-er-navy" />
            <span className="relative z-10 text-xs font-semibold px-2.5 py-1 rounded-full bg-er-surface/90 border border-er-border text-er-text">
              {pickupCoords
                ? `Pinned (${pickupCoords.lat.toFixed(4)}, ${pickupCoords.lng.toFixed(4)}) · Tap to adjust`
                : 'Tap to pin pickup location on campus map'}
            </span>
          </button>
        </ErCard>
      )}

      {/* STEP 3: Dropoff */}
      {step === 3 && (
        <ErCard padding="lg" className="space-y-5">
          <ErFormField id="dropoff-location" label="Dropoff location" required>
            <ErInput
              id="dropoff-location"
              value={dropoffLocation}
              onChange={(e) => setDropoffLocation(e.target.value)}
              placeholder="Hostel B, Room 12"
              required
            />
          </ErFormField>

          <ErFormField id="recipient-name" label="Recipient name">
            <ErInput
              id="recipient-name"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Adeola Okon"
            />
          </ErFormField>

          <ErFormField id="recipient-phone" label="Recipient phone number">
            <ErInput
              id="recipient-phone"
              type="tel"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="080 0000 0000"
            />
          </ErFormField>

          <ErFormField id="delivery-instructions" label="Delivery instructions">
            <ErTextarea
              id="delivery-instructions"
              value={deliveryInstructions}
              onChange={(e) => setDeliveryInstructions(e.target.value)}
              placeholder="e.g. call when you reach the gate"
              rows={3}
            />
          </ErFormField>

          <button
            type="button"
            onClick={() => setDropoffMapPickerOpen(true)}
            aria-label="Pin dropoff location on campus map"
            className="w-full h-36 rounded-er-control bg-er-map border border-er-border relative overflow-hidden flex flex-col items-center justify-center gap-2 hover:border-[var(--accent)] transition-colors"
          >
            <div className="absolute inset-y-0 right-1/3 w-2 bg-er-surface" aria-hidden="true" />
            <div className="absolute inset-x-0 top-1/2 h-2 bg-er-surface" aria-hidden="true" />
            <span className="relative z-10 w-4 h-4 rounded-full bg-er-navy border-2 border-er-green" />
            <span className="relative z-10 text-xs font-semibold px-2.5 py-1 rounded-full bg-er-surface/90 border border-er-border text-er-text">
              {dropoffCoords
                ? `Pinned (${dropoffCoords.lat.toFixed(4)}, ${dropoffCoords.lng.toFixed(4)}) · Tap to adjust`
                : 'Optional: pin dropoff for accurate distance fare'}
            </span>
          </button>
        </ErCard>
      )}

      {/* STEP 4: Preferences */}
      {step === 4 && (
        <ErCard padding="lg" className="space-y-5">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-er-divider">
            <div>
              <p className="text-[15px] font-bold text-er-text">Express Delivery</p>
              <p className="text-xs text-er-muted mt-0.5">Adds a ₦200 surge</p>
            </div>
            <ErButton
              variant="toggle"
              active={expressDelivery}
              aria-pressed={expressDelivery}
              onClick={() => setExpressDelivery((v) => !v)}
            >
              {expressDelivery ? 'On' : 'Off'}
            </ErButton>
          </div>

          <div className="flex items-center justify-between gap-4 pb-4 border-b border-er-divider">
            <div>
              <p className="text-[15px] font-bold text-er-text">Heavy / Bulky Item</p>
              <p className="text-xs text-er-muted mt-0.5">May add a surcharge</p>
            </div>
            <ErButton
              variant="toggle"
              active={heavyBulky}
              aria-pressed={heavyBulky}
              onClick={() => setHeavyBulky((v) => !v)}
            >
              {heavyBulky ? 'On' : 'Off'}
            </ErButton>
          </div>

          <ErFormField id="item-purchase-budget" label="Item Purchase Budget (₦)">
            <ErInput
              id="item-purchase-budget"
              type="number"
              min={0}
              max={100000}
              step={100}
              mono
              value={itemBudgetInput}
              onChange={(e) => setItemBudgetInput(e.target.value)}
              placeholder="3000"
            />
          </ErFormField>

          <ErBanner variant="info">
            Unspent item budget is refunded when your Runner logs the receipt.
          </ErBanner>

          <div className="flex items-center justify-between pt-2">
            <span className="text-[15px] font-bold text-er-text">Estimated escrow hold</span>
            <span className="font-mono text-2xl font-bold text-er-text">
              {formatCurrency(pricing.totalEscrow)}
            </span>
          </div>
        </ErCard>
      )}

      {/* STEP 5: Review & Pay */}
      {step === 5 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Left: Your errand */}
          <ErCard padding="lg" className="space-y-4">
            <h2 className="text-lg font-bold text-er-text">Your errand</h2>
            <dl className="space-y-3.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Category</dt>
                <dd className="font-bold text-er-text text-right">{selectedCategoryLabel}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Title</dt>
                <dd className="font-bold text-er-text text-right">{title}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Pickup</dt>
                <dd className="font-bold text-er-text text-right">{pickupLocation}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Dropoff</dt>
                <dd className="font-bold text-er-text text-right">{dropoffLocation}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Express Delivery</dt>
                <dd className="font-bold text-er-text">{expressDelivery ? 'On' : 'Off'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Heavy / Bulky Item</dt>
                <dd className="font-bold text-er-text">{heavyBulky ? 'On' : 'Off'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Item Purchase Budget</dt>
                <dd className="font-mono font-bold text-er-text">{formatCurrency(itemBudget)}</dd>
              </div>
            </dl>
          </ErCard>

          {/* Right: Total Escrow Hold */}
          <ErCard padding="lg" className="space-y-4">
            <h2 className="text-lg font-bold text-er-text">Total Escrow Hold</h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Distance fare</dt>
                <dd className="font-mono font-bold text-er-text">{formatCurrency(pricing.distanceFare)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Bulky surcharge</dt>
                <dd className="font-mono font-bold text-er-text">{formatCurrency(pricing.bulkySurcharge)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Express surge</dt>
                <dd className="font-mono font-bold text-er-text">{formatCurrency(pricing.expressSurge)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-er-muted">Item Purchase Budget</dt>
                <dd className="font-mono font-bold text-er-text">{formatCurrency(itemBudget)}</dd>
              </div>
            </dl>

            <ErBanner variant="info">
              {hasCampusPass
                ? 'CampusPass active. 0% surge and a 10% platform fee applied.'
                : 'CampusPass inactive. Subscribe for 0% surge and a 10% fee.'}
            </ErBanner>

            <div className="pt-3 border-t border-er-divider space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[15px] font-bold text-er-text">Total held in escrow</span>
                <span className="font-mono text-2xl font-bold text-er-text">
                  {formatCurrency(pricing.totalEscrow)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-er-muted">Runner Delivery Payout ({pricing.runnerPayoutPercent}%)</span>
                <span className="font-mono font-bold text-er-text">
                  {formatCurrency(pricing.runnerAmount)}
                </span>
              </div>
              <p className="text-xs text-er-muted pt-1">
                Unspent item budget is refunded when your Runner logs the receipt.
              </p>
            </div>
          </ErCard>
        </div>
      )}

      {/* Footer Navigation Buttons */}
      <div className="flex items-center justify-between gap-4 pt-2">
        {step === 1 ? (
          <ErButton variant="secondary" onClick={() => router.push('/dashboard/errands')}>
            Cancel
          </ErButton>
        ) : (
          <ErButton variant="secondary" onClick={() => setStep((s) => Math.max(1, s - 1))}>
            Back
          </ErButton>
        )}

        {step < 5 ? (
          <ErButton variant="primary" onClick={handleContinue}>
            Continue
          </ErButton>
        ) : (
          <ErButton
            variant="primary"
            pulseOnce
            isLoading={submitting}
            loadingLabel="Requesting…"
            isSuccess={createdSuccess}
            onClick={handleSubmit}
          >
            Confirm &amp; Request
          </ErButton>
        )}
      </div>

      {/* Map Picker Modal */}
      {mapPickerOpen && (
        <MapPicker
          title="Pin Pickup Location"
          initialLat={pickupCoords?.lat ?? null}
          initialLng={pickupCoords?.lng ?? null}
          onCancel={() => setMapPickerOpen(false)}
          onConfirm={(lat: number, lng: number, address: string) => {
            setPickupCoords({ lat, lng });
            if (address && !pickupLocation) setPickupLocation(address);
            setMapPickerOpen(false);
          }}
        />
      )}

      {dropoffMapPickerOpen && (
        <MapPicker
          title="Pin Dropoff Location"
          initialLat={dropoffCoords?.lat ?? null}
          initialLng={dropoffCoords?.lng ?? null}
          onCancel={() => setDropoffMapPickerOpen(false)}
          onConfirm={(lat: number, lng: number, address: string) => {
            setDropoffCoords({ lat, lng });
            if (address && !dropoffLocation) setDropoffLocation(address);
            setDropoffMapPickerOpen(false);
          }}
        />
      )}

      {/* Student Verification Required Modal */}
      <ErModal
        open={verifyRequiredModal}
        title="Verify your student ID first"
        subtitle="Complete quick Matric & Student ID verification before placing an escrow errand request."
        onClose={() => setVerifyRequiredModal(false)}
      >
        <div className="flex flex-col gap-3">
          <ErButton variant="primary" fullWidth onClick={() => router.push('/dashboard/verify')}>
            Go to Verification
          </ErButton>
          <ErButton variant="secondary" fullWidth onClick={() => setVerifyRequiredModal(false)}>
            Back to Review
          </ErButton>
        </div>
      </ErModal>

      {/* Insufficient Balance Recovery Modal (Step 4 #1 state) */}
      <ErModal
        open={insufficientModal.open}
        title="Insufficient wallet balance"
        subtitle={insufficientModal.message}
        onClose={() => setInsufficientModal({ open: false, message: '' })}
      >
        <div className="flex flex-col gap-3">
          <ErButton variant="primary" fullWidth onClick={() => router.push('/dashboard/wallet')}>
            Top up
          </ErButton>
          <ErButton variant="secondary" fullWidth onClick={() => setInsufficientModal({ open: false, message: '' })}>
            Back to Review
          </ErButton>
        </div>
      </ErModal>
    </div>
  );
}

export default function NewErrandPage() {
  return (
    <Suspense fallback={<ErSkeletonFormCard fields={4} />}>
      <NewErrandContent />
    </Suspense>
  );
}
