import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Check,
  CheckCircle2,
  KeyRound,
  Mail,
  Save,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { LinkedAccountsCard } from '@/components/account/LinkedAccountsCard';
import { TasteProfileSection } from '@/components/flavor-wheel/TasteProfileSection';
import { AppUpdatesCard } from '@/components/pwa/AppUpdatesCard';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useCustomerProfile } from '@/lib/customerQueries';
import { api, assetUrl, errorMessage, putData, validationErrors } from '@/lib/api';
import { PASSWORD_REGEX } from '@/lib/auth';
import { cn } from '@/lib/utils';

type TabId = 'details' | 'taste' | 'security';

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useCustomerProfile();
  const [linkedHasPassword, setLinkedHasPassword] = useState<boolean | null>(null);
  const hasPassword = linkedHasPassword ?? user?.has_password ?? true;

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const [tab, setTab] = useState<TabId>(
    initialTabParam === 'taste' || initialTabParam === 'security' ? initialTabParam : 'details',
  );

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'details' || param === 'taste' || param === 'security') {
      setTab(param);
    }
  }, [searchParams]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [address, setAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name ?? '');
    setPhone(profile.phone ?? '');
    setBirthday(profile.birthday ? profile.birthday.slice(0, 10) : '');
    setAddress(profile.address ?? '');
  }, [profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setSavingProfile(true);
    try {
      await putData('/customer/profile', {
        name: name.trim(),
        phone: phone.trim() || null,
        birthday: birthday || null,
        address: address.trim() || null,
      });
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['customer', 'profile'] });
      setProfileMsg('Profile updated successfully.');
    } catch (err) {
      const fields = validationErrors(err);
      setProfileErr(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileMsg(null);
    setProfileErr(null);
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('profile_picture', file);
      await api.post('/customer/profile/picture', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['customer', 'profile'] });
      setProfileMsg('Profile photo updated.');
    } catch (err) {
      const fields = validationErrors(err);
      setProfileErr(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);

    if (!PASSWORD_REGEX.test(newPassword)) {
      setPwErr('New password must be 8+ characters with uppercase, lowercase, number, and symbol.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('Password confirmation does not match.');
      return;
    }

    setSavingPw(true);
    try {
      await putData(
        '/customer/change-password',
        hasPassword
          ? {
              current_password: currentPassword,
              password: newPassword,
              password_confirmation: confirmPassword,
            }
          : {
              password: newPassword,
              password_confirmation: confirmPassword,
            },
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setLinkedHasPassword(true);
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['auth', 'linked-accounts'] });
      setPwMsg(hasPassword ? 'Password changed successfully.' : 'Password set! You can now sign in with email & password.');
    } catch (err) {
      const fields = validationErrors(err);
      setPwErr(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setSavingPw(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-96 rounded-3xl" />;
  }

  const avatar = assetUrl(profile?.profile_picture);
  const initials = (profile?.name ?? 'A')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const pwChecks = [
    { label: '8+ chars', ok: newPassword.length >= 8 },
    { label: 'Uppercase', ok: /[A-Z]/.test(newPassword) },
    { label: 'Lowercase', ok: /[a-z]/.test(newPassword) },
    { label: 'Number', ok: /\d/.test(newPassword) },
    { label: 'Symbol', ok: /[^A-Za-z0-9]/.test(newPassword) },
    { label: 'Matches', ok: Boolean(confirmPassword) && newPassword === confirmPassword },
  ];

  return (
    <div className="space-y-3.5 sm:space-y-6">
      <Seo title="Profile & Security" path="/account/profile" />

      {/* Profile Header Summary */}
      <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="relative shrink-0">
              <div className="flex size-14 items-center justify-center overflow-hidden rounded-full bg-linear-to-br from-brand-green-dark to-brand-green font-display text-xl font-bold text-white shadow-soft sm:size-20 sm:text-2xl">
                {avatar ? (
                  <img
                    src={avatar}
                    alt={profile?.name ?? 'Profile'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials || 'A'
                )}
              </div>
              <label
                className={cn(
                  'absolute -right-1 -bottom-1 flex size-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-brand-black text-white shadow-soft transition-colors hover:bg-brand-green-dark',
                  uploadingPhoto && 'pointer-events-none opacity-60',
                )}
                title="Change profile photo"
              >
                <Camera className="size-3.5" aria-hidden />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="sr-only"
                  disabled={uploadingPhoto}
                />
              </label>
            </div>

            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-brand-black sm:text-2xl">
                {profile?.name ?? 'Member'}
              </h2>
              {profile?.email && (
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-ink-500">
                  <Mail className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{profile.email}</span>
                </p>
              )}
              {uploadingPhoto && (
                <p className="mt-1 text-xs font-medium text-brand-green-dark">Uploading new photo...</p>
              )}
            </div>
          </div>

          <div className="inline-flex w-full rounded-full border border-ink-200 bg-ink-50 p-1 sm:w-auto">
            {(
              [
                { id: 'details', label: 'Details', Icon: UserIcon },
                { id: 'taste', label: 'Taste Profile', Icon: Sparkles },
                { id: 'security', label: 'Security', Icon: ShieldCheck },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  const next = new URLSearchParams(searchParams);
                  if (id === 'details') next.delete('tab');
                  else next.set('tab', id);
                  setSearchParams(next, { replace: true });
                }}
                className={cn(
                  'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors sm:flex-none sm:px-4 sm:text-sm',
                  tab === id ? 'bg-brand-green-dark text-white shadow-xs' : 'text-ink-600 hover:text-brand-black',
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'taste' ? (
        <TasteProfileSection initialPrefs={profile?.taste_preferences} />
      ) : tab === 'details' ? (
        <form onSubmit={handleSaveProfile} className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-6">
          <div>
            <h3 className="font-display text-lg font-bold sm:text-xl">Personal Information</h3>
            <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">Keep your contact details updated for order pickup and delivery.</p>
          </div>

          {profileMsg && (
            <div role="status" className="flex items-center gap-2 rounded-2xl border border-brand-green/25 bg-leaf-50 px-3.5 py-2.5 text-xs font-medium text-brand-green-dark sm:px-4 sm:py-3 sm:text-sm">
              <CheckCircle2 className="size-4 shrink-0" /> {profileMsg}
            </div>
          )}
          {profileErr && (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 sm:px-4 sm:py-3 sm:text-sm">
              {profileErr}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <Field label="Full Name" required>
              {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <Field label="Phone Number">
              {(p) => (
                <Input
                  {...p}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0977 278 8903"
                />
              )}
            </Field>
            <Field label="Birthday">
              {(p) => <Input {...p} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />}
            </Field>
            <Field label="Address">
              {(p) => (
                <Input
                  {...p}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Bongabong, Oriental Mindoro"
                />
              )}
            </Field>
          </div>

          <Button type="submit" loading={savingProfile} className="w-full sm:w-auto">
            <Save className="size-4" aria-hidden /> Save Changes
          </Button>
        </form>
      ) : (
        <div className="space-y-3.5 sm:space-y-5">
          <LinkedAccountsCard onStatusChange={(s) => setLinkedHasPassword(s.has_password)} />

          <form onSubmit={handlePasswordChange} className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-6">
            <div>
              <h3 className="font-display text-lg font-bold sm:text-xl">
                {hasPassword ? 'Change Password' : 'Set an Arbiter Password'}
              </h3>
              <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">
                {hasPassword
                  ? "Use a strong password you don't use anywhere else."
                  : 'Create a password so you can also sign in with your email address or unlink a social account.'}
              </p>
            </div>

            <input
              type="text"
              name="username"
              autoComplete="username"
              value={profile?.email ?? ''}
              readOnly
              hidden
              aria-hidden="true"
              tabIndex={-1}
            />

            {pwMsg && (
              <div role="status" className="flex items-center gap-2 rounded-2xl border border-brand-green/25 bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
                <CheckCircle2 className="size-4 shrink-0" /> {pwMsg}
              </div>
            )}
            {pwErr && (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {pwErr}
              </div>
            )}

            {hasPassword && (
              <Field label="Current Password" required>
                {(p) => (
                  <Input
                    {...p}
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                )}
              </Field>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New Password" required>
                {(p) => (
                  <Input
                    {...p}
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                )}
              </Field>
              <Field label="Confirm New Password" required>
                {(p) => (
                  <Input
                    {...p}
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                )}
              </Field>
            </div>

            {(newPassword || confirmPassword) && (
              <div className="flex flex-wrap gap-1.5">
                {pwChecks.map((check) => (
                  <span
                    key={check.label}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
                      check.ok
                        ? 'bg-leaf-50 text-brand-green-dark ring-brand-green/25'
                        : 'bg-ink-50 text-ink-500 ring-ink-200',
                    )}
                  >
                    <Check className={cn('size-3', !check.ok && 'opacity-30')} aria-hidden />
                    {check.label}
                  </span>
                ))}
              </div>
            )}

            <Button type="submit" variant="secondary" loading={savingPw} className="w-full sm:w-auto">
              <KeyRound className="size-4" aria-hidden /> {hasPassword ? 'Update Password' : 'Set Password'}
            </Button>
          </form>
        </div>
      )}

      <AppUpdatesCard variant="light" />
    </div>
  );
}
