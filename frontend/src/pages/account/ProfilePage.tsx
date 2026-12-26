import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, KeyRound, Save } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useCustomerProfile } from '@/lib/customerQueries';
import { api, assetUrl, errorMessage, putData, validationErrors } from '@/lib/api';
import { PASSWORD_REGEX } from '@/lib/auth';

export default function ProfilePage() {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useCustomerProfile();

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
      await putData('/customer/change-password', {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Password changed successfully.');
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

  return (
    <div className="space-y-6">
      <Seo title="Profile & Security" path="/account/profile" />

      <form onSubmit={handleSaveProfile} className="space-y-5 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center gap-5 border-b border-ink-100 pb-6">
          <div className="relative flex size-20 items-center justify-center overflow-hidden rounded-full bg-leaf-50 font-display text-2xl font-bold text-brand-green-dark">
            {avatar ? (
              <img src={avatar} alt={profile?.name ?? 'Profile'} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            ) : (
              (profile?.name?.[0] ?? 'A').toUpperCase()
            )}
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold">Profile Details</h2>
            <label className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-ink-200 px-4 text-xs font-semibold text-ink-700 hover:border-brand-green-dark hover:text-brand-green-dark">
              <Camera className="size-3.5" aria-hidden />
              {uploadingPhoto ? 'Uploading...' : 'Change Photo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarChange} className="sr-only" disabled={uploadingPhoto} />
            </label>
          </div>
        </div>

        {profileMsg && (
          <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
            <CheckCircle2 className="size-4" /> {profileMsg}
          </div>
        )}
        {profileErr && (
          <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{profileErr}</div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full Name" required>
            {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Phone Number">
            {(p) => <Input {...p} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0977 278 8903" />}
          </Field>
          <Field label="Birthday">
            {(p) => <Input {...p} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />}
          </Field>
          <Field label="Address">
            {(p) => <Input {...p} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Bongabong, Oriental Mindoro" />}
          </Field>
        </div>

        <Button type="submit" loading={savingProfile}>
          <Save className="size-4" aria-hidden /> Save Changes
        </Button>
      </form>

      <form onSubmit={handlePasswordChange} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <h2 className="font-display text-2xl font-bold">Change Password</h2>
        <p className="text-sm text-ink-500">Must be 8+ characters with uppercase, lowercase, digit, and symbol.</p>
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
          <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
            <CheckCircle2 className="size-4" /> {pwMsg}
          </div>
        )}
        {pwErr && (
          <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{pwErr}</div>
        )}

        <Field label="Current Password" required>
          {(p) => <Input {...p} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New Password" required>
            {(p) => <Input {...p} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />}
          </Field>
          <Field label="Confirm New Password" required>
            {(p) => <Input {...p} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />}
          </Field>
        </div>

        <Button type="submit" variant="secondary" loading={savingPw}>
          <KeyRound className="size-4" aria-hidden /> Update Password
        </Button>
      </form>
    </div>
  );
}
