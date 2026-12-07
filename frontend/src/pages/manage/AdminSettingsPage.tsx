import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Save, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useContactInfo, useOperatingHours } from '@/lib/queries';
import { useSystemConfigs } from '@/lib/manageQueries';
import { DAY_ORDER, DEFAULT_CONTACT, DEFAULT_HOURS, type ContactInfo, type OperatingHours } from '@/config/brand';
import { DAY_LABEL } from '@/lib/hours';
import { deleteData, errorMessage, postData } from '@/lib/api';

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { data: liveContact = DEFAULT_CONTACT } = useContactInfo();
  const { data: liveHours = DEFAULT_HOURS } = useOperatingHours();
  const { data: configs = [] } = useSystemConfigs();

  const [contact, setContact] = useState<ContactInfo>(DEFAULT_CONTACT);
  const [hours, setHours] = useState<OperatingHours>(DEFAULT_HOURS);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setContact(liveContact);
  }, [liveContact]);

  useEffect(() => {
    setHours(liveHours);
  }, [liveHours]);

  const saveConfig = async (key: string, value: unknown, description: string) => {
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      await postData('/admin/system/config', { key, value, type: 'json', description });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'configs'] });
      setMsg(`Saved "${key}" settings.`);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteKey = async (key: string) => {
    if (!window.confirm(`Delete config key "${key}"?`)) return;
    try {
      await deleteData(`/admin/system/config/${key}`);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'configs'] });
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <div className="space-y-6">
      <Seo title="System Settings" path="/manage/admin/settings" />

      <div>
        <p className="eyebrow">Admin Console</p>
        <h1 className="font-display text-3xl font-bold">Business Info & System Settings</h1>
        <p className="mt-1 text-sm text-ink-500">Updates here feed the public Visit Us, Header, and Footer immediately.</p>
      </div>

      {msg && (
        <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-4" /> {msg}
        </div>
      )}
      {err && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

      {/* Contact & Location */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveConfig('contact_info', contact, 'Public contact, address, map coordinates, and social links');
        }}
        className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft"
      >
        <h2 className="font-display text-2xl font-bold">Contact, Address & Socials</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone">
            {(p) => <Input {...p} value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} />}
          </Field>
          <Field label="Email">
            {(p) => <Input {...p} type="email" value={contact.email} onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))} />}
          </Field>
          <Field label="Street Address">
            {(p) => (
              <Input
                {...p}
                value={contact.address.street}
                onChange={(e) => setContact((c) => ({ ...c, address: { ...c.address, street: e.target.value } }))}
              />
            )}
          </Field>
          <Field label="Municipality / City">
            {(p) => (
              <Input
                {...p}
                value={contact.address.city}
                onChange={(e) => setContact((c) => ({ ...c, address: { ...c.address, city: e.target.value } }))}
              />
            )}
          </Field>
          <Field label="Latitude">
            {(p) => (
              <Input
                {...p}
                type="number"
                step="any"
                value={contact.map_coordinates.latitude}
                onChange={(e) =>
                  setContact((c) => ({ ...c, map_coordinates: { ...c.map_coordinates, latitude: Number(e.target.value) } }))
                }
              />
            )}
          </Field>
          <Field label="Longitude">
            {(p) => (
              <Input
                {...p}
                type="number"
                step="any"
                value={contact.map_coordinates.longitude}
                onChange={(e) =>
                  setContact((c) => ({ ...c, map_coordinates: { ...c.map_coordinates, longitude: Number(e.target.value) } }))
                }
              />
            )}
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Facebook URL">
            {(p) => (
              <Input
                {...p}
                value={contact.social_media.facebook ?? ''}
                onChange={(e) => setContact((c) => ({ ...c, social_media: { ...c.social_media, facebook: e.target.value } }))}
              />
            )}
          </Field>
          <Field label="Instagram URL">
            {(p) => (
              <Input
                {...p}
                value={contact.social_media.instagram ?? ''}
                onChange={(e) => setContact((c) => ({ ...c, social_media: { ...c.social_media, instagram: e.target.value } }))}
              />
            )}
          </Field>
          <Field label="TikTok URL">
            {(p) => (
              <Input
                {...p}
                value={contact.social_media.tiktok ?? ''}
                onChange={(e) => setContact((c) => ({ ...c, social_media: { ...c.social_media, tiktok: e.target.value } }))}
              />
            )}
          </Field>
        </div>

        <Button type="submit" loading={saving}>
          <Save className="size-4" aria-hidden /> Save Contact Info
        </Button>
      </form>

      {/* Operating Hours */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveConfig('operating_hours', hours, 'Weekly cafe operating hours');
        }}
        className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft"
      >
        <h2 className="font-display text-2xl font-bold">Operating Hours (Asia/Manila)</h2>
        <div className="space-y-2.5">
          {DAY_ORDER.map((day) => {
            const slot = hours[day];
            return (
              <div key={day} className="grid items-center gap-3 rounded-2xl bg-ink-50 p-3 sm:grid-cols-4">
                <span className="font-semibold">{DAY_LABEL[day]}</span>
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={slot.is_open}
                    onChange={(e) =>
                      setHours((h) => ({ ...h, [day]: { ...h[day], is_open: e.target.checked } }))
                    }
                    className="size-4 accent-brand-green-dark"
                  />
                  Open
                </label>
                <Input
                  type="time"
                  disabled={!slot.is_open}
                  value={slot.open}
                  onChange={(e) => setHours((h) => ({ ...h, [day]: { ...h[day], open: e.target.value } }))}
                  className="h-10"
                />
                <Input
                  type="time"
                  disabled={!slot.is_open}
                  value={slot.close}
                  onChange={(e) => setHours((h) => ({ ...h, [day]: { ...h[day], close: e.target.value } }))}
                  className="h-10"
                />
              </div>
            );
          })}
        </div>
        <Button type="submit" loading={saving}>
          <Save className="size-4" aria-hidden /> Save Operating Hours
        </Button>
      </form>

      {/* Stored System Config Keys */}
      {configs.length > 0 && (
        <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold">Stored Configuration Keys</h2>
          <div className="mt-4 space-y-2">
            {configs.map((c) => (
              <div key={c.key} className="flex items-center justify-between rounded-xl bg-ink-50 px-4 py-2.5 text-sm">
                <div>
                  <span className="font-mono font-semibold">{c.key}</span>
                  {c.description && <p className="text-xs text-ink-500">{c.description}</p>}
                </div>
                <button type="button" onClick={() => void handleDeleteKey(c.key)} className="rounded p-1 text-ink-400 hover:text-red-600" aria-label={`Delete ${c.key}`}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
