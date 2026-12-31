import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowRight, CheckCircle2, Minus, Plus, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { useContactInfo } from '@/lib/queries';
import {
  DEFAULT_COMBO_SET_CONFIG,
  buildComboCustomization,
  extractComboDetails,
  formatComboBadgeText,
  isComboEligibleProduct,
} from '@/lib/comboSet';
import { formatModifierChips, stripComboKeys } from '@/lib/productCustomizations';
import { Button, ButtonLink } from '@/components/ui/Button';
import { SmartImage } from '@/components/ui/primitives';
import { DEFAULT_CONTACT } from '@/config/brand';
import { assetUrl } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';

export function CartDrawer() {
  const {
    cart,
    isOpen,
    closeDrawer,
    updateQuantity,
    updateItemCustomizations,
    removeItem,
    clearCart,
    lastAddedName,
    cartError,
    clearCartError,
  } = useCart();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const comboCfg = contact.combo_set ?? DEFAULT_COMBO_SET_CONFIG;
  const [editingComboItemId, setEditingComboItemId] = useState<number | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeDrawer]);

  const handleCheckout = () => {
    closeDrawer();
    if (isAuthenticated) navigate('/checkout');
    else openAuthModal('login', '/checkout');
  };

  return (
    <>
      <AnimatePresence>
        {!isOpen && cartError && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="alert"
            className="fixed right-3 bottom-16 z-40 flex max-w-sm items-center gap-2 rounded-full bg-red-600 px-3.5 py-2 text-xs font-medium text-white shadow-lift sm:right-4 sm:px-4 sm:py-2.5 sm:text-sm lg:bottom-6"
          >
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{cartError}</span>
            <button
              type="button"
              onClick={clearCartError}
              aria-label="Dismiss error"
              className="rounded-full p-0.5 text-white/80 hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
        {!isOpen && !cartError && lastAddedName && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            className="fixed right-3 bottom-16 z-40 flex items-center gap-2 rounded-full bg-brand-black px-3.5 py-2 text-xs font-medium text-white shadow-lift sm:right-4 sm:px-4 sm:py-2.5 sm:text-sm lg:bottom-6"
          >
            <CheckCircle2 className="size-4 text-brand-green" aria-hidden />
            <span>Added {lastAddedName}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDrawer}
              className="fixed inset-0 bg-brand-black/50 backdrop-blur-xs"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3 sm:px-5 sm:py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 items-center justify-center rounded-full bg-leaf-50 text-brand-green-dark sm:size-10">
                    <ShoppingBag className="size-4.5 sm:size-5" aria-hidden />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold sm:text-xl">Your Cart</h2>
                    <p className="text-xs text-ink-500">
                      {cart.total_items} {cart.total_items === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close cart"
                  className="flex size-11 items-center justify-center rounded-full text-ink-700 hover:bg-ink-100"
                >
                  <X className="size-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
                {cartError && (
                  <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
                    <span className="flex items-center gap-2">
                      <AlertCircle className="size-4 shrink-0" aria-hidden />
                      <span>{cartError}</span>
                    </span>
                    <button type="button" onClick={clearCartError} aria-label="Dismiss error" className="rounded-full p-1 hover:bg-red-100">
                      <X className="size-4" />
                    </button>
                  </div>
                )}
                {cart.items.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <div className="flex size-16 items-center justify-center rounded-3xl bg-leaf-50 text-brand-green-dark">
                      <ShoppingBag className="size-8" aria-hidden />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold">Your cart is empty</h3>
                    <p className="mt-1.5 max-w-xs text-sm text-ink-500">
                      Explore our espresso bar, cold brews, and pastries to start your order.
                    </p>
                    <ButtonLink to="/menu" className="mt-6" onClick={closeDrawer}>
                      Browse Menu
                    </ButtonLink>
                  </div>
                ) : (
                  <ul className="space-y-2.5 sm:space-y-4">
                    {cart.items.map((item) => {
                      const combo = extractComboDetails(item.customizations);
                      const canCombo = Boolean(item.product && isComboEligibleProduct(item.product, comboCfg));
                      const isEditingCombo = editingComboItemId === item.id;

                      return (
                      <li
                        key={item.id}
                        className="rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:p-3"
                      >
                        <div className="flex gap-2.5 sm:gap-3.5">
                        <Link
                          to={`/menu/${item.product_id}`}
                          onClick={closeDrawer}
                          className="size-14 shrink-0 overflow-hidden rounded-xl sm:size-20"
                        >
                          <SmartImage
                            src={assetUrl(item.product?.image_url)}
                            alt={item.product?.name ?? 'Menu item'}
                            className="h-full w-full"
                          />
                        </Link>

                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              to={`/menu/${item.product_id}`}
                              onClick={closeDrawer}
                              className="truncate font-display text-base font-bold text-brand-black hover:text-brand-green-dark"
                            >
                              {item.product?.name}
                            </Link>
                            <button
                              type="button"
                              onClick={() => void removeItem(item.id)}
                              aria-label={`Remove ${item.product?.name}`}
                              className="rounded-full p-1 text-ink-300 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>

                          {(() => {
                            const modChips = formatModifierChips(item.customizations);
                            return modChips.length > 0 ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {modChips.map((chip) => (
                                  <span
                                    key={chip}
                                    className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-700"
                                  >
                                    {chip}
                                  </span>
                                ))}
                              </div>
                            ) : null;
                          })()}

                          {combo && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-semibold text-brand-green-dark ring-1 ring-brand-green/20">
                                <Sparkles className="size-3" aria-hidden />
                                {formatComboBadgeText(combo)}
                              </span>
                              {canCombo && (
                                <button
                                  type="button"
                                  onClick={() => setEditingComboItemId(isEditingCombo ? null : item.id)}
                                  className="text-[11px] font-semibold text-ink-500 underline hover:text-brand-green-dark"
                                >
                                  {isEditingCombo ? 'Done' : 'Change'}
                                </button>
                              )}
                            </div>
                          )}

                          {!combo && canCombo && (
                            <button
                              type="button"
                              onClick={() => setEditingComboItemId(isEditingCombo ? null : item.id)}
                              className="mt-1 inline-flex w-fit items-center gap-1 rounded-full border border-brand-green/30 bg-leaf-50/70 px-2 py-0.5 text-[11px] font-semibold text-brand-green-dark hover:bg-leaf-100"
                            >
                              <Sparkles className="size-3" aria-hidden />
                              {isEditingCombo
                                ? 'Close Combo Picker'
                                : `Upgrade to Combo (+${formatPrice(comboCfg.addon_price)})`}
                            </button>
                          )}

                          {item.special_instructions && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-ink-500">
                              Note: {item.special_instructions}
                            </p>
                          )}

                          <div className="mt-auto flex items-center justify-between pt-2">
                            <span className="font-semibold text-brand-green-dark">
                              {formatPrice(item.unit_price * item.quantity)}
                            </span>

                            <div className="flex items-center gap-1 rounded-full border border-ink-200 bg-ink-50 p-0.5">
                              <button
                                type="button"
                                onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                                aria-label="Decrease quantity"
                                className="flex size-8 items-center justify-center rounded-full text-brand-black hover:bg-white"
                              >
                                <Minus className="size-3.5" />
                              </button>
                              <span className="min-w-6 text-center text-sm font-semibold">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                                aria-label="Increase quantity"
                                className="flex size-8 items-center justify-center rounded-full text-brand-black hover:bg-white"
                              >
                                <Plus className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                        </div>

                        {isEditingCombo && canCombo && (
                          <div className="mt-2.5 border-t border-ink-100 pt-2.5">
                            <p className="mb-1.5 text-[11px] font-semibold text-ink-600">
                              Pick {comboCfg.drink_size_label} drink (includes {comboCfg.included_soup}):
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {comboCfg.drink_options.map((drink) => {
                                const selected = combo?.drinkId === drink.id;
                                return (
                                  <button
                                    key={drink.id}
                                    type="button"
                                    onClick={() => {
                                      const baseCust = stripComboKeys(item.customizations);
                                      const cust = {
                                        ...baseCust,
                                        ...buildComboCustomization(comboCfg, drink, item.special_instructions),
                                      };
                                      void updateItemCustomizations(item.id, item.quantity, cust);
                                      setEditingComboItemId(null);
                                    }}
                                    className={cn(
                                      'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                                      selected
                                        ? 'border-brand-green-dark bg-brand-green-dark text-white'
                                        : 'border-ink-200 bg-ink-50 text-ink-700 hover:border-brand-green',
                                    )}
                                  >
                                    {drink.name}
                                  </button>
                                );
                              })}
                              {(() => {
                            const modChips = formatModifierChips(item.customizations);
                            return modChips.length > 0 ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {modChips.map((chip) => (
                                  <span
                                    key={chip}
                                    className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-700"
                                  >
                                    {chip}
                                  </span>
                                ))}
                              </div>
                            ) : null;
                          })()}

                          {combo && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const baseCust = stripComboKeys(item.customizations);
                                    const nextCust = Object.keys(baseCust).length > 0
                                      ? baseCust
                                      : item.special_instructions
                                        ? { special_instructions: item.special_instructions }
                                        : null;
                                    void updateItemCustomizations(item.id, item.quantity, nextCust);
                                    setEditingComboItemId(null);
                                  }}
                                  className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                                >
                                  Remove Combo
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {cart.items.length > 0 && (
                <div className="pb-safe border-t border-ink-100 bg-ink-50 p-3.5 sm:p-5">
                  <div className="flex items-center justify-between text-sm text-ink-500">
                    <span>Subtotal</span>
                    <span className="text-lg font-bold text-brand-black">{formatPrice(cart.subtotal)}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    Dine-in & take-out are free; Bongabong delivery adds ₱50 at checkout.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <Button size="lg" className="w-full" onClick={handleCheckout}>
                      {isAuthenticated ? 'Proceed to Checkout' : 'Sign In to Checkout'}{' '}
                      <ArrowRight className="size-4" aria-hidden />
                    </Button>
                    <button
                      type="button"
                      onClick={() => void clearCart()}
                      className="min-h-10 text-xs font-semibold text-ink-500 hover:text-red-600"
                    >
                      Clear Cart
                    </button>
                  </div>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
