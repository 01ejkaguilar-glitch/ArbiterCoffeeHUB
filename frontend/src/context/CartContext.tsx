import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteData, errorMessage, getData, postData, putData } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { buildItemLineKey, computeCustomizedUnitPrice } from '@/lib/productCustomizations';
import type { CartData, CartItem, Product } from '@/types/api';

const GUEST_CART_KEY = 'arbiter.guest_cart';

function readGuestItems(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

function writeGuestItems(items: CartItem[]) {
  try {
    if (items.length === 0) localStorage.removeItem(GUEST_CART_KEY);
    else localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function computeCart(items: CartItem[]): CartData {
  const subtotal = items.reduce((sum, item) => sum + Number(item.unit_price) * item.quantity, 0);
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    items,
    subtotal: Math.round(subtotal * 100) / 100,
    total_items: totalItems,
    total_amount: Math.round(subtotal * 100) / 100,
  };
}

interface CartContextValue {
  cart: CartData;
  isLoading: boolean;
  isOpen: boolean;
  lastAddedName: string | null;
  cartError: string | null;
  clearCartError: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (
    product: Product,
    quantity?: number,
    specialInstructions?: string,
    customizations?: Record<string, unknown> | null,
  ) => Promise<boolean>;
  updateQuantity: (itemId: number, quantity: number) => Promise<void>;
  updateItemCustomizations: (
    itemId: number,
    quantity: number,
    customizations: Record<string, unknown> | null,
  ) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [guestItems, setGuestItems] = useState<CartItem[]>(() => readGuestItems());
  const [isOpen, setIsOpen] = useState(false);
  const [lastAddedName, setLastAddedName] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);
  const mergingRef = useRef(false);

  const serverCart = useQuery({
    queryKey: ['cart'],
    queryFn: () => getData<CartData>('/cart'),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  // Merge any guest cart items into the authenticated server cart once on sign-in
  useEffect(() => {
    if (!isAuthenticated || mergingRef.current) return;
    const pending = readGuestItems();
    if (pending.length === 0) return;

    mergingRef.current = true;
    (async () => {
      try {
        for (const item of pending) {
          const mergedCustomizations: Record<string, unknown> = {
            ...(item.customizations ?? {}),
            ...(item.special_instructions ? { special_instructions: item.special_instructions } : {}),
          };
          await postData('/cart/items', {
            product_id: item.product_id,
            quantity: item.quantity,
            ...(Object.keys(mergedCustomizations).length > 0 ? { customizations: mergedCustomizations } : {}),
          });
        }
        writeGuestItems([]);
        setGuestItems([]);
        await queryClient.invalidateQueries({ queryKey: ['cart'] });
      } catch {
        // Keep guest items if merge failed offline
      } finally {
        mergingRef.current = false;
      }
    })();
  }, [isAuthenticated, queryClient]);

  const clearCartError = useCallback(() => {
    setCartError(null);
  }, []);

  const showError = useCallback((message: string) => {
    setCartError(message);
    window.setTimeout(() => {
      setCartError((curr) => (curr === message ? null : curr));
    }, 3500);
  }, []);

  const handleCartMutationError = useCallback(
    (err: unknown) => {
      showError(errorMessage(err));
      if (err instanceof AxiosError && (err.response?.status === 400 || err.response?.status === 422)) {
        void queryClient.invalidateQueries({ queryKey: ['products'] });
        void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
        void queryClient.invalidateQueries({ queryKey: ['cart'] });
      }
    },
    [queryClient, showError],
  );

  const showToast = useCallback((name: string) => {
    setLastAddedName(name);
    window.setTimeout(() => {
      setLastAddedName((curr) => (curr === name ? null : curr));
    }, 2200);
  }, []);

  const addItem = useCallback(
    async (
      product: Product,
      quantity = 1,
      specialInstructions?: string,
      customizations?: Record<string, unknown> | null,
    ): Promise<boolean> => {
      const cleanNote = specialInstructions?.trim() || undefined;
      const mergedCust: Record<string, unknown> = {
        ...(customizations ?? {}),
        ...(cleanNote ? { special_instructions: cleanNote } : {}),
      };
      const hasCust = Object.keys(mergedCust).length > 0;
      const payloadCust = hasCust ? mergedCust : null;

      setCartError(null);
      if (isAuthenticated) {
        try {
          const res = await postData<CartData>('/cart/items', {
            product_id: product.id,
            quantity,
            ...(payloadCust ? { customizations: payloadCust } : {}),
          });
          queryClient.setQueryData(['cart'], res.data);
          showToast(product.name);
          return true;
        } catch (err) {
          handleCartMutationError(err);
          return false;
        }
      } else {
        setGuestItems((prev) => {
          const incomingKey = buildItemLineKey(product.id, payloadCust);
          const existing = prev.find((i) => buildItemLineKey(i.product_id, i.customizations) === incomingKey);
          const unitPrice = computeCustomizedUnitPrice(product, payloadCust);
          const next = existing
            ? prev.map((i) =>
                buildItemLineKey(i.product_id, i.customizations) === incomingKey
                  ? {
                      ...i,
                      quantity: i.quantity + quantity,
                      unit_price: unitPrice,
                      special_instructions: cleanNote ?? i.special_instructions,
                      customizations: payloadCust ?? i.customizations,
                    }
                  : i,
              )
            : [
                ...prev,
                {
                  id: -Date.now() - Math.floor(Math.random() * 1000),
                  product_id: product.id,
                  quantity,
                  unit_price: unitPrice,
                  special_instructions: cleanNote ?? null,
                  customizations: payloadCust,
                  product,
                },
              ];
          writeGuestItems(next);
          return next;
        });
        showToast(product.name);
        return true;
      }
    },
    [handleCartMutationError, isAuthenticated, queryClient, showToast],
  );

  const updateItemCustomizations = useCallback(
    async (itemId: number, quantity: number, customizations: Record<string, unknown> | null) => {
      setCartError(null);
      if (isAuthenticated) {
        try {
          const res = await putData<CartData>(`/cart/items/${itemId}`, {
            quantity,
            customizations: customizations ?? {},
          });
          queryClient.setQueryData(['cart'], res.data);
        } catch (err) {
          handleCartMutationError(err);
        }
      } else {
        setGuestItems((prev) => {
          const next = prev.map((i) => {
            if (i.id !== itemId) return i;
            const unitPrice = computeCustomizedUnitPrice(i.product, customizations);
            const note =
              customizations && typeof customizations.special_instructions === 'string'
                ? customizations.special_instructions
                : null;
            return {
              ...i,
              quantity,
              unit_price: unitPrice,
              customizations,
              special_instructions: note,
            };
          });
          writeGuestItems(next);
          return next;
        });
      }
    },
    [handleCartMutationError, isAuthenticated, queryClient],
  );

  const updateQuantity = useCallback(
    async (itemId: number, quantity: number) => {
      setCartError(null);
      if (quantity <= 0) {
        if (isAuthenticated) {
          try {
            const res = await deleteData<CartData>(`/cart/items/${itemId}`);
            queryClient.setQueryData(['cart'], res.data);
          } catch (err) {
            handleCartMutationError(err);
          }
        } else {
          setGuestItems((prev) => {
            const next = prev.filter((i) => i.id !== itemId);
            writeGuestItems(next);
            return next;
          });
        }
        return;
      }

      if (isAuthenticated) {
        try {
          const res = await putData<CartData>(`/cart/items/${itemId}`, { quantity });
          queryClient.setQueryData(['cart'], res.data);
        } catch (err) {
          handleCartMutationError(err);
        }
      } else {
        setGuestItems((prev) => {
          const next = prev.map((i) => (i.id === itemId ? { ...i, quantity } : i));
          writeGuestItems(next);
          return next;
        });
      }
    },
    [handleCartMutationError, isAuthenticated, queryClient],
  );

  const removeItem = useCallback(
    async (itemId: number) => {
      setCartError(null);
      if (isAuthenticated) {
        try {
          const res = await deleteData<CartData>(`/cart/items/${itemId}`);
          queryClient.setQueryData(['cart'], res.data);
        } catch (err) {
          handleCartMutationError(err);
        }
      } else {
        setGuestItems((prev) => {
          const next = prev.filter((i) => i.id !== itemId);
          writeGuestItems(next);
          return next;
        });
      }
    },
    [handleCartMutationError, isAuthenticated, queryClient],
  );

  const clearCart = useCallback(async () => {
    setCartError(null);
    if (isAuthenticated) {
      try {
        await postData('/cart/clear', {});
        queryClient.setQueryData(['cart'], computeCart([]));
      } catch (err) {
        handleCartMutationError(err);
      }
    } else {
      writeGuestItems([]);
      setGuestItems([]);
    }
  }, [handleCartMutationError, isAuthenticated, queryClient]);

  const cart = useMemo<CartData>(() => {
    if (isAuthenticated) {
      return serverCart.data ?? computeCart([]);
    }
    return computeCart(guestItems);
  }, [isAuthenticated, serverCart.data, guestItems]);

  return (
    <CartContext.Provider
      value={{
        cart,
        isLoading: isAuthenticated ? serverCart.isLoading : false,
        isOpen,
        lastAddedName,
        cartError,
        clearCartError,
        openDrawer: () => setIsOpen(true),
        closeDrawer: () => setIsOpen(false),
        addItem,
        updateQuantity,
        updateItemCustomizations,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
