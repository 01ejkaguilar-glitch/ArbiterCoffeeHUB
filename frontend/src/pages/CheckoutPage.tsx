import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Bike,
  Briefcase,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Home,
  MapPin,
  Plus,
  ShoppingBag,
  Smartphone,
  Store,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { AddressMapPickerField } from '@/components/maps/AddressMapPickerField';
import { useOpenStatus } from '@/components/OpenStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { EmptyState, SmartImage } from '@/components/ui/primitives';
import { useCart } from '@/context/CartContext';
import { useAddressMutations, useAddresses, useMyArbiterPass } from '@/lib/customerQueries';
import { useContactInfo } from '@/lib/queries';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { DEFAULT_CONTACT, GCASH_ACCOUNT_NAME } from '@/config/brand';
import { assetUrl, errorMessage, postData, validationErrors } from '@/lib/api';
import { formatDistance } from '@/lib/geofence';
import { addressDistanceFromShop } from '@/lib/googleMaps';
import { extractComboDetails, formatComboBadgeText } from '@/lib/comboSet';
import { formatModifierChips } from '@/lib/productCustomizations';
import { cn, formatPrice } from '@/lib/utils';
import type { Order, OrderType, PaymentMethod } from '@/types/api';

const ORDER_TYPE_OPTIONS: Array<{ value: OrderType; label: string; desc?: string; Icon: typeof Store }> = [
  { value: 'dine-in', label: 'Dine-in', desc: 'Enjoy at the café', Icon: Store },
  { value: 'take-out', label: 'Take-out', desc: 'Pick up at counter', Icon: ShoppingBag },
  { value: 'delivery', label: 'Delivery', Icon: Bike },
];

const ADDR_TYPES: Array<{ id: 'home' | 'work' | 'other'; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'work', label: 'Work', Icon: Briefcase },
  { id: 'other', label: 'Other', Icon: MapPin },
];

