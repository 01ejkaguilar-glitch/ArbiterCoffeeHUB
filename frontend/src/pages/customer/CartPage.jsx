import React from 'react';
import {
  ResponsiveRow,
  ResponsiveCol,
  ResponsiveCard,
  ResponsiveButton,
  ResponsiveTable
} from '../../components/responsive';
import { Link } from 'react-router-dom';
import PageShell from '../../components/layout/PageShell';
import PullToRefresh from '../../components/mobile/PullToRefresh';
import { FaTrash, FaMinus, FaPlus, FaShoppingCart } from 'react-icons/fa';
import { useCart } from '../../context/CartContext';
import { resolveMediaUrl } from '../../config/api';
import './CartPage.css';

const PLACEHOLDER_IMG = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODAiIGhlaWdodD0iODAiIHZpZXdCb3g9IjAgMCA4MCA4MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjgwIiBoZWlnaHQ9IjgwIiBmaWxsPSIjZGRkIi8+Cjx0ZXh0IHg9IjQwIiB5PSI0MCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zNWVtIiBmaWxsPSIjOTk5IiBmb250LXNpemU9IjEwIj5Db2ZmZWU8L3RleHQ+Cjxzdmc+';

const CartPage = () => {
  const { cart, cartCount, loading, updateCartItem, removeFromCart, fetchCart } = useCart();
  const items = cart?.items || [];
  const hasItems = items.length > 0;
  const subtotal = parseFloat(cart?.subtotal || 0);
  const deliveryFee = hasItems ? 50 : 0;
  const total = subtotal + deliveryFee;

  const handleQuantityChange = (item, delta) => {
    const nextQty = (item.quantity || 1) + delta;
    if (nextQty <= 0) {
      removeFromCart(item.id);
    } else {
      updateCartItem(item.id, nextQty);
    }
  };

  const getItemNote = (item) => item.special_instructions || item.customizations?.special_instructions || '';

  const reloadCart = () => {
    if (fetchCart) fetchCart();
  };

  return (
    <PageShell title="Shopping Cart" subtitle={`${cartCount} ${cartCount === 1 ? 'item' : 'items'} in cart`}>
      <PullToRefresh onRefresh={reloadCart}>
        <ResponsiveRow>
          <ResponsiveCol lg={8}>
            <ResponsiveCard className="shadow-sm mb-4">
              <ResponsiveCard.Body>
                {!hasItems ? (
                  <div className="text-center py-5">
                    <FaShoppingCart size={40} className="text-muted mb-3" />
                    <h5>Your cart is empty</h5>
                    <p className="text-muted mb-3">Looks like you haven&apos;t added any coffee or treats yet.</p>
                    <ResponsiveButton as={Link} to="/products" variant="primary" size="md">
                      Browse Menu
                    </ResponsiveButton>
                  </div>
                ) : (
                  <>
                    {/* Desktop & Tablet Table */}
                    <div className="d-none d-md-block">
                      <ResponsiveTable aria-label="Shopping cart items">
                        <caption className="visually-hidden">Your shopping cart with {cartCount} items</caption>
                        <thead>
                          <tr>
                            <th scope="col">Product</th>
                            <th scope="col">Price</th>
                            <th scope="col">Quantity</th>
                            <th scope="col">Total</th>
                            <th scope="col"><span className="visually-hidden">Actions</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((item) => {
                            const unitPrice = parseFloat(item.unit_price ?? item.product?.price ?? 0);
                            const lineTotal = unitPrice * (item.quantity || 1);
                            return (
                              <tr key={item.id}>
                                <td>
                                  <div className="d-flex align-items-center">
                                    <img
                                      src={item.product?.image_url ? resolveMediaUrl(item.product.image_url) : PLACEHOLDER_IMG}
                                      alt={item.product?.name || 'Product'}
                                      width="72"
                                      height="72"
                                      className="me-3 rounded"
                                      loading="lazy"
                                      style={{ objectFit: 'cover' }}
                                    />
                                    <div>
                                      <h6 className="mb-0">{item.product?.name || 'Product'}</h6>
                                      {getItemNote(item) && (
                                        <small className="text-muted">
                                          Note: {getItemNote(item)}
                                        </small>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="align-middle">
                                  ₱{unitPrice.toFixed(2)}
                                </td>
                                <td className="align-middle">
                                  <div className="d-inline-flex align-items-center gap-2">
                                    <ResponsiveButton
                                      variant="outline-secondary"
                                      size="sm"
                                      disabled={loading}
                                      onClick={() => handleQuantityChange(item, -1)}
                                      aria-label={`Decrease quantity of ${item.product?.name || 'item'}`}
                                    >
                                      <FaMinus size={10} />
                                    </ResponsiveButton>
                                    <span className="fw-semibold px-1">{item.quantity}</span>
                                    <ResponsiveButton
                                      variant="outline-secondary"
                                      size="sm"
                                      disabled={loading}
                                      onClick={() => handleQuantityChange(item, 1)}
                                      aria-label={`Increase quantity of ${item.product?.name || 'item'}`}
                                    >
                                      <FaPlus size={10} />
                                    </ResponsiveButton>
                                  </div>
                                </td>
                                <td className="align-middle fw-bold">
                                  <data value={lineTotal.toFixed(2)} aria-label={`Total: ${lineTotal.toFixed(2)} pesos`}>
                                    ₱{lineTotal.toFixed(2)}
                                  </data>
                                </td>
                                <td className="align-middle">
                                  <ResponsiveButton
                                    variant="danger"
                                    size="sm"
                                    disabled={loading}
                                    onClick={() => removeFromCart(item.id)}
                                    aria-label={`Remove ${item.product?.name || 'item'} from cart`}
                                  >
                                    <FaTrash aria-hidden="true" />
                                  </ResponsiveButton>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </ResponsiveTable>
                    </div>

                    {/* Mobile Stacked Item Cards (<768px) */}
                    <div className="d-md-none d-flex flex-column gap-3">
                      {items.map((item) => {
                        const unitPrice = parseFloat(item.unit_price ?? item.product?.price ?? 0);
                        const lineTotal = unitPrice * (item.quantity || 1);
                        return (
                          <div
                            key={item.id}
                            className="p-3 rounded-3 border bg-white"
                            style={{ borderColor: 'var(--color-border-light)' }}
                          >
                            <div className="d-flex gap-3 align-items-start">
                              <img
                                src={item.product?.image_url ? resolveMediaUrl(item.product.image_url) : PLACEHOLDER_IMG}
                                alt={item.product?.name || 'Product'}
                                width="72"
                                height="72"
                                className="rounded flex-shrink-0"
                                loading="lazy"
                                style={{ objectFit: 'cover' }}
                              />
                              <div className="flex-grow-1 min-w-0">
                                <h6 className="mb-1 fw-bold">{item.product?.name || 'Product'}</h6>
                                <div className="text-muted small mb-1">₱{unitPrice.toFixed(2)} each</div>
                                {getItemNote(item) && (
                                  <div className="text-muted small">Note: {getItemNote(item)}</div>
                                )}
                              </div>
                              <ResponsiveButton
                                variant="outline-danger"
                                size="sm"
                                disabled={loading}
                                onClick={() => removeFromCart(item.id)}
                                aria-label={`Remove ${item.product?.name || 'item'} from cart`}
                                style={{ minWidth: '40px', minHeight: '40px' }}
                              >
                                <FaTrash aria-hidden="true" />
                              </ResponsiveButton>
                            </div>
                            <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top">
                              <div className="d-inline-flex align-items-center gap-2">
                                <ResponsiveButton
                                  variant="outline-secondary"
                                  size="sm"
                                  disabled={loading}
                                  onClick={() => handleQuantityChange(item, -1)}
                                  aria-label={`Decrease quantity of ${item.product?.name || 'item'}`}
                                  style={{ minWidth: '40px', minHeight: '40px' }}
                                >
                                  <FaMinus size={11} />
                                </ResponsiveButton>
                                <span className="fw-bold px-2">{item.quantity}</span>
                                <ResponsiveButton
                                  variant="outline-secondary"
                                  size="sm"
                                  disabled={loading}
                                  onClick={() => handleQuantityChange(item, 1)}
                                  aria-label={`Increase quantity of ${item.product?.name || 'item'}`}
                                  style={{ minWidth: '40px', minHeight: '40px' }}
                                >
                                  <FaPlus size={11} />
                                </ResponsiveButton>
                              </div>
                              <span className="fw-bold fs-6" style={{ color: 'var(--color-dark-green)' }}>
                                ₱{lineTotal.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </ResponsiveCard.Body>
            </ResponsiveCard>
          </ResponsiveCol>
          <ResponsiveCol lg={4}>
            <ResponsiveCard className="shadow-sm sticky-top" style={{ top: '100px' }}>
              <ResponsiveCard.Header className="bg-primary text-white">
                <h5 className="mb-0">Order Summary</h5>
              </ResponsiveCard.Header>
              <ResponsiveCard.Body>
                <div className="d-flex justify-content-between mb-2">
                  <span>Subtotal:</span>
                  <span className="fw-bold">₱{subtotal.toFixed(2)}</span>
                </div>
                <div className="d-flex justify-content-between mb-2">
                  <span>Delivery Fee:</span>
                  <span>₱{deliveryFee.toFixed(2)}</span>
                </div>
                <hr />
                <div className="d-flex justify-content-between mb-4">
                  <span className="fw-bold">Total:</span>
                  <span className="fw-bold fs-5 text-primary">
                    ₱{total.toFixed(2)}
                  </span>
                </div>
                {hasItems && (
                  <ResponsiveButton
                    as={Link}
                    to="/checkout"
                    variant="primary"
                    size="lg"
                    className="w-100 mb-2"
                  >
                    Proceed to Checkout
                  </ResponsiveButton>
                )}
                <ResponsiveButton
                  as={Link}
                  to="/products"
                  variant="outline-secondary"
                  className="w-100"
                  aria-label="Continue shopping"
                >
                  Continue Shopping
                </ResponsiveButton>
              </ResponsiveCard.Body>
            </ResponsiveCard>
          </ResponsiveCol>
        </ResponsiveRow>
      </PullToRefresh>
    </PageShell>
  );
};

export default CartPage;
