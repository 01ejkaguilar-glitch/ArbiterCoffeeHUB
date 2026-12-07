import React from 'react';
import { Row, Col, Button } from '@/components/responsive';
import { ProductCardSkeleton, SkeletonGroup } from '../animations/LoadingSkeleton';
import { FadeInOnScroll } from '../animations/AnimationWrappers';
import EnhancedProductCard from './EnhancedProductCard';
import QuickViewModal from './QuickViewModal';

function ProductGrid({
  products,
  loading,
  onAddToCart,
  onQuickView,
  onToggleFavorite,
  favorites,
  addingToCart,
  clearFilters,
  variant = 'desktop',
  quickViewProduct,
  onCloseQuickView,
}) {
  const isMobile = variant === 'mobile';

  return (
    <>
      <Row className={isMobile ? 'g-3' : 'g-4'} role="list">
        {loading ? (
          <SkeletonGroup count={isMobile ? 4 : 6} component={ProductCardSkeleton} />
        ) : products.length > 0 ? (
          products.map((product, index) => (
            <Col
              key={product.id}
              xs={isMobile ? 6 : 12}
              sm={6}
              md={4}
              lg={3}
              role="listitem"
            >
              <FadeInOnScroll delay={Math.min(index, 6) * 0.04} once>
                <EnhancedProductCard
                  product={product}
                  onAddToCart={onAddToCart}
                  onQuickView={onQuickView}
                  onToggleFavorite={onToggleFavorite}
                  isFavorite={favorites.has(product.id)}
                  isAddingToCart={addingToCart.has(product.id)}
                />
              </FadeInOnScroll>
            </Col>
          ))
        ) : (
          <Col className="text-center py-5">
            <p className="text-muted mb-3">No products found matching your criteria</p>
            <Button variant="outline-primary" onClick={clearFilters}>
              Clear Filters
            </Button>
          </Col>
        )}
      </Row>

      <QuickViewModal
        show={!!quickViewProduct}
        onHide={onCloseQuickView}
        product={quickViewProduct}
        isFavorite={quickViewProduct ? favorites.has(quickViewProduct.id) : false}
        onToggleFavorite={() => quickViewProduct && onToggleFavorite(quickViewProduct.id)}
      />
    </>
  );
}

export default ProductGrid;
