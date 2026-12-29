import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Copy, KeyRound, MapPin, Save, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge } from '@/components/ui/primitives';
import { useContactInfo, useOperatingHours } from '@/lib/queries';
import { useSystemConfigs } from '@/lib/manageQueries';
import { DAY_ORDER, DEFAULT_CONTACT, DEFAULT_HOURS, type ContactInfo, type OperatingHours } from '@/config/brand';
import { DAY_LABEL } from '@/lib/hours';
import { deleteData, errorMessage, postData } from '@/lib/api';
import { cn } from '@/lib/utils';

type Tab = 'contact' | 'hours' | 'keys';

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { data: liveContact = DEFAULT_CONTACT } = useContactInfo();
  const { data: liveHours = DEFAULT_HOURS } = useOperatingHours();
  const { data: configs = [] } = useSystemConfigs();

  const [tab, setTab] = useState<Tab>('contact');
  const [contact, setContact] = useState<ContactInfo>(DEFAULT_CONTACT);
  const [hours, setHours] = useState<OperatingHours>(DEFAULT_HOURS);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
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

  const handleCopyTuesdayToWeekdays = () => {
    const template = hours.tuesday;
    setHours((h) => ({
      ...h,
      wednesday: { ...template },
      thursday: { ...template },
      friday: { ...template },
      saturday: { ...template },
      sunday: { ...template },
    }));
  };

  const handleDeleteKey = async (key: string) => {
    setConfirmDeleteKey(null);
    try {
      await deleteData(`/admin/system/config/${key}`);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'configs'] });
      setMsg(`Deleted config key "${key}".`);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <Seo title="System Settings" path="/manage/admin/settings" />

      {/* Tab Bar */}
      <div className="rounded-2xl border border-ink-100 bg-white p-1.5 shadow-soft sm:rounded-3xl sm:p-2">
        <ScrollStrip fadeFrom="white" contentClassName="gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setTab('contact')}
            className={cn(
              'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm',
              tab === 'contact' ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
            )}
          >
            <MapPin className="size-3.5 sm:size-4" aria-hidden /> Contact &amp; Socials
          </button>
          <button
            type="button"
            onClick={() => setTab('hours')}
            className={cn(
              'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm',
              tab === 'hours' ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
            )}
          >
            <Clock className="size-3.5 sm:size-4" aria-hidden /> Operating Hours
          </button>
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={cn(
              'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm',
              tab === 'keys' ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
            )}
          >
            <KeyRound className="size-3.5 sm:size-4" aria-hidden /> Config Keys
            {configs.length > 0 && (
              <span className="rounded-full bg-ink-200 px-1.5 py-0.5 text-[10px] font-bold text-ink-800 tabular-nums">
                {configs.length}
              </span>
            )}
          </button>
        </ScrollStrip>
      </div>

      {msg && (
        <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-4 shrink-0" /> {msg}
        </div>
      )}
      {err && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

      {/* Contact & Location */}
      {tab === 'contact' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfig('contact_info', contact, 'Public contact, address, map coordinates, and social links');
          }}
          className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-6"
        >
          <div>
            <h2 className="font-display text-lg font-bold sm:text-2xl">Contact, Address &amp; Socials</h2>
            <p className="text-xs text-ink-500">Updates feed the public Header, Footer, and Visit Us page immediately.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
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

          <div className="grid gap-4 border-t border-ink-100 pt-4 sm:grid-cols-3">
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

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Contact Info
            </Button>
          </div>
        </form>
      )}

      {/* Operating Hours */}
      {tab === 'hours' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfig('operating_hours', hours, 'Weekly cafe operating hours');
          }}
          className="space-y-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-4 sm:rounded-3xl sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold sm:text-2xl">Operating Hours</h2>
              <p className="text-xs text-ink-500">Asia/Manila timezone · Controls live Open/Closed status badge.</p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={handleCopyTuesdayToWeekdays}>
              <Copy className="size-3.5" aria-hidden /> Copy Tue → Sun
            </Button>
          </div>

          <div className="space-y-2 sm:space-y-2.5">
            {DAY_ORDER.map((day) => {
              const slot = hours[day];
              return (
                <div
                  key={day}
                  className={cn(
                    'flex flex-col gap-2 rounded-2xl border p-2.5 transition-colors sm:grid sm:grid-cols-[140px_110px_1fr_1fr] sm:items-center sm:gap-3 sm:p-3.5',
                    slot.is_open ? 'border-ink-100 bg-ink-50/60' : 'border-dashed border-ink-200 bg-white opacity-75',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-brand-black sm:text-base">{DAY_LABEL[day]}</span>
                      <Badge tone={slot.is_open ? 'green' : 'muted'} className="px-2 py-0.5 text-[10px] sm:hidden">
                        {slot.is_open ? 'Open' : 'Closed'}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={slot.is_open}
                      aria-label={`Toggle ${DAY_LABEL[day]} open`}
                      onClick={() =>
                        setHours((h) => ({ ...h, [day]: { ...h[day], is_open: !h[day].is_open } }))
                      }
                      className={cn(
                        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors sm:hidden',
                        slot.is_open ? 'bg-brand-green-dark' : 'bg-ink-300',
                      )}
                    >
                      <span
                        className={cn(
                          'inline-block size-4.5 transform rounded-full bg-white shadow transition',
                          slot.is_open ? 'translate-x-5.5' : 'translate-x-1',
                        )}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={slot.is_open}
                    aria-label={`Toggle ${DAY_LABEL[day]} open`}
                    onClick={() =>
                      setHours((h) => ({ ...h, [day]: { ...h[day], is_open: !h[day].is_open } }))
                    }
                    className={cn(
                      'relative hidden h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors sm:inline-flex',
                      slot.is_open ? 'bg-brand-green-dark' : 'bg-ink-300',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block size-5 transform rounded-full bg-white shadow transition',
                        slot.is_open ? 'translate-x-6' : 'translate-x-1',
                      )}
                    />
                  </button>

                  <div className={cn('grid-cols-2 gap-2 sm:contents', slot.is_open ? 'grid' : 'hidden')}>
                    <Input
                      type="time"
                      disabled={!slot.is_open}
                      aria-label={`${DAY_LABEL[day]} opening time`}
                      value={slot.open}
                      onChange={(e) => setHours((h) => ({ ...h, [day]: { ...h[day], open: e.target.value } }))}
                      className="h-9 sm:h-10"
                    />
                    <Input
                      type="time"
                      disabled={!slot.is_open}
                      aria-label={`${DAY_LABEL[day]} closing time`}
                      value={slot.close}
                      onChange={(e) => setHours((h) => ({ ...h, [day]: { ...h[day], close: e.target.value } }))}
                      className="h-9 sm:h-10"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Operating Hours
            </Button>
          </div>
        </form>
      )}

      {/* Stored Config Keys */}
      {tab === 'keys' && (
        <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
          <h2 className="font-display text-lg font-bold sm:text-xl">Stored Configuration Keys</h2>
          <p className="mt-0.5 text-xs text-ink-500">Raw JSON records managed in the `system_configs` table.</p>

          {configs.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-ink-50 p-5 text-center text-sm text-ink-500 sm:mt-4 sm:p-6">No configuration keys stored yet.</p>
          ) : (
            <div className="mt-3 space-y-1.5 sm:mt-4 sm:space-y-2">
              {configs.map((c) => (
                <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-50 px-3 py-2 text-xs sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm">
                  <div className="min-w-0">
                    <span className="break-all font-mono font-semibold text-brand-black">{c.key}</span>
                    {c.description && <p className="text-xs text-ink-500">{c.description}</p>}
                  </div>
                  {confirmDeleteKey === c.key ? (
                    <div className="flex gap-1.5">
                      <Button size="sm" className="h-8 bg-red-600 px-3 text-xs text-white hover:bg-red-700" onClick={() => void handleDeleteKey(c.key)}>
                        Confirm
                      </Button>
                      <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={() => setConfirmDeleteKey(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(c.key)}
                      className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${c.key}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
