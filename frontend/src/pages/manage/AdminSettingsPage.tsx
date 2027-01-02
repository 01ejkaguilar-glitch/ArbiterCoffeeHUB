import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Flag,
  KeyRound,
  Lock,
  MapPin,
  Navigation,
  Play,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { AdminCompanyGuidePanel } from '@/components/manage/AdminCompanyGuidePanel';
import { AdminMilestonesPanel } from '@/components/manage/AdminMilestonesPanel';
import { AdminTemporaryHoursPanel } from '@/components/manage/AdminTemporaryHoursPanel';
import { AppUpdatesCard } from '@/components/pwa/AppUpdatesCard';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge } from '@/components/ui/primitives';
import { useCategories, useContactInfo, useOperatingHours, useProducts } from '@/lib/queries';
import { useSystemConfigs } from '@/lib/manageQueries';
import {
  DAY_ORDER,
  DEFAULT_CONTACT,
  DEFAULT_HOURS,
  GCASH_ACCOUNT_NAME,
  type ContactInfo,
  type OperatingHours,
} from '@/config/brand';
import { DAY_LABEL } from '@/lib/hours';
import { parseGoogleMapsCoords } from '@/lib/googleMaps';
import { deleteData, errorMessage, getData, postData } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { ReminderAutomationConfig, ReminderSummaryData, StationDutyMode } from '@/types/api';

type Tab = 'contact' | 'hours' | 'commerce' | 'vip' | 'geofence' | 'combo' | 'reminders' | 'milestones' | 'guide' | 'keys';

const VALID_TABS = new Set<Tab>([
  'contact',
  'hours',
  'commerce',
  'vip',
  'geofence',
  'combo',
  'reminders',
  'milestones',
  'guide',
  'keys',
]);

const PROTECTED_KEYS = new Set([
  'operating_hours',
  'operating_hours_overrides',
  'contact_info',
  'delivery_fee',
  'gcash_payment',
  'arbiter_pass_config',
  'attendance_geofence',
  'station_duty_gate',
  'reminder_automation',
  'combo_set_config',
  'company_timeline',
  'company_guide',
]);

interface ComboSetAdminConfig {
  enabled: boolean;
  addon_price: number;
  included_soup: string;
  drink_size_label: string;
  eligible_category_names: string[];
  drink_category_names: string[];
}

const DEFAULT_COMBO_ADMIN_CONFIG: ComboSetAdminConfig = {
  enabled: true,
  addon_price: 145,
  included_soup: 'Miso Soup',
  drink_size_label: '12oz',
  eligible_category_names: ['Japanese Rice Bowls', 'Japanese Noodles'],
  drink_category_names: ['Global Signature Beverages', 'Signature Beverages'],
};

const DEFAULT_REMINDER_CONFIG: ReminderAutomationConfig = {
  enabled: true,
  loyalty_stamp_alerts: true,
  loyalty_expiry_reminders: true,
  vip_qualification_alerts: true,
  vip_birth_month_reminders: true,
  vip_expiry_reminders: true,
  featured_origin_alerts: true,
  profile_birthday_nudges: true,
  low_stock_alerts: true,
  shift_reminders: true,
  task_reminders: true,
  unattended_order_escalations: true,
  unattended_order_minutes: 10,
  quiet_hours_default_start: '21:00',
  quiet_hours_default_end: '08:00',
};

const RADIUS_PRESETS = [
  { label: '250 m', value: 250 },
  { label: '500 m', value: 500 },
  { label: '1 km', value: 1000 },
  { label: '2 km', value: 2000 },
] as const;

function parseConfigJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      const decoded = JSON.parse(raw);
      return (decoded && typeof decoded === 'object' ? { ...fallback, ...decoded } : fallback) as T;
    } catch {
      return fallback;
    }
  }
  if (typeof raw === 'object') {
    return { ...fallback, ...(raw as Record<string, unknown>) } as T;
  }
  return fallback;
}

function summarizeConfigValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return value.length > 80 ? `${value.slice(0, 77)}...` : value;
  try {
    const json = JSON.stringify(value);
    return json.length > 90 ? `${json.slice(0, 87)}...` : json;
  } catch {
    return '[object]';
  }
}

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { data: liveContact = DEFAULT_CONTACT } = useContactInfo();
  const { data: liveHours = DEFAULT_HOURS } = useOperatingHours();
  const { data: configs = [] } = useSystemConfigs();
  const { data: liveCategories = [] } = useCategories();
  const { data: liveProducts = [] } = useProducts();

  const configMap = useMemo(() => {
    const map = new Map<string, unknown>();
    for (const c of configs) {
      map.set(c.key, c.value);
    }
    return map;
  }, [configs]);

  const [searchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(
    initialTabParam && VALID_TABS.has(initialTabParam) ? initialTabParam : 'contact',
  );

  useEffect(() => {
    const param = searchParams.get('tab') as Tab | null;
    if (param && VALID_TABS.has(param)) {
      setTab(param);
    }
  }, [searchParams]);
  const [contact, setContact] = useState<ContactInfo>(DEFAULT_CONTACT);
  const [hours, setHours] = useState<OperatingHours>(DEFAULT_HOURS);
  const [deliveryFee, setDeliveryFee] = useState<number>(50);
  const [gcash, setGcash] = useState({ number: DEFAULT_CONTACT.phone, account_name: GCASH_ACCOUNT_NAME });
  const [vipCfg, setVipCfg] = useState({
    spend_threshold: 5000,
    membership_fee: 300,
    renewal_fee: 300,
    reissue_fee: 0,
    discount_percent: 5,
    validity_months: 12,
    birthday_window: 'birth_month',
    apply_discount_on_delivery: true,
  });
  const [geofence, setGeofence] = useState({
    enabled: true,
    shop_name: 'Arbiter Coffee Shop',
    shop_latitude: 12.7515873,
    shop_longitude: 121.4825682,
    radius_meters: 1000,
  });
  const [dutyGate, setDutyGate] = useState<{
    mode: StationDutyMode;
    early_grace_minutes: number;
    late_grace_minutes: number;
    exempt_admins: boolean;
    require_shift_when_unscheduled: boolean;
  }>({
    mode: 'clock_in_only',
    early_grace_minutes: 15,
    late_grace_minutes: 30,
    exempt_admins: true,
    require_shift_when_unscheduled: true,
  });
  const [mapsLinkInput, setMapsLinkInput] = useState('');
  const [reminderCfg, setReminderCfg] = useState<ReminderAutomationConfig>(DEFAULT_REMINDER_CONFIG);
  const [comboCfg, setComboCfg] = useState<ComboSetAdminConfig>(DEFAULT_COMBO_ADMIN_CONFIG);
  const [reminderSummary, setReminderSummary] = useState<ReminderSummaryData | null>(null);
  const [loadingReminders, setLoadingReminders] = useState(false);
  const [runningReminders, setRunningReminders] = useState(false);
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

  useEffect(() => {
    const feeRaw = configMap.get('delivery_fee') ?? liveContact.delivery_fee;
    const feeNum = Number(feeRaw);
    if (Number.isFinite(feeNum) && feeNum >= 0) {
      setDeliveryFee(feeNum);
    }

    setGcash(
      parseConfigJson(configMap.get('gcash_payment'), {
        number: liveContact.gcash_number || liveContact.phone || DEFAULT_CONTACT.phone,
        account_name: liveContact.gcash_account_name || GCASH_ACCOUNT_NAME,
      }),
    );

    const parsedVip = parseConfigJson(configMap.get('arbiter_pass_config'), {
      spend_threshold: 5000,
      membership_fee: 300,
      renewal_fee: 300,
      reissue_fee: 0,
      discount_percent: 5,
      validity_months: 12,
      birthday_window: 'birth_month',
      apply_discount_on_delivery: true,
    });
    setVipCfg({
      spend_threshold: Number(parsedVip.spend_threshold ?? 5000),
      membership_fee: Number(parsedVip.membership_fee ?? 300),
      renewal_fee: Number(parsedVip.renewal_fee ?? 300),
      reissue_fee: Number(parsedVip.reissue_fee ?? 0),
      discount_percent: Number(parsedVip.discount_percent ?? 5),
      validity_months: Number(parsedVip.validity_months ?? 12),
      birthday_window: 'birth_month',
      apply_discount_on_delivery:
        parsedVip.apply_discount_on_delivery === undefined
          ? true
          : Boolean(parsedVip.apply_discount_on_delivery),
    });

    const parsedGeo = parseConfigJson(configMap.get('attendance_geofence'), {
      enabled: true,
      shop_name: 'Arbiter Coffee Shop',
      shop_latitude: 12.7515873,
      shop_longitude: 121.4825682,
      radius_meters: 1000,
    });
    setGeofence({
      enabled: Boolean(parsedGeo.enabled),
      shop_name: String(parsedGeo.shop_name || 'Arbiter Coffee Shop'),
      shop_latitude: Number(parsedGeo.shop_latitude ?? 12.7515873),
      shop_longitude: Number(parsedGeo.shop_longitude ?? 121.4825682),
      radius_meters: Math.max(50, Number(parsedGeo.radius_meters ?? 1000)),
    });

    const parsedDuty = parseConfigJson(configMap.get('station_duty_gate'), {
      mode: 'clock_in_only' as StationDutyMode,
      early_grace_minutes: 15,
      late_grace_minutes: 30,
      exempt_admins: true,
      require_shift_when_unscheduled: true,
    });
    const modeVal: StationDutyMode =
      parsedDuty.mode === 'off' || parsedDuty.mode === 'clock_in_and_shift'
        ? parsedDuty.mode
        : 'clock_in_only';
    setDutyGate({
      mode: modeVal,
      early_grace_minutes: Math.max(0, Math.min(120, Number(parsedDuty.early_grace_minutes ?? 15))),
      late_grace_minutes: Math.max(0, Math.min(180, Number(parsedDuty.late_grace_minutes ?? 30))),
      exempt_admins: parsedDuty.exempt_admins !== false,
      require_shift_when_unscheduled: parsedDuty.require_shift_when_unscheduled !== false,
    });

    const parsedReminders = parseConfigJson<ReminderAutomationConfig>(
      configMap.get('reminder_automation'),
      DEFAULT_REMINDER_CONFIG,
    );
    setReminderCfg({
      ...DEFAULT_REMINDER_CONFIG,
      ...parsedReminders,
      unattended_order_minutes: Math.max(5, Math.min(60, Number(parsedReminders.unattended_order_minutes ?? 10))),
    });

    const parsedCombo = parseConfigJson<ComboSetAdminConfig>(
      configMap.get('combo_set_config'),
      DEFAULT_COMBO_ADMIN_CONFIG,
    );
    setComboCfg({
      enabled: Boolean(parsedCombo.enabled ?? true),
      addon_price: Math.max(0, Number(parsedCombo.addon_price ?? 145)),
      included_soup: String(parsedCombo.included_soup || 'Miso Soup'),
      drink_size_label: String(parsedCombo.drink_size_label || '12oz'),
      eligible_category_names: Array.isArray(parsedCombo.eligible_category_names)
        ? parsedCombo.eligible_category_names.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
        : DEFAULT_COMBO_ADMIN_CONFIG.eligible_category_names,
      drink_category_names: Array.isArray(parsedCombo.drink_category_names)
        ? parsedCombo.drink_category_names.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
        : DEFAULT_COMBO_ADMIN_CONFIG.drink_category_names,
    });
  }, [configMap, liveContact]);

  const loadReminderSummary = async () => {
    setLoadingReminders(true);
    try {
      const data = await getData<ReminderSummaryData>('/admin/reminders/summary');
      setReminderSummary(data);
    } catch {
      // Ignore summary load failure when offline
    } finally {
      setLoadingReminders(false);
    }
  };

  useEffect(() => {
    if (tab === 'reminders') {
      void loadReminderSummary();
    }
  }, [tab]);

  const handleRunRemindersNow = async () => {
    setMsg(null);
    setErr(null);
    setRunningReminders(true);
    try {
      const res = await postData<{
        dispatch: { total_sent: number };
        summary: ReminderSummaryData;
      }>('/admin/reminders/run', { scope: 'all' });
      setReminderSummary(res.data.summary);
      setMsg(`Reminders executed cleanly (${res.data.dispatch.total_sent} sent).`);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setRunningReminders(false);
    }
  };

  const saveConfig = async (
    key: string,
    value: unknown,
    description: string,
    type: 'json' | 'number' | 'string' | 'boolean' = 'json',
  ) => {
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      await postData('/admin/system/config', { key, value, type, description });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['settings'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'configs'] }),
        queryClient.invalidateQueries({ queryKey: ['customer', 'arbiter-pass'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'attendance'] }),
      ]);
      setMsg(`Saved "${key}" settings.`);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCommerce = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      await postData('/admin/system/config', {
        key: 'delivery_fee',
        value: Math.max(0, Number(deliveryFee) || 0),
        type: 'number',
        description: 'Standard delivery fee (PHP)',
      });
      await postData('/admin/system/config', {
        key: 'gcash_payment',
        value: {
          number: gcash.number.trim(),
          account_name: gcash.account_name.trim(),
        },
        type: 'json',
        description: 'GCash recipient number and account holder name shown at Checkout',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['settings'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'configs'] }),
      ]);
      setMsg('Saved Delivery Fee & GCash payment details.');
    } catch (ex) {
      setErr(errorMessage(ex));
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

  const handleParseMapsLink = () => {
    setErr(null);
    setMsg(null);
    const coords = parseGoogleMapsCoords(mapsLinkInput);
    if (!coords) {
      setErr('Could not find coordinates in that Google Maps link. Paste a full URL or "lat, lng" pair.');
      return;
    }
    setGeofence((g) => ({
      ...g,
      shop_latitude: coords.latitude,
      shop_longitude: coords.longitude,
    }));
    setMapsLinkInput('');
    setMsg(`Parsed shop pin: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}. Click Save to apply.`);
  };

  const handleDeleteKey = async (key: string) => {
    setConfirmDeleteKey(null);
    setMsg(null);
    setErr(null);
    try {
      await deleteData(`/admin/system/config/${key}`);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'configs'] });
      setMsg(`Deleted config key "${key}".`);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  const toggleComboCategory = (field: 'eligible_category_names' | 'drink_category_names', name: string) => {
    setComboCfg((prev) => {
      const lower = name.trim().toLowerCase();
      const exists = prev[field].some((item) => item.trim().toLowerCase() === lower);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((item) => item.trim().toLowerCase() !== lower)
          : [...prev[field], name],
      };
    });
  };

  const matchedComboDrinkCount = useMemo(() => {
    const allowedCats = new Set(comboCfg.drink_category_names.map((n) => n.trim().toLowerCase()));
    return liveProducts.filter((p) => {
      if (!p.is_available) return false;
      const catName = (p.category?.name ?? liveCategories.find((c) => c.id === p.category_id)?.name ?? '')
        .trim()
        .toLowerCase();
      return allowedCats.has(catName);
    }).length;
  }, [comboCfg.drink_category_names, liveProducts, liveCategories]);

  const tabs: Array<{ id: Tab; label: string; Icon: typeof MapPin; count?: number }> = [
    { id: 'contact', label: 'Contact & Socials', Icon: MapPin },
    { id: 'hours', label: 'Operating Hours', Icon: Clock },
    { id: 'commerce', label: 'Delivery & GCash', Icon: Smartphone },
    { id: 'vip', label: 'Arbiter Pass VIP', Icon: Crown },
    { id: 'geofence', label: 'Clock-In & Duty', Icon: Navigation },
    { id: 'combo', label: 'Combo Set', Icon: Sparkles },
    { id: 'reminders', label: 'Reminders', Icon: BellRing },
    { id: 'milestones', label: 'Milestones', Icon: Flag },
    { id: 'guide', label: 'Company Guide', Icon: BookOpen },
    { id: 'keys', label: 'Config Keys', Icon: KeyRound, count: configs.length },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <Seo title="System Settings" path="/manage/admin/settings" />

      {/* Tab Bar */}
      <div className="rounded-2xl border border-ink-100 bg-white p-1.5 shadow-soft sm:rounded-3xl sm:p-2">
        <ScrollStrip fadeFrom="white" contentClassName="gap-1.5 sm:gap-2">
          {tabs.map(({ id, label, Icon, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setMsg(null);
                setErr(null);
              }}
              className={cn(
                'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm',
                tab === id ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
              )}
            >
              <Icon className="size-3.5 sm:size-4" aria-hidden />
              <span>{label}</span>
              {typeof count === 'number' && count > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                    tab === id ? 'bg-white/20 text-white' : 'bg-ink-200 text-ink-800',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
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

      {/* Operating Hours & Temporary Schedules */}
      {tab === 'hours' && (
        <div className="space-y-4">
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
        <AdminTemporaryHoursPanel />
        </div>
      )}

      {/* Delivery & GCash */}
      {tab === 'commerce' && (
        <form
          onSubmit={(e) => void handleSaveCommerce(e)}
          className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
        >
          <div>
            <h2 className="font-display text-lg font-bold sm:text-2xl">Delivery Fee &amp; GCash Checkout</h2>
            <p className="text-xs text-ink-500">Shown live on online Checkout whenever customers select Delivery or GCash.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            <Field label="Standard Delivery Fee (PHP)" hint="Set to 0 for free delivery.">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(Number(e.target.value))}
                />
              )}
            </Field>
            <Field label="GCash Mobile Number">
              {(p) => (
                <Input
                  {...p}
                  required
                  value={gcash.number}
                  onChange={(e) => setGcash((g) => ({ ...g, number: e.target.value }))}
                  placeholder="0977 278 8903"
                />
              )}
            </Field>
            <Field label="GCash Account Name">
              {(p) => (
                <Input
                  {...p}
                  required
                  value={gcash.account_name}
                  onChange={(e) => setGcash((g) => ({ ...g, account_name: e.target.value }))}
                  placeholder="Cyril Fregian Eson"
                />
              )}
            </Field>
          </div>

          {/* Live Checkout Preview */}
          <div className="space-y-2 rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800">Checkout Preview</p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">Send GCash to</p>
                <p className="font-mono text-base font-bold text-brand-black">{gcash.number || '—'}</p>
                <p className="text-xs font-semibold text-sky-900">Account Name: {gcash.account_name || '—'}</p>
              </div>
              <Badge tone="green">Delivery Fee: {deliveryFee > 0 ? formatPrice(deliveryFee) : 'Free'}</Badge>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Delivery &amp; GCash
            </Button>
          </div>
        </form>
      )}

      {/* Arbiter Pass VIP Rules */}
      {tab === 'vip' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfig(
              'arbiter_pass_config',
              {
                spend_threshold: Math.max(0, Number(vipCfg.spend_threshold) || 0),
                membership_fee: Math.max(0, Number(vipCfg.membership_fee) || 0),
                renewal_fee: Math.max(0, Number(vipCfg.renewal_fee) || 0),
                reissue_fee: Math.max(0, Number(vipCfg.reissue_fee) || 0),
                discount_percent: Math.max(0, Math.min(50, Number(vipCfg.discount_percent) || 0)),
                validity_months: Math.max(1, Math.round(Number(vipCfg.validity_months) || 12)),
                birthday_window: 'birth_month',
                apply_discount_on_delivery: Boolean(vipCfg.apply_discount_on_delivery),
              },
              'Arbiter Pass VIP spend threshold, membership fees, discount rate, validity, and birthday perk rules',
            );
          }}
          className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-2xl">Arbiter Pass VIP Rules</h2>
              <p className="text-xs text-ink-500">Controls spend qualification, discount percentage, and pass validity across Online &amp; POS.</p>
            </div>
            <Link
              to="/manage/admin/arbiter-pass"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d9b15e]/50 bg-[#141914] px-3.5 text-xs font-semibold text-[#f3d88e] hover:bg-brand-black"
            >
              <Crown className="size-3.5" aria-hidden /> Manage VIP Members <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            <Field label="Spend Threshold (PHP)" hint="Settled order spend needed to qualify.">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="50"
                  required
                  value={vipCfg.spend_threshold}
                  onChange={(e) => setVipCfg((v) => ({ ...v, spend_threshold: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="VIP Discount (%)" hint="0% to 50% off entire order (non-stackable).">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  required
                  value={vipCfg.discount_percent}
                  onChange={(e) => setVipCfg((v) => ({ ...v, discount_percent: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="Validity (Months)" hint="Default 12 months (1 year) per approval.">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={1}
                  max={60}
                  step="1"
                  required
                  value={vipCfg.validity_months}
                  onChange={(e) => setVipCfg((v) => ({ ...v, validity_months: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="Membership Fee (PHP)" hint="Fee required to activate a newly qualified pass.">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="10"
                  required
                  value={vipCfg.membership_fee}
                  onChange={(e) => setVipCfg((v) => ({ ...v, membership_fee: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="Annual Renewal Fee (PHP)" hint="Pre-filled when renewing an Arbiter Pass.">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="10"
                  required
                  value={vipCfg.renewal_fee}
                  onChange={(e) => setVipCfg((v) => ({ ...v, renewal_fee: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="Card Reissue Fee (PHP)" hint="Optional fee when replacing a lost PVC card.">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="10"
                  required
                  value={vipCfg.reissue_fee}
                  onChange={(e) => setVipCfg((v) => ({ ...v, reissue_fee: Number(e.target.value) }))}
                />
              )}
            </Field>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-ink-200 bg-ink-50/70 px-3.5 py-2.5 text-xs font-medium text-brand-black">
            <input
              type="checkbox"
              checked={vipCfg.apply_discount_on_delivery}
              onChange={(e) => setVipCfg((v) => ({ ...v, apply_discount_on_delivery: e.target.checked }))}
              className="size-4 rounded accent-brand-green-dark"
            />
            <span>
              Allow base VIP <strong>{vipCfg.discount_percent}%</strong> discount on <strong>delivery orders</strong>
              <span className="ml-1 text-ink-500">(Monthly counter perks stay dine-in &amp; take-out only)</span>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#d9b15e]/35 bg-[#141914] p-4 text-xs text-white">
            <div className="flex items-center gap-2">
              <Crown className="size-4 shrink-0 text-[#f3d88e]" aria-hidden />
              <span>
                Qualify at <strong className="text-[#f3d88e]">{formatPrice(vipCfg.spend_threshold)}</strong> ·{' '}
                Fee <strong className="text-[#f3d88e]">{formatPrice(vipCfg.membership_fee)}</strong> (renewal{' '}
                <strong className="text-[#f3d88e]">{formatPrice(vipCfg.renewal_fee)}</strong>) ·{' '}
                <strong className="text-[#f3d88e]">{vipCfg.discount_percent}% off</strong> all orders ·{' '}
                <strong className="text-[#f3d88e]">{vipCfg.validity_months} mo</strong> validity · 1 free drink in birth month
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save VIP Rules
            </Button>
          </div>
        </form>
      )}

      {/* Clock-In Geofence & On-Duty Station Gate */}
      {tab === 'geofence' && (
        <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfig(
              'attendance_geofence',
              {
                enabled: geofence.enabled,
                shop_name: geofence.shop_name.trim() || 'Arbiter Coffee Shop',
                shop_latitude: Number(geofence.shop_latitude),
                shop_longitude: Number(geofence.shop_longitude),
                radius_meters: Math.max(50, Math.round(Number(geofence.radius_meters) || 1000)),
              },
              'Staff Clock-In GPS geofence anchor coordinates and radius (meters)',
            );
          }}
          className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-2xl">Clock-In GPS Geofence</h2>
              <p className="text-xs text-ink-500">Restricts employee Clock-In to a radius around the shop (also respects System Admin kill switch).</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={geofence.enabled}
              aria-label="Toggle Clock-In Geofence"
              onClick={() => setGeofence((g) => ({ ...g, enabled: !g.enabled }))}
              className={cn(
                'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                geofence.enabled ? 'bg-brand-green-dark' : 'bg-ink-300',
              )}
            >
              <span
                className={cn(
                  'inline-block size-5 transform rounded-full bg-white shadow transition',
                  geofence.enabled ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-ink-100 bg-ink-50/70 p-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Field label="Paste Google Maps Link or Coordinates" hint="Auto-fills Latitude & Longitude below.">
                {(p) => (
                  <Input
                    {...p}
                    value={mapsLinkInput}
                    onChange={(e) => setMapsLinkInput(e.target.value)}
                    placeholder="https://www.google.com/maps/place/..."
                  />
                )}
              </Field>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleParseMapsLink} className="h-10 shrink-0">
              Extract Pin
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <Field label="Shop Anchor Label">
              {(p) => (
                <Input
                  {...p}
                  required
                  value={geofence.shop_name}
                  onChange={(e) => setGeofence((g) => ({ ...g, shop_name: e.target.value }))}
                />
              )}
            </Field>
            <Field label="Allowed Radius (meters)" hint="Minimum 50m (1000m = 1 km).">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={50}
                  step="50"
                  required
                  value={geofence.radius_meters}
                  onChange={(e) => setGeofence((g) => ({ ...g, radius_meters: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="Anchor Latitude">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  step="any"
                  required
                  value={geofence.shop_latitude}
                  onChange={(e) => setGeofence((g) => ({ ...g, shop_latitude: Number(e.target.value) }))}
                />
              )}
            </Field>
            <Field label="Anchor Longitude">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  step="any"
                  required
                  value={geofence.shop_longitude}
                  onChange={(e) => setGeofence((g) => ({ ...g, shop_longitude: Number(e.target.value) }))}
                />
              )}
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-ink-500">Quick radius:</span>
            {RADIUS_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setGeofence((g) => ({ ...g, radius_meters: preset.value }))}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  geofence.radius_meters === preset.value
                    ? 'border-brand-green-dark bg-brand-green-dark text-white'
                    : 'border-ink-200 bg-white text-ink-700 hover:bg-ink-50',
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Geofence Settings
            </Button>
          </div>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfig(
              'station_duty_gate',
              {
                mode: dutyGate.mode,
                early_grace_minutes: Math.max(0, Math.min(120, Math.round(Number(dutyGate.early_grace_minutes) || 0))),
                late_grace_minutes: Math.max(0, Math.min(180, Math.round(Number(dutyGate.late_grace_minutes) || 0))),
                exempt_admins: dutyGate.exempt_admins,
                require_shift_when_unscheduled: dutyGate.require_shift_when_unscheduled,
              },
              'On-duty clock-in & shift hours security gate for POS, Barista Queue, and Kitchen KDS',
            );
          }}
          className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-2xl">On-Duty Station Security Gate</h2>
              <p className="text-xs text-ink-500">
                Protects <strong>POS</strong>, <strong>Barista Queue</strong>, and <strong>Kitchen KDS</strong> from off-duty access. Also respects the System Admin global kill switch.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-50 px-3 py-1 text-xs font-semibold text-brand-green-dark">
              <Lock className="size-3.5" aria-hidden />
              {dutyGate.mode === 'off'
                ? 'Open'
                : dutyGate.mode === 'clock_in_and_shift'
                  ? 'Clock-In + Shift Hours'
                  : 'Clock-In Required'}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            {(
              [
                {
                  id: 'off',
                  title: 'Off',
                  desc: 'All authorized staff can open stations anytime.',
                },
                {
                  id: 'clock_in_only',
                  title: 'Clock-In Required',
                  desc: 'Must have an active GPS clock-in and not be clocked out.',
                },
                {
                  id: 'clock_in_and_shift',
                  title: 'Clock-In + Shift Hours',
                  desc: 'Must be clocked in and within today’s scheduled shift window ± grace.',
                },
              ] as const
            ).map((opt) => {
              const active = dutyGate.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDutyGate((d) => ({ ...d, mode: opt.id }))}
                  className={cn(
                    'rounded-2xl border p-3.5 text-left transition-colors',
                    active
                      ? 'border-brand-green-dark bg-leaf-50/70 ring-1 ring-brand-green-dark/20'
                      : 'border-ink-200 bg-white hover:bg-ink-50',
                  )}
                >
                  <p className="text-sm font-bold text-brand-black">{opt.title}</p>
                  <p className="mt-1 text-xs text-ink-500">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          {dutyGate.mode === 'clock_in_and_shift' && (
            <div className="space-y-3 rounded-2xl border border-ink-100 bg-ink-50/70 p-3.5 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Early Grace Buffer (minutes)" hint="Allow opening station before shift start (0–120 min).">
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={0}
                      max={120}
                      value={dutyGate.early_grace_minutes}
                      onChange={(e) =>
                        setDutyGate((d) => ({
                          ...d,
                          early_grace_minutes: Math.max(0, Math.min(120, Number(e.target.value))),
                        }))
                      }
                    />
                  )}
                </Field>
                <Field label="Late Grace Buffer (minutes)" hint="Allow finishing tickets after shift end (0–180 min).">
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={0}
                      max={180}
                      value={dutyGate.late_grace_minutes}
                      onChange={(e) =>
                        setDutyGate((d) => ({
                          ...d,
                          late_grace_minutes: Math.max(0, Math.min(180, Number(e.target.value))),
                        }))
                      }
                    />
                  )}
                </Field>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 ring-1 ring-ink-100">
                <div>
                  <p className="text-xs font-semibold text-brand-black sm:text-sm">Require a scheduled shift today</p>
                  <p className="text-[11px] text-ink-500">
                    When off, unscheduled staff who clock in on-site can still cover a station.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={dutyGate.require_shift_when_unscheduled}
                  aria-label="Require a scheduled shift today"
                  onClick={() =>
                    setDutyGate((d) => ({
                      ...d,
                      require_shift_when_unscheduled: !d.require_shift_when_unscheduled,
                    }))
                  }
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                    dutyGate.require_shift_when_unscheduled ? 'bg-brand-green-dark' : 'bg-ink-300',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block size-4.5 rounded-full bg-white shadow transition-transform',
                      dutyGate.require_shift_when_unscheduled ? 'translate-x-5.5' : 'translate-x-1',
                    )}
                  />
                </button>
              </label>
            </div>
          )}

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-ink-50/50 px-3.5 py-3">
            <div>
              <p className="text-sm font-semibold text-brand-black">Exempt Admins &amp; Super-Admins</p>
              <p className="text-xs text-ink-500">
                Let owners and admins access POS, Barista Queue, and Kitchen KDS anytime without clocking in.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dutyGate.exempt_admins}
              aria-label="Exempt Admins and Super-Admins"
              onClick={() => setDutyGate((d) => ({ ...d, exempt_admins: !d.exempt_admins }))}
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                dutyGate.exempt_admins ? 'bg-brand-green-dark' : 'bg-ink-300',
              )}
            >
              <span
                className={cn(
                  'inline-block size-4.5 rounded-full bg-white shadow transition-transform',
                  dutyGate.exempt_admins ? 'translate-x-5.5' : 'translate-x-1',
                )}
              />
            </button>
          </label>

          <p className="text-[11px] text-ink-500">
            Emergency override: System Admins can pause the <strong>On-Duty Station Gate</strong> globally under{' '}
            <Link to="/system/flags" className="font-semibold text-brand-green-dark underline">
              System Controls
            </Link>
            .
          </p>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Station Duty Settings
            </Button>
          </div>
        </form>
        </div>
      )}

      {/* Inline Combo Set Add-On */}
      {tab === 'combo' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfig(
              'combo_set_config',
              comboCfg,
              'Inline Combo Set upgrade price, included soup, eligible main categories, and drink categories',
              'json',
            );
          }}
          className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-xl">Inline Combo Set Add-On</h2>
              <p className="mt-0.5 text-xs text-ink-500">
                Attach the upgrade directly to eligible Rice Bowls &amp; Noodles across Web, Cart, POS, KDS, and Barista Queue.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={comboCfg.enabled}
              onClick={() => setComboCfg((c) => ({ ...c, enabled: !c.enabled }))}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                comboCfg.enabled
                  ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark'
                  : 'border-ink-200 bg-ink-50 text-ink-600',
              )}
            >
              <span className={cn('size-2 rounded-full', comboCfg.enabled ? 'bg-brand-green' : 'bg-ink-400')} />
              {comboCfg.enabled ? 'Combo Upgrade Active' : 'Disabled'}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Add-On Price (PHP)">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="1"
                  value={comboCfg.addon_price}
                  onChange={(e) => setComboCfg((c) => ({ ...c, addon_price: Math.max(0, Number(e.target.value) || 0) }))}
                />
              )}
            </Field>
            <Field label="Included Soup">
              {(p) => (
                <Input
                  {...p}
                  value={comboCfg.included_soup}
                  onChange={(e) => setComboCfg((c) => ({ ...c, included_soup: e.target.value }))}
                  placeholder="Miso Soup"
                />
              )}
            </Field>
            <Field label="Drink Size Label">
              {(p) => (
                <Input
                  {...p}
                  value={comboCfg.drink_size_label}
                  onChange={(e) => setComboCfg((c) => ({ ...c, drink_size_label: e.target.value }))}
                  placeholder="12oz"
                />
              )}
            </Field>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-2xl bg-ink-50/70 p-3.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500">
                  Eligible Main Dish Categories
                </h3>
                <p className="text-[11px] text-ink-500">
                  Items in these categories can be upgraded with the Combo Set.
                </p>
              </div>
              <div className="space-y-1.5">
                {liveCategories.map((cat) => {
                  const checked = comboCfg.eligible_category_names.some(
                    (n) => n.trim().toLowerCase() === cat.name.trim().toLowerCase(),
                  );
                  return (
                    <label
                      key={cat.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-brand-black ring-1 ring-ink-100 sm:text-sm"
                    >
                      <span className="truncate">{cat.name}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleComboCategory('eligible_category_names', cat.name)}
                        className="size-4 shrink-0 accent-brand-green-dark"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl bg-ink-50/70 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500">
                    Combo Drink Categories
                  </h3>
                  <p className="text-[11px] text-ink-500">
                    Available items in these categories appear in the Combo drink picker.
                  </p>
                </div>
                <Badge tone="green" className="tabular-nums">
                  {matchedComboDrinkCount} drink{matchedComboDrinkCount === 1 ? '' : 's'} live
                </Badge>
              </div>
              <div className="space-y-1.5">
                {liveCategories.map((cat) => {
                  const checked = comboCfg.drink_category_names.some(
                    (n) => n.trim().toLowerCase() === cat.name.trim().toLowerCase(),
                  );
                  return (
                    <label
                      key={cat.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-brand-black ring-1 ring-ink-100 sm:text-sm"
                    >
                      <span className="truncate">{cat.name}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleComboCategory('drink_category_names', cat.name)}
                        className="size-4 shrink-0 accent-brand-green-dark"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Combo Set Settings
            </Button>
          </div>
        </form>
      )}

      {/* Automated Reminders */}
      {tab === 'reminders' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveConfig(
                'reminder_automation',
                reminderCfg,
                'Automated customer & operations notification and reminder rules',
                'json',
              );
            }}
            className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold sm:text-xl">Automated Reminders &amp; Alerts</h2>
                <p className="mt-0.5 text-xs text-ink-500">
                  Control instant reward alerts, scheduled customer reminders, and staff operations escalations.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminderCfg.enabled}
                onClick={() => setReminderCfg((c) => ({ ...c, enabled: !c.enabled }))}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  reminderCfg.enabled
                    ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark'
                    : 'border-ink-200 bg-ink-50 text-ink-600',
                )}
              >
                <span className={cn('size-2 rounded-full', reminderCfg.enabled ? 'bg-brand-green' : 'bg-ink-400')} />
                {reminderCfg.enabled ? 'Automation Active' : 'Automation Paused'}
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-2xl bg-ink-50/70 p-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500">Customer Reminders</h3>
                {(
                  [
                    ['loyalty_stamp_alerts', 'Loyalty Stamp & 5th/10th Rewards', 'Instant alert on every stamp and unlocked free treat.'],
                    ['loyalty_expiry_reminders', 'Loyalty Card Expiry Warnings', '14-day & 3-day warnings for active stamped cards.'],
                    ['vip_qualification_alerts', 'Arbiter Pass VIP Qualification', 'One-time alert when settled spend hits threshold.'],
                    ['vip_birth_month_reminders', 'VIP Birth-Month Free Drink', 'Start of birth month + final 5-day nudge if unclaimed.'],
                    ['vip_expiry_reminders', 'VIP Pass Expiry Warnings', '30-day & 7-day notices before 1-year expiration.'],
                    ['featured_origin_alerts', "Today's Featured Origin Alerts", 'Morning alert for customers who opted in.'],
                    ['profile_birthday_nudges', 'Profile Birthday Nudge', 'One-time nudge after 2nd completed order without birthday.'],
                  ] as const
                ).map(([key, label, desc]) => (
                  <label key={key} className="flex cursor-pointer items-start justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-ink-100">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-brand-black sm:text-sm">{label}</p>
                      <p className="text-[11px] text-ink-500">{desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={reminderCfg[key]}
                      onChange={(e) => setReminderCfg((c) => ({ ...c, [key]: e.target.checked }))}
                      className="mt-1 size-4 shrink-0 accent-brand-green-dark"
                    />
                  </label>
                ))}
              </div>

              <div className="space-y-2 rounded-2xl bg-ink-50/70 p-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500">Staff &amp; Operations</h3>
                {(
                  [
                    ['low_stock_alerts', 'Low-Stock Alerts & Morning Digest', 'Persistent deduplicated alerts + 8:30 AM summary.'],
                    ['shift_reminders', 'Shift & Clock-In / Clock-Out Nudges', 'Pre-shift reminder, missed clock-in & forgot clock-out.'],
                    ['task_reminders', 'Task Due Today & Overdue Alerts', 'Daily reminders to assigned staff members.'],
                    ['unattended_order_escalations', 'Unattended Online Order Escalation', 'Escalate untouched pending orders / GCash verifications.'],
                  ] as const
                ).map(([key, label, desc]) => (
                  <label key={key} className="flex cursor-pointer items-start justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-ink-100">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-brand-black sm:text-sm">{label}</p>
                      <p className="text-[11px] text-ink-500">{desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={reminderCfg[key]}
                      onChange={(e) => setReminderCfg((c) => ({ ...c, [key]: e.target.checked }))}
                      className="mt-1 size-4 shrink-0 accent-brand-green-dark"
                    />
                  </label>
                ))}

                <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-ink-100">
                  <Field label="Escalation Wait Threshold (Minutes)">
                    {(p) => (
                      <Input
                        {...p}
                        type="number"
                        min={5}
                        max={60}
                        value={reminderCfg.unattended_order_minutes}
                        onChange={(e) =>
                          setReminderCfg((c) => ({
                            ...c,
                            unattended_order_minutes: Math.max(5, Math.min(60, Number(e.target.value) || 10)),
                          }))
                        }
                      />
                    )}
                  </Field>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                <Save className="size-4" aria-hidden /> Save Reminder Settings
              </Button>
            </div>
          </form>

          <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold sm:text-lg">24-Hour Activity &amp; Manual Dispatch</h3>
                <p className="text-xs text-ink-500">
                  {reminderSummary?.last_dispatched_at
                    ? `Last dispatched ${formatDate(reminderSummary.last_dispatched_at)}`
                    : 'No reminders dispatched yet.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={loadingReminders}
                  onClick={() => void loadReminderSummary()}
                >
                  <RefreshCw className="size-3.5" aria-hidden /> Refresh
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={runningReminders}
                  onClick={() => void handleRunRemindersNow()}
                >
                  <Play className="size-3.5" aria-hidden /> Run Reminders Now
                </Button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="green" className="tabular-nums">
                Total (24h): {reminderSummary?.dispatched_24h.total ?? 0}
              </Badge>
              {Object.entries(reminderSummary?.dispatched_24h.by_category ?? {}).map(([cat, count]) => (
                <Badge key={cat} tone="muted" className="tabular-nums">
                  {cat.replace(/_/g, ' ')}: {count}
                </Badge>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Stored Config Keys */}
      {tab === 'keys' && (
        <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
          <h2 className="font-display text-lg font-bold sm:text-xl">Stored Configuration Keys</h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Raw records in the <code className="font-mono">system_configs</code> table. Core settings are protected from accidental deletion.
          </p>

          {configs.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-ink-50 p-5 text-center text-sm text-ink-500 sm:mt-4 sm:p-6">No configuration keys stored yet.</p>
          ) : (
            <div className="mt-3 space-y-1.5 sm:mt-4 sm:space-y-2">
              {configs.map((c) => {
                const isProtected = PROTECTED_KEYS.has(c.key);
                return (
                  <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-50 px-3 py-2.5 text-xs sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-all font-mono font-semibold text-brand-black">{c.key}</span>
                        {isProtected && (
                          <Badge tone="green" className="gap-1 px-2 py-0.5 text-[10px]">
                            <Lock className="size-2.5" aria-hidden /> Protected
                          </Badge>
                        )}
                      </div>
                      {c.description && <p className="text-xs text-ink-500">{c.description}</p>}
                      <p className="mt-0.5 truncate font-mono text-[11px] text-ink-400">{summarizeConfigValue(c.value)}</p>
                    </div>
                    {isProtected ? null : confirmDeleteKey === c.key ? (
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
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'milestones' && <AdminMilestonesPanel />}

      {tab === 'guide' && <AdminCompanyGuidePanel />}

      <AppUpdatesCard variant="light" />
    </div>
  );
}