export default function CheckoutPage() {
  const { cart, clearCart } = useCart();
  const openStatus = useOpenStatus();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: contactInfo } = useContactInfo();
  const { data: addresses = [], isLoading: loadingAddresses } = useAddresses();
  const addressMutations = useAddressMutations();
  const { data: platformStatus } = usePublicPlatformStatus();
  const { data: arbiterPassData } = useMyArbiterPass();
  const onlineOrderingEnabled = platformStatus?.switches.online_ordering_enabled ?? true;
  const deliveryEnabled = platformStatus?.switches.delivery_enabled ?? true;
  const arbiterPassEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;
  const deliveryPinRequired = platformStatus?.switches.delivery_map_pin_required ?? true;
  const gcashNumber = contactInfo?.gcash_number || contactInfo?.phone || DEFAULT_CONTACT.phone;
  const gcashAccountName = contactInfo?.gcash_account_name || GCASH_ACCOUNT_NAME;
  const configuredDeliveryFee = Number.isFinite(Number(contactInfo?.delivery_fee))
    ? Math.max(0, Number(contactInfo?.delivery_fee))
    : 50;

  const [orderType, setOrderType] = useState<OrderType>('take-out');
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddress, setNewAddress] = useState({
    type: 'home' as 'home' | 'work' | 'other',
    street: '',
    city: 'Bongabong',
    province: 'Oriental Mindoro',
    postal_code: '5211',
    latitude: null as number | null,
    longitude: null as number | null,
    landmark: '',
  });
  const [addressError, setAddressError] = useState<string | null>(null);

  const [pickupPreset, setPickupPreset] = useState<string>(() => (openStatus.isOpen ? 'asap' : 'tomorrow_morning'));
  const [customTime, setCustomTime] = useState('09:30');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [gcashRef, setGcashRef] = useState('');
  const [copiedGcash, setCopiedGcash] = useState(false);
  const [notes, setNotes] = useState('');
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (addresses.length > 0 && selectedAddressId === null) {
      const def = addresses.find((a) => a.is_default) ?? addresses[0];
      setSelectedAddressId(def.id);
    }
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    if (!deliveryEnabled && orderType === 'delivery') {
      setOrderType('take-out');
    }
  }, [deliveryEnabled, orderType]);

  const isVipActive = arbiterPassEnabled && Boolean(arbiterPassData?.pass?.is_active);
  const allowDeliveryVip = arbiterPassData?.config?.apply_discount_on_delivery ?? true;
  const vipAppliesToOrderType = orderType !== 'delivery' || allowDeliveryVip;
  const vipDiscountPercent =
    isVipActive && vipAppliesToOrderType ? Number(arbiterPassData?.config?.discount_percent ?? 5) : 0;
  const vipDiscountAmount =
    isVipActive && vipAppliesToOrderType && vipDiscountPercent > 0
      ? Math.round(cart.subtotal * (vipDiscountPercent / 100) * 100) / 100
      : 0;
  const deliveryFee = orderType === 'delivery' ? configuredDeliveryFee : 0;
  const total = Math.max(0, cart.subtotal - vipDiscountAmount + deliveryFee);
  const itemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);

  const handleCopyGcash = async () => {
    try {
      await navigator.clipboard.writeText(gcashNumber.replace(/\s+/g, ''));
      setCopiedGcash(true);
      window.setTimeout(() => setCopiedGcash(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressError(null);
    if (!newAddress.street.trim()) {
      setAddressError('Street / Barangay is required.');
      return;
    }
    if (deliveryPinRequired && (newAddress.latitude === null || newAddress.longitude === null)) {
      setAddressError('Please pin your exact delivery location on the map before saving.');
      return;
    }
    try {
      const res = await addressMutations.create.mutateAsync({
        ...newAddress,
        street: newAddress.street.trim(),
        landmark: newAddress.landmark.trim() || null,
        latitude: newAddress.latitude,
        longitude: newAddress.longitude,
        is_default: addresses.length === 0,
      });
      setSelectedAddressId(res.data.id);
      setShowNewAddress(false);
      setNewAddress((prev) => ({
        ...prev,
        street: '',
        landmark: '',
        latitude: null,
        longitude: null,
      }));
    } catch (err) {
      const fields = validationErrors(err);
      setAddressError(Object.values(fields)[0] ?? errorMessage(err));
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (orderType === 'delivery' && !selectedAddressId) {
      setError('Please select or add a delivery address.');
      return;
    }
    if (paymentMethod === 'gcash' && !gcashRef.trim()) {
      setError('Please enter your GCash reference number.');
      return;
    }

    setSubmitting(true);
    try {
      let targetOrderId = pendingOrderId;
      if (!targetOrderId) {
        const pickupTime = pickupPreset === 'custom' ? customTime : pickupPreset;
        const orderRes = await postData<Order>('/orders', {
          order_type: orderType,
          items: cart.items.map((item) => ({
            product_id: item.product_id,
            quantity: item.quantity,
            ...(item.special_instructions ? { special_instructions: item.special_instructions } : {}),
            ...(item.customizations ? { customizations: item.customizations } : {}),
          })),
          payment_method: paymentMethod,
          ...(orderType === 'delivery' && selectedAddressId ? { delivery_address_id: selectedAddressId } : {}),
          ...(pickupTime ? { pickup_time: pickupTime } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
        targetOrderId = orderRes.data.id;
        setPendingOrderId(targetOrderId);
      }

      if (paymentMethod === 'gcash') {
        await postData('/payments/gcash', {
          order_id: targetOrderId,
          gcash_reference: gcashRef.trim(),
        });
      } else if (paymentMethod === 'cash') {
        await postData('/payments/cash', { order_id: targetOrderId });
      }

      setPendingOrderId(null);
      await clearCart();
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'dashboard'] });
      navigate(`/orders/${targetOrderId}?placed=1`, { replace: true });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <>
        <Seo title="Checkout" path="/checkout" />
        <PageHero eyebrow="Order Online" title="Checkout" />
        <section className="section">
          <div className="container-page max-w-xl">
            <EmptyState
              icon={<ShoppingBag className="size-7" />}
              title="Your cart is empty"
              description="Add drinks or food from our menu before checking out."
              action={<ButtonLink to="/menu">Browse Menu</ButtonLink>}
            />
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <Seo title="Checkout" path="/checkout" />
      <PageHero eyebrow="Order Online" title="Checkout" description="Confirm how you'd like your order prepared and paid.">
        <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85">
          {['1. Order Type', '2. Timing', '3. Payment'].map((step, i) => (
            <span key={step} className="inline-flex items-center gap-2">
              <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-xs">{step}</span>
              {i < 2 && <span className="text-white/40">→</span>}
            </span>
          ))}
        </div>
      </PageHero>

      <section className="section pb-28 lg:pb-20">
        <div className="container-page">
          {!openStatus.isOpen && (
            <div
              role="status"
              className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-xs sm:text-sm"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
              <div className="min-w-0">
                <p className="font-semibold">
                  {openStatus.activeOverride
                    ? `Heads up: Shop is currently closed for ${openStatus.activeOverride.label} (${openStatus.detail}).`
                    : `Heads up: Arbiter Coffee Shop is currently closed (${openStatus.detail}).`}
                </p>
                <p className="mt-0.5 text-amber-900/90">
                  {openStatus.activeOverride?.note
                    ? `${openStatus.activeOverride.note} You can still place your order and we’ll prepare it once we reopen.`
                    : 'Online orders placed now will be prepared when the shop reopens.'}
                </p>
              </div>
            </div>
          )}

          {/* Collapsible Mobile Order Summary */}
          <div className="mb-5 overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft lg:hidden">
            <button
              type="button"
              onClick={() => setMobileSummaryOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
              aria-expanded={mobileSummaryOpen}
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="size-4 text-brand-green-dark" aria-hidden />
                <span className="text-sm font-semibold text-brand-black">
                  Order Summary ({itemCount} {itemCount === 1 ? 'item' : 'items'})
                </span>
                <ChevronDown
                  className={cn('size-4 text-ink-400 transition-transform', mobileSummaryOpen && 'rotate-180')}
                  aria-hidden
                />
              </div>
              <span className="font-display text-lg font-bold text-brand-green-dark tabular-nums">
                {formatPrice(total)}
              </span>
            </button>
            {mobileSummaryOpen && (
              <div className="border-t border-ink-100 px-4 pb-4">
                <ul className="divide-y divide-ink-100">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="truncate text-ink-700">
                        <strong className="text-brand-black">{item.quantity}×</strong> {item.product?.name}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatPrice(item.unit_price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-2 space-y-1 border-t border-ink-100 pt-2.5 text-xs">
                  <div className="flex justify-between text-ink-500">
                    <dt>Subtotal</dt>
                    <dd className="tabular-nums">{formatPrice(cart.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between text-ink-500">
                    <dt>Delivery Fee</dt>
                    <dd className="tabular-nums">{deliveryFee > 0 ? formatPrice(deliveryFee) : 'Free'}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <form id="checkout-form" onSubmit={handlePlaceOrder} className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="space-y-3.5 lg:col-span-7 lg:space-y-6">
              {!onlineOrderingEnabled && (
                <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
                  <div>
                    <p className="font-bold">Online ordering is temporarily paused</p>
                    <p className="mt-0.5 text-xs text-amber-800">Please check back shortly or visit the café counter directly.</p>
                  </div>
                </div>
              )}
              {error && (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* Order Type */}
              <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
                <h2 className="font-display text-xl font-bold">1. How would you like your order?</h2>
                <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                  {ORDER_TYPE_OPTIONS.map(({ value, label, desc, Icon }) => {
                    const disabled = value === 'delivery' && !deliveryEnabled;
                    const active = orderType === value;
                    const displayDesc =
                      value === 'delivery'
                        ? `+${formatPrice(configuredDeliveryFee)} in Bongabong`
                        : desc;
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={disabled}
                        onClick={() => setOrderType(value)}
                        className={cn(
                          'flex flex-col items-start rounded-2xl border p-3 text-left transition-all sm:p-4',
                          disabled && 'cursor-not-allowed opacity-55',
                          active
                            ? 'border-brand-green-dark bg-leaf-50 ring-2 ring-brand-green-dark/20'
                            : 'border-ink-200 hover:border-brand-green-dark',
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <Icon className={cn('size-5', active ? 'text-brand-green-dark' : 'text-ink-500')} aria-hidden />
                          {disabled && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                              Off
                            </span>
                          )}
                        </div>
                        <span className="mt-2 text-sm font-semibold text-brand-black sm:text-base">{label}</span>
                        <span className="hidden text-xs text-ink-500 sm:block">
                          {disabled ? 'Temporarily unavailable' : displayDesc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Delivery Address */}
              {orderType === 'delivery' && (
                <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-bold">Delivery Address (Bongabong)</h2>
                    <Button type="button" variant="outline" size="sm" onClick={() => setShowNewAddress((v) => !v)}>
                      <Plus className="size-4" aria-hidden /> {showNewAddress ? 'Cancel' : 'Add Address'}
                    </Button>
                  </div>

                  {loadingAddresses ? (
                    <p className="mt-4 text-sm text-ink-500">Loading saved addresses...</p>
                  ) : addresses.length > 0 ? (
                    <div className="mt-4 space-y-2.5">
                      {addresses.map((addr) => {
                        const active = selectedAddressId === addr.id;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => setSelectedAddressId(addr.id)}
                            className={cn(
                              'flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                              active
                                ? 'border-brand-green-dark bg-leaf-50 ring-2 ring-brand-green-dark/20'
                                : 'border-ink-200 hover:border-brand-green-dark',
                            )}
                          >
                            <MapPin className="mt-0.5 size-5 shrink-0 text-brand-green-dark" aria-hidden />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
                                  {addr.type} {addr.is_default && '· Default'}
                                </p>
                                {addr.latitude != null && addr.longitude != null ? (
                                  <span className="rounded-full bg-leaf-50 px-2 py-0.5 text-[10px] font-semibold text-brand-green-dark ring-1 ring-inset ring-brand-green/20 tabular-nums">
                                    {(() => {
                                      const d = addressDistanceFromShop(addr);
                                      return d !== null ? `Pinned · ${formatDistance(d)}` : 'Pinned';
                                    })()}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                                    Unpinned
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-sm font-medium text-brand-black">
                                {addr.street}, {addr.city}, {addr.postal_code} {addr.province}
                              </p>
                              {addr.landmark && (
                                <p className="mt-0.5 text-xs text-ink-500">Landmark: {addr.landmark}</p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-ink-500">No saved address yet — add one below.</p>
                  )}

                  {(showNewAddress || (!loadingAddresses && addresses.length === 0)) && (
                    <div className="mt-5 space-y-3 rounded-2xl border border-ink-100 bg-ink-50 p-4">
                      {addressError && <p className="text-sm text-red-600">{addressError}</p>}
                      <div className="grid grid-cols-3 gap-2">
                        {ADDR_TYPES.map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setNewAddress((a) => ({ ...a, type: id }))}
                            className={cn(
                              'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors',
                              newAddress.type === id
                                ? 'border-brand-green-dark bg-brand-green-dark text-white'
                                : 'border-ink-200 bg-white text-ink-700',
                            )}
                          >
                            <Icon className="size-3.5" aria-hidden /> {label}
                          </button>
                        ))}
                      </div>
                      <Field label="Street / Barangay" required>
                        {(p) => (
                          <Input
                            {...p}
                            value={newAddress.street}
                            onChange={(e) => setNewAddress((a) => ({ ...a, street: e.target.value }))}
                            placeholder="146 Bagong Bayan 2"
                          />
                        )}
                      </Field>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Field label="Municipality / City" required>
                          {(p) => (
                            <Input
                              {...p}
                              value={newAddress.city}
                              onChange={(e) => setNewAddress((a) => ({ ...a, city: e.target.value }))}
                            />
                          )}
                        </Field>
                        <Field label="Province" required>
                          {(p) => (
                            <Input
                              {...p}
                              value={newAddress.province}
                              onChange={(e) => setNewAddress((a) => ({ ...a, province: e.target.value }))}
                            />
                          )}
                        </Field>
                        <Field label="Postal Code" required>
                          {(p) => (
                            <Input
                              {...p}
                              value={newAddress.postal_code}
                              onChange={(e) => setNewAddress((a) => ({ ...a, postal_code: e.target.value }))}
                            />
                          )}
                        </Field>
                      </div>
                      <Field label="Landmark / Delivery Notes" hint="Optional — helps our rider find your gate faster.">
                        {(p) => (
                          <Input
                            {...p}
                            value={newAddress.landmark}
                            onChange={(e) => setNewAddress((a) => ({ ...a, landmark: e.target.value }))}
                            placeholder="e.g., Green gate beside elementary school"
                          />
                        )}
                      </Field>
                      <AddressMapPickerField
                        required={deliveryPinRequired}
                        latitude={newAddress.latitude}
                        longitude={newAddress.longitude}
                        onChange={({ latitude, longitude }) =>
                          setNewAddress((a) => ({ ...a, latitude, longitude }))
                        }
                      />
                      <Button type="button" size="sm" loading={addressMutations.create.isPending} onClick={handleSaveAddress}>
                        Save Address
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Timing */}
              <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
                <div className="flex items-center gap-2">
                  <Clock className="size-5 text-brand-green-dark" aria-hidden />
                  <h2 className="font-display text-xl font-bold">2. Timing</h2>
                </div>
                {!openStatus.isOpen && (
                  <p className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                    The café is currently closed ({openStatus.detail}). Choose a scheduled time for when we're open.
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    ...(openStatus.isOpen ? [{ id: 'asap', label: 'ASAP (~15 min)' }] : []),
                    ...(openStatus.isOpen ? [{ id: '30min', label: 'In 30 min' }] : []),
                    ...(openStatus.isOpen ? [{ id: '1hour', label: 'In 1 hour' }] : []),
                    { id: 'tomorrow_morning', label: 'Next Morning (8–9 AM)' },
                    { id: 'custom', label: 'Pick a time' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPickupPreset(opt.id)}
                      className={cn(
                        'min-h-10 rounded-full border px-4 text-xs font-semibold transition-colors sm:text-sm',
                        pickupPreset === opt.id
                          ? 'border-brand-green-dark bg-brand-green-dark text-white'
                          : 'border-ink-200 bg-ink-50 text-ink-700 hover:bg-leaf-50',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {pickupPreset === 'custom' && (
                  <div className="mt-4 max-w-xs">
                    <Field label="Preferred Time (Today)">
                      {(p) => <Input {...p} type="time" value={customTime} onChange={(e) => setCustomTime(e.target.value)} />}
                    </Field>
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
                <h2 className="font-display text-xl font-bold">3. Payment Method</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border p-4 text-left transition-all',
                      paymentMethod === 'cash'
                        ? 'border-brand-green-dark bg-leaf-50 ring-2 ring-brand-green-dark/20'
                        : 'border-ink-200 hover:border-brand-green-dark',
                    )}
                  >
                    <Banknote className="size-5 shrink-0 text-brand-green-dark" aria-hidden />
                    <div>
                      <p className="font-semibold">Cash</p>
                      <p className="text-xs text-ink-500">Pay at counter or on delivery</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('gcash')}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border p-4 text-left transition-all',
                      paymentMethod === 'gcash'
                        ? 'border-brand-green-dark bg-leaf-50 ring-2 ring-brand-green-dark/20'
                        : 'border-ink-200 hover:border-brand-green-dark',
                    )}
                  >
                    <Smartphone className="size-5 shrink-0 text-brand-green-dark" aria-hidden />
                    <div>
                      <p className="font-semibold">GCash</p>
                      <p className="text-xs text-ink-500">Enter your GCash reference</p>
                    </div>
                  </button>
                </div>

                {paymentMethod === 'gcash' && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">Send GCash to</p>
                        <p className="font-mono text-base font-bold text-brand-black">{gcashNumber}</p>
                        <p className="text-xs font-semibold text-sky-900">Account Name: {gcashAccountName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyGcash()}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        {copiedGcash ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        {copiedGcash ? 'Copied' : 'Copy #'}
                      </button>
                    </div>
                    <Field label="GCash Reference Number" required>
                      {(p) => (
                        <Input
                          {...p}
                          value={gcashRef}
                          onChange={(e) => setGcashRef(e.target.value)}
                          placeholder="e.g. 1234567890123"
                          maxLength={100}
                        />
                      )}
                    </Field>
                  </div>
                )}

                <div className="mt-5">
                  <Field label="Order Notes" hint="Optional gate code, landmark in Bongabong, or preparation notes">
                    {(p) => (
                      <Textarea
                        {...p}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        maxLength={1000}
                        placeholder="Landmarks or extra requests..."
                        className="min-h-24"
                      />
                    )}
                  </Field>
                </div>
              </div>
            </div>

            {/* Desktop Order Summary */}
            <div className="hidden lg:col-span-5 lg:block">
              <div className="sticky top-[calc(7rem+var(--maintenance-banner-height,0px))] rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold">Order Summary</h2>
                  <span className="rounded-full bg-leaf-50 px-2.5 py-0.5 text-xs font-bold text-brand-green-dark tabular-nums">
                    {itemCount} {itemCount === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <ul className="mt-5 divide-y divide-ink-100">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-3">
                      <div className="size-12 shrink-0 overflow-hidden rounded-xl">
                        <SmartImage src={assetUrl(item.product?.image_url)} alt={item.product?.name ?? ''} className="h-full w-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-brand-black">
                          {item.quantity}× {item.product?.name}
                        </p>
                        {(() => {
                          const chips = formatModifierChips(item.customizations);
                          return chips.length > 0 ? (
                            <p className="truncate text-[11px] font-medium text-ink-600">
                              {chips.join(' · ')}
                            </p>
                          ) : null;
                        })()}
                        {(() => {
                          const combo = extractComboDetails(item.customizations);
                          return combo ? (
                            <p className="truncate text-xs font-medium text-brand-green-dark">
                              Combo: {formatComboBadgeText(combo)}
                            </p>
                          ) : null;
                        })()}
                        {item.special_instructions && (
                          <p className="truncate text-xs text-ink-500">{item.special_instructions}</p>
                        )}
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatPrice(item.unit_price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-sm">
                  <div className="flex justify-between text-ink-500">
                    <dt>Subtotal</dt>
                    <dd className="tabular-nums">{formatPrice(cart.subtotal)}</dd>
                  </div>
                  {vipDiscountAmount > 0 && (
                    <div className="flex items-center justify-between text-brand-green-dark">
                      <dt className="inline-flex items-center gap-1 font-semibold">
                        <Crown className="size-3.5 text-[#b88b2e]" aria-hidden />
                        Arbiter Pass ({vipDiscountPercent}%)
                      </dt>
                      <dd className="font-semibold tabular-nums">-{formatPrice(vipDiscountAmount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between text-ink-500">
                    <dt>Delivery Fee</dt>
                    <dd className="tabular-nums">{deliveryFee > 0 ? formatPrice(deliveryFee) : 'Free'}</dd>
                  </div>
                  <div className="flex justify-between border-t border-ink-100 pt-3 text-lg font-bold text-brand-black">
                    <dt>Total</dt>
                    <dd className="text-brand-green-dark tabular-nums">{formatPrice(total)}</dd>
                  </div>
                </dl>

                <Button type="submit" size="lg" loading={submitting} disabled={!onlineOrderingEnabled} className="mt-6 w-full">
                  {onlineOrderingEnabled ? (
                    <>
                      Place Order · {formatPrice(total)} <ArrowRight className="size-4" aria-hidden />
                    </>
                  ) : (
                    'Online Ordering Paused'
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Sticky Mobile Place Order Bar */}
      <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-ink-100 bg-white/95 px-4 py-3 shadow-lift backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-500">
              {itemCount} {itemCount === 1 ? 'item' : 'items'} · {orderType}
            </p>
            <p className="font-display text-lg font-bold text-brand-green-dark tabular-nums">
              {formatPrice(total)}
            </p>
          </div>
          <Button
            type="submit"
            form="checkout-form"
            size="md"
            loading={submitting}
            disabled={!onlineOrderingEnabled}
            className="ml-auto shrink-0"
          >
            {onlineOrderingEnabled ? (
              <>
                Place Order <ArrowRight className="size-4" aria-hidden />
              </>
            ) : (
              'Paused'
            )}
          </Button>
        </div>
      </div>
    </>
  );
}
