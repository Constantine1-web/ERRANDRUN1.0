'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import toast from 'react-hot-toast';
import { GraduationCap, LogOut, Mail, Phone, Star, Edit3 } from 'lucide-react';
import {
  ErBadge,
  ErButton,
  ErCard,
  ErFormField,
  ErInput,
  ErModal,
  ErSkeletonFormCard,
  ErTextarea,
} from '@/components/er';

export default function ProfilePage() {
  const router = useRouter();
  const { user, updateUserProfile, logout } = useAppStore();
  const [profile, setProfile] = useState<any>(null);
  const [avatarSignedUrl, setAvatarSignedUrl] = useState<string | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState<any>({});

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await authFetch('/api/profile/me');
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          if (json.profile) {
            setProfile(json.profile);
            setFormData(json.profile);
          }
          if (json.avatarSignedUrl) setAvatarSignedUrl(json.avatarSignedUrl);
          if (json.email) setAccountEmail(json.email);
          return;
        }

        let uid = user?.id;
        if (!uid) {
          const { data: { user: authUser } } = await supabase.auth.getUser();
          uid = authUser?.id;
          if (authUser?.email) setAccountEmail(authUser.email);
        }
        if (!uid) return;

        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', uid)
          .maybeSingle();

        if (error) throw error;
        if (data) {
          setProfile(data);
          setFormData(data);
        }
      } catch (error: any) {
        console.warn('Failed to fetch profile:', error?.message || error);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [user?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: formData.full_name,
          phone_number: formData.phone_number,
          bio: formData.bio,
        })
        .eq('id', user?.id);

      if (error) throw error;

      setProfile(formData);
      updateUserProfile(formData);
      setEditing(false);
      toast.success('Profile updated');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      logout();
      router.push('/');
      toast.success('Signed out');
    } catch {
      toast.error('Failed to sign out');
    }
  };

  const isVerified = profile?.verification_status === 'verified';
  const initials = (profile?.full_name || user?.fullName || 'ER')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
            Student Passport
          </h1>
          <p className="text-sm text-er-muted">
            Your UniUyo identity, matric credentials, and campus trust rating.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <ErButton variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            Edit Profile
          </ErButton>
          <ErButton variant="danger-outline" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </ErButton>
        </div>
      </div>

      {loading ? (
        <ErSkeletonFormCard fields={4} />
      ) : (
        <div className="space-y-5">
          {/* Digital Passport Card */}
          <ErCard variant="navy" padding="lg" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[var(--link)]">
                <GraduationCap className="w-5 h-5" aria-hidden="true" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider">
                  UniUyo Student Passport
                </span>
              </div>
              <ErBadge
                status={isVerified ? 'in_progress' : 'pending'}
                label={isVerified ? 'Verified Student' : 'Pending Verification'}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              {avatarSignedUrl && !avatarLoadError ? (
                <img
                  src={avatarSignedUrl}
                  alt={`${profile?.full_name || 'Verified student'} portrait`}
                  onError={() => setAvatarLoadError(true)}
                  className="w-16 h-16 rounded-er-card object-cover border border-[var(--featured-border)] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-er-card bg-[var(--avatar-bg)] border border-[var(--featured-border)] text-[var(--avatar-text)] font-bold text-xl flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="space-y-1 min-w-0">
                <h2 className="text-2xl font-bold text-[var(--featured-text)] truncate">
                  {profile?.full_name || user?.fullName || 'Student'}
                </h2>
                <p className="font-mono text-sm font-semibold text-[var(--link)]">
                  {profile?.student_id || 'Matric number not set'}
                </p>
                <p className="text-xs text-[var(--featured-muted)] capitalize">
                  Role: {profile?.role || 'student'}
                  {profile?.role === 'runner' && avatarSignedUrl
                    ? ' · Photo synced from approved Runner ID check'
                    : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-[var(--featured-border)]">
              <div>
                <p className="text-xs text-[var(--featured-muted)]">Trust Rating</p>
                <p className="font-mono text-lg font-bold text-[var(--featured-text)] mt-1 flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-[var(--link)] fill-current" aria-hidden="true" />
                  {Number(profile?.rating || 5).toFixed(1)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--featured-muted)]">Status</p>
                <p className="text-sm font-bold text-[var(--featured-text)] mt-1.5 capitalize">
                  {profile?.verification_status || 'pending'}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 flex sm:justify-end items-end">
                {!isVerified && (
                  <Link href="/dashboard/verify">
                    <ErButton variant="primary" size="sm">
                      Verify ID
                    </ErButton>
                  </Link>
                )}
              </div>
            </div>
          </ErCard>

          {/* Contact Details */}
          <ErCard padding="lg" className="space-y-4">
            <h2 className="text-lg font-bold text-er-text">Contact &amp; Bio</h2>
            <div className="divide-y divide-er-divider text-sm">
              <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                <span className="text-er-muted inline-flex items-center gap-2">
                  <Mail className="w-4 h-4" aria-hidden="true" /> Email
                </span>
                <span className="font-medium text-er-text">{accountEmail || user?.email || 'Not set'}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-er-muted inline-flex items-center gap-2">
                  <Phone className="w-4 h-4" aria-hidden="true" /> Phone
                </span>
                <span className="font-mono font-medium text-er-text">
                  {profile?.phone_number || 'Not set'}
                </span>
              </div>
              <div className="py-3 last:pb-0 space-y-1">
                <span className="text-er-muted block">Bio</span>
                <p className="text-er-text">
                  {profile?.bio || 'No campus bio added yet.'}
                </p>
              </div>
            </div>
          </ErCard>
        </div>
      )}

      {/* Edit Modal */}
      <ErModal
        open={editing}
        title="Edit Profile"
        subtitle="Update your name, phone number, or short campus bio."
        onClose={() => setEditing(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErFormField id="profile-name" label="Full Legal Name" required>
            <ErInput
              id="profile-name"
              value={formData.full_name || ''}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              required
            />
          </ErFormField>
          <ErFormField id="profile-phone" label="Phone Number">
            <ErInput
              id="profile-phone"
              type="tel"
              value={formData.phone_number || ''}
              onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })}
            />
          </ErFormField>
          <ErFormField id="profile-bio" label="Campus Bio">
            <ErTextarea
              id="profile-bio"
              rows={3}
              value={formData.bio || ''}
              onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              placeholder="e.g. Final year Engineering student, usually around Town Campus"
            />
          </ErFormField>
          <div className="flex items-center justify-end gap-3 pt-2">
            <ErButton variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </ErButton>
            <ErButton type="submit" variant="primary" isLoading={saving} loadingLabel="Saving…">
              Save changes
            </ErButton>
          </div>
        </form>
      </ErModal>
    </div>
  );
}
