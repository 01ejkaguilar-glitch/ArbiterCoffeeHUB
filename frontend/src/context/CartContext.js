/**
 * Cart Context
 * Manages shopping cart state across the application
 */

import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import apiService from '../services/api.service';
import { API_ENDPOINTS } from '../config/api';
import { useAuth } from './AuthContext';

const CartContext = createContext();

const normalizeCartItem = (item) => ({
  ...item,
  special_instructions: item.special_instructions || item.customizations?.special_instructions || '',
  customizations: item.customizations || (item.special_instructions ? { special_instructions: item.special_instructions } : null),
});

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(false);
  const { isAuthenticated } = useAuth();

  const fetchCart = useCallback(async () => {
    if (!isAuthenticated) return;

    try {
      setLoading(true);
      const response = await apiService.get(API_ENDPOINTS.CART.GET);
      if (response.success) {
        const normalized = response.data ? {
          ...response.data,
          items: Array.isArray(response.data.items) ? response.data.items.map(normalizeCartItem) : [],
        } : response.data;
        setCart(normalized);
      }
    } catch (error) {
      // Error fetching cart - handled gracefully
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  // Load cart from localStorage for guests, or fetch from API for authenticated users
  useEffect(() => {
    const loadLocalCart = () => {
      const localCart = localStorage.getItem('guestCart');
      if (localCart) {
        setCart(JSON.parse(localCart));
      } else {
        setCart({ items: [], subtotal: 0 });
      }
    };

    const mergeGuestCartThenFetch = async () => {
      try {
        const localCartRaw = localStorage.getItem('guestCart');
        if (localCartRaw) {
          const guestCart = JSON.parse(localCartRaw);
          if (guestCart.items && guestCart.items.length > 0) {
            // Merge guest items sequentially to avoid cart creation races
            for (const item of guestCart.items) {
              try {
                await apiService.post(API_ENDPOINTS.CART.ADD_ITEM, {
                  product_id: item.product_id,
                  quantity: item.quantity,
                  customizations: item.special_instructions ? { special_instructions: item.special_instructions } : undefined,
                });
              } catch {
                // Skip items that are no longer available
              }
            }
          }
          localStorage.removeItem('guestCart');
        }
      } catch (err) {
        localStorage.removeItem('guestCart');
      }
      await fetchCart();
    };

    if (isAuthenticated) {
      mergeGuestCartThenFetch();
    } else {
      loadLocalCart();
    }
  }, [isAuthenticated, fetchCart]);

  // Memoize cartCount from cart to avoid separate state
  const cartCount = useMemo(() => {
    if (cart && cart.items) {
      return cart.items.reduce((total, item) => total + item.quantity, 0);
    }
    return 0;
  }, [cart]);

  const saveLocalCart = (cartData) => {
    localStorage.setItem('guestCart', JSON.stringify(cartData));
  };

  const addToCart = useCallback(async (product, quantity = 1, specialInstructions = '') => {
    try {
      setLoading(true);

      if (isAuthenticated) {
        // Add to server cart
        const response = await apiService.post(API_ENDPOINTS.CART.ADD_ITEM, {
          product_id: product.id,
          quantity,
          customizations: specialInstructions ? { special_instructions: specialInstructions } : undefined,
        });

        if (response.success) {
          setCart(response.data ? {
            ...response.data,
            items: Array.isArray(response.data.items) ? response.data.items.map(normalizeCartItem) : [],
          } : response.data);
          return { success: true, message: 'Product added to cart' };
        }
      } else {
        // Add to local cart (deep copy to avoid state mutation)
        const baseCart = cart || { items: [], subtotal: 0 };
        const localCart = { ...baseCart, items: baseCart.items ? baseCart.items.map(i => ({ ...i })) : [] };
        const existingItem = localCart.items.find((item) => item.product_id === product.id);

        if (existingItem) {
          existingItem.quantity += quantity;
          if (specialInstructions) {
            existingItem.special_instructions = specialInstructions;
            existingItem.customizations = { ...(existingItem.customizations || {}), special_instructions: specialInstructions };
          }
        } else {
          localCart.items.push({
            id: Date.now(),
            product_id: product.id,
            product,
            quantity,
            unit_price: product.price,
              special_instructions: specialInstructions,
              customizations: specialInstructions ? { special_instructions: specialInstructions } : null,
          });
        }

        // Recalculate subtotal
        localCart.subtotal = localCart.items.reduce(
          (total, item) => total + item.unit_price * item.quantity,
          0
        );

        setCart(localCart);
        saveLocalCart(localCart);
        return { success: true, message: 'Product added to cart' };
      }
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Failed to add product to cart',
      };
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, cart]);

  const updateCartItem = useCallback(async (itemId, quantity) => {
    try {
      setLoading(true);

      if (isAuthenticated) {
        const response = await apiService.put(API_ENDPOINTS.CART.UPDATE_ITEM(itemId), {
          quantity,
        });

        if (response.success) {
          setCart(response.data ? {
            ...response.data,
            items: Array.isArray(response.data.items) ? response.data.items.map(normalizeCartItem) : [],
          } : response.data);
          return { success: true };
        }
      } else {
        // Deep copy to avoid state mutation
        const baseCart = cart || { items: [], subtotal: 0 };
        const localCart = { ...baseCart, items: baseCart.items ? baseCart.items.map(i => ({ ...i })) : [] };
        const item = localCart.items.find((item) => item.id === itemId);

        if (item) {
          item.quantity = quantity;

          // Recalculate subtotal
          localCart.subtotal = localCart.items.reduce(
            (total, item) => total + item.unit_price * item.quantity,
            0
          );

          setCart(localCart);
          saveLocalCart(localCart);
          return { success: true };
        }
      }
    } catch (error) {
      return { success: false };
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, cart]);

  const removeFromCart = useCallback(async (itemId) => {
    try {
      setLoading(true);

      if (isAuthenticated) {
        const response = await apiService.delete(API_ENDPOINTS.CART.REMOVE_ITEM(itemId));

        if (response.success) {
          setCart(response.data ? {
            ...response.data,
            items: Array.isArray(response.data.items) ? response.data.items.map(normalizeCartItem) : [],
          } : response.data);
          return { success: true };
        }
      } else {
        const baseCart = cart || { items: [], subtotal: 0 };
        const localCart = {
          ...baseCart,
          items: baseCart.items ? baseCart.items.filter((item) => item.id !== itemId) : [],
        };

        // Recalculate subtotal
        localCart.subtotal = localCart.items.reduce(
          (total, item) => total + item.unit_price * item.quantity,
          0
        );

        setCart(localCart);
        saveLocalCart(localCart);
        return { success: true };
      }
    } catch (error) {
      return { success: false };
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, cart]);

  const clearCart = useCallback(async () => {
    try {
      setLoading(true);

      if (isAuthenticated) {
        await apiService.post(API_ENDPOINTS.CART.CLEAR);
      }

      setCart({ items: [], subtotal: 0 });
      localStorage.removeItem('guestCart');
      return { success: true };
    } catch (error) {
      return { success: false };
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const value = useMemo(() => ({
    cart,
    cartCount,
    loading,
    addToCart,
    updateCartItem,
    removeFromCart,
    clearCart,
    fetchCart,
  }), [cart, cartCount, loading, addToCart, updateCartItem, removeFromCart, clearCart, fetchCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export default CartContext;
