import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, AlertTriangle, Bike, Banknote, Clock, MapPin, Plus, ShoppingBag, Smartphone, Store } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { useOpenStatus } from '@/components/OpenStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState, SmartImage } from '@/components/ui/primitives';
import { useCart } from '@/context/CartContext';
import { useAddressMutations, useAddresses } from '@/lib/customerQueries';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { assetUrl, errorMessage, postData, validationErrors } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';
import type { Order, OrderType, PaymentMethod } from '@/types/api';

const ORDER_TYPES: Array<{ value: OrderType; label: string; desc: string; Icon: typeof Store }> = [
  { value: 'dine-in', label: 'Dine-in', desc: 'Enjoy at the café', Icon: Store },
  { value: 'take-out', label: 'Take-out', desc: 'Pick up at counter', Icon: ShoppingBag },
  { value: 'delivery', label: 'Delivery', desc: '+₱50 in Bongabong', Icon: Bike },
];

export default function CheckoutPage() {
  const { cart, clearCart } = useCart();
  const openStatus = useOpenStatus();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: addresses = [], isLoading: loadingAddresses } = useAddresses();
  const addressMutations = useAddressMutations();
  const { data: platformStatus } = usePublicPlatformStatus();
  const onlineOrderingEnabled = platformStatus?.switches.online_ordering_enabled ?? true;
  const deliveryEnabled = platformStatus?.switches.delivery_enabled ?? true;

  const [orderType, setOrderType] = useState<OrderType>('take-out');
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddress, setNewAddress] = useState({
    type: 'home' as 'home' | 'work' | 'other',
    street: '',
    city: 'Bongabong',
    province: 'Oriental Mindoro',
    postal_code: '5211',
  });
  const [addressError, setAddressError] = useState<string | null>(null);

  const [pickupPreset, setPickupPreset] = useState<string>(() => (openStatus.isOpen ? 'asap' : 'tomorrow_morning'));
  const [customTime, setCustomTime] = useState('09:30');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [gcashRef, setGcashRef] = useState('');
  const [notes, setNotes] = useState('');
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

  const deliveryFee = orderType === 'delivery' ? 50 : 0;
  const total = cart.subtotal + deliveryFee;

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressError(null);
    if (!newAddress.street.trim()) {
      setAddressError('Street / Barangay is required.');
      return;
    }
    try {
      const res = await addressMutations.create.mutateAsync({ ...newAddress, is_default: addresses.length === 0 });
      setSelectedAddressId(res.data.id);
      setShowNewAddress(false);
      setNewAddress((prev) => ({ ...prev, street: '' }));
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
      <PageHero eyebrow="Order Online" title="Checkout" description="Confirm how you'd like your order prepared and paid." />

      <section className="section">
        <div className="container-page">
          <form onSubmit={handlePlaceOrder} className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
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
                <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* Order Type */}
              <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
                <h2 className="font-display text-xl font-bold">1. How would you like your order?</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {ORDER_TYPES.map(({ value, label, desc, Icon }) => {
                    const disabled = value === 'delivery' && !deliveryEnabled;
                    const active = orderType === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={disabled}
                        onClick={() => setOrderType(value)}
                        className={cn(
                          'flex flex-col items-start rounded-2xl border p-4 text-left transition-all',
                          disabled && 'cursor-not-allowed opacity-55',
                          active
                            ? 'border-brand-green-dark bg-leaf-50 ring-2 ring-brand-green-dark/20'
                            : 'border-ink-200 hover:border-brand-green-dark',
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <Icon className={cn('size-5', active ? 'text-brand-green-dark' : 'text-ink-500')} aria-hidden />
                          {disabled && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              Paused
                            </span>
                          )}
                        </div>
                        <span className="mt-2.5 font-semibold text-brand-black">{label}</span>
                        <span className="text-xs text-ink-500">{disabled ? 'Temporarily unavailable' : desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Delivery Address */}
              {orderType === 'delivery' && (
                <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
                  <div className="flex items-center justify-between gap-3">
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
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
                                {addr.type} {addr.is_default && '· Default'}
                              </p>
                              <p className="mt-0.5 font-medium text-brand-black">
                                {addr.street}, {addr.city}, {addr.postal_code} {addr.province}
                              </p>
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
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Label">
                          {(p) => (
                            <Select
                              {...p}
                              value={newAddress.type}
                              onChange={(e) => setNewAddress((a) => ({ ...a, type: e.target.value as 'home' | 'work' | 'other' }))}
                            >
                              <option value="home">Home</option>
                              <option value="work">Work</option>
                              <option value="other">Other</option>
                            </Select>
                          )}
                        </Field>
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
                      </div>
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
                      <Button type="button" size="sm" loading={addressMutations.create.isPending} onClick={handleSaveAddress}>
                        Save Address
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Timing */}
              <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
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
                        'min-h-10 rounded-full px-4 text-sm font-semibold transition-colors',
                        pickupPreset === opt.id
                          ? 'bg-brand-green-dark text-white'
                          : 'bg-ink-50 text-ink-700 hover:bg-leaf-50',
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
              <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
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
                    <Banknote className="size-5 text-brand-green-dark" aria-hidden />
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
                    <Smartphone className="size-5 text-brand-green-dark" aria-hidden />
                    <div>
                      <p className="font-semibold">GCash</p>
                      <p className="text-xs text-ink-500">Enter your GCash reference</p>
                    </div>
                  </button>
                </div>

                {paymentMethod === 'gcash' && (
                  <div className="mt-4">
                    <Field label="GCash Reference Number" required hint="Send payment to 0977 278 8903 and enter the reference number.">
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

            {/* Order Summary */}
            <div className="lg:col-span-5">
              <div className="sticky top-28 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
                <h2 className="font-display text-2xl font-bold">Order Summary</h2>
                <ul className="mt-5 divide-y divide-ink-100">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-3">
                      <div className="size-12 shrink-0 overflow-hidden rounded-xl">
                        <SmartImage src={assetUrl(item.product?.image_url)} alt={item.product?.name ?? ''} className="h-full w-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-brand-black">
                          {item.quantity}× {item.product?.name}
                        </p>
                        {item.special_instructions && (
                          <p className="truncate text-xs text-ink-500">{item.special_instructions}</p>
                        )}
                      </div>
                      <span className="font-semibold">{formatPrice(item.unit_price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-sm">
                  <div className="flex justify-between text-ink-500">
                    <dt>Subtotal</dt>
                    <dd>{formatPrice(cart.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between text-ink-500">
                    <dt>Delivery Fee</dt>
                    <dd>{deliveryFee > 0 ? formatPrice(deliveryFee) : 'Free'}</dd>
                  </div>
                  <div className="flex justify-between border-t border-ink-100 pt-3 text-lg font-bold text-brand-black">
                    <dt>Total</dt>
                    <dd className="text-brand-green-dark">{formatPrice(total)}</dd>
                  </div>
                </dl>

                <Button type="submit" size="lg" loading={submitting} disabled={!onlineOrderingEnabled} className="mt-6 w-full">
                  {onlineOrderingEnabled ? (
                    <>Place Order · {formatPrice(total)} <ArrowRight className="size-4" aria-hidden /></>
                  ) : (
                    'Online Ordering Paused'
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
