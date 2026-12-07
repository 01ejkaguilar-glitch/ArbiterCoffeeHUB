import React from 'react';
import { FaImage, FaTimes } from 'react-icons/fa';
import ResponsiveModal from '../../../components/responsive/Modal';
import ResponsiveForm from '../../../components/responsive/Form';
import ResponsiveButton from '../../../components/responsive/Button';

const ProductFormModal = ({ show, onHide, formData = {}, handleChange, handleRemoveImage, handleSubmit, editingProduct, categories = [], imagePreview, errors = {} }) => {
  return (
    <ResponsiveModal show={show} onHide={onHide} size="lg" centered>
      <ResponsiveForm onSubmit={handleSubmit}>
        <ResponsiveModal.Header>
          <ResponsiveModal.Title>{editingProduct ? 'Edit Product' : 'Add Product'}</ResponsiveModal.Title>
          <ResponsiveModal.CloseButton onClick={onHide}>
            <FaTimes />
          </ResponsiveModal.CloseButton>
        </ResponsiveModal.Header>
        <ResponsiveModal.Body className="d-grid gap-3">
          <div className="form-group">
            <label className="form-label">Product Image</label>
            <div className="product-image-upload">
              <div className="image-upload-placeholder">
                {imagePreview ? (
                  <img src={imagePreview} alt="Product preview" className="image-preview" />
                ) : (
                  <>
                    <FaImage size={32} className="upload-icon" />
                    <span className="upload-text">Click to upload product image</span>
                    <span className="upload-hint">Recommended: 800x800px, JPG or PNG</span>
                  </>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                name="image"
                onChange={handleChange}
                className="form-control"
              />
              {imagePreview && formData.image && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={handleRemoveImage}
                >
                  Remove Image
                </button>
              )}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Name</label>
            <input
              type="text"
              className={`form-control${errors.name ? ' is-invalid' : ''}`}
              name="name"
              value={formData.name || ''}
              onChange={handleChange}
              required
            />
            {errors.name && <div className="invalid-feedback">{errors.name}</div>}
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className={`form-control${errors.description ? ' is-invalid' : ''}`}
              rows={3}
              name="description"
              value={formData.description || ''}
              onChange={handleChange}
            />
            {errors.description && <div className="invalid-feedback">{errors.description}</div>}
          </div>
          <div className="row g-3">
            <div className="col-12 col-sm-6">
              <div className="form-group">
                <label className="form-label">Price</label>
                <input
                  type="number"
                  step="0.01"
                  className={`form-control${errors.price ? ' is-invalid' : ''}`}
                  name="price"
                  value={formData.price || ''}
                  onChange={handleChange}
                  required
                />
                {errors.price && <div className="invalid-feedback">{errors.price}</div>}
              </div>
            </div>
            <div className="col-12 col-sm-6">
              <div className="form-group">
                <label className="form-label">Stock Quantity</label>
                <input
                  type="number"
                  className={`form-control${errors.stock_quantity ? ' is-invalid' : ''}`}
                  name="stock_quantity"
                  value={formData.stock_quantity || ''}
                  onChange={handleChange}
                  required
                />
                {errors.stock_quantity && <div className="invalid-feedback">{errors.stock_quantity}</div>}
              </div>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select
              className={`form-select${errors.category_id ? ' is-invalid' : ''}`}
              name="category_id"
              value={formData.category_id || ''}
              onChange={handleChange}
            >
              <option value="">Select category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            {errors.category_id && <div className="invalid-feedback">{errors.category_id}</div>}
          </div>
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              name="is_available"
              checked={!!formData.is_available}
              onChange={handleChange}
            />
            <label className="form-check-label">Available</label>
          </div>
        </ResponsiveModal.Body>
        <ResponsiveModal.Footer>
          <ResponsiveButton variant="secondary" onClick={onHide}>Cancel</ResponsiveButton>
          <ResponsiveButton variant="primary" type="submit">Save</ResponsiveButton>
        </ResponsiveModal.Footer>
      </ResponsiveForm>
    </ResponsiveModal>
  );
};

export default ProductFormModal;