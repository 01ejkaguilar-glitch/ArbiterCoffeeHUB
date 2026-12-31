import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Clock,
  Coffee,
  Crop,
  Eye,
  EyeOff,
  ImagePlus,
  Leaf,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { FeaturedOriginModal, getShopTodayIso } from '@/components/manage/FeaturedOriginModal';
import { ImageCropModal } from '@/components/manage/ImageCropModal';
import { TastingNotePicker } from '@/components/flavor-wheel/TastingNotePicker';
import { formatFileSizeKb } from '@/lib/imageCrop';
import {
  hasProductOptions,
  parseProductOptions,
  summarizeProductOptionsConfig,
} from '@/lib/productCustomizations';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton, SmartImage } from '@/components/ui/primitives';
import {
  useAdminBeans,
  useAdminCategories,
  useAdminProducts,
  useDailyFeaturedOrigins,
} from '@/lib/manageQueries';
import { useOperatingHours } from '@/lib/queries';
import { DEFAULT_HOURS, SITE, type DayKey } from '@/config/brand';
import { formatTime } from '@/lib/hours';
import { assetUrl, deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { Category, CoffeeBean, DailyFeaturedOrigin, Product } from '@/types/api';

type Tab = 'products' | 'categories' | 'beans';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_RAW_IMAGE_SIZE_BYTES = 15 * 1024 * 1024;

const EMPTY_BEAN_FORM = {
  name: '',
  origin_country: 'Philippines',
  region: '',
  elevation: '',
  variety: '',
  processing_method: '',
  producer: '',
  tasting_notes: '',
  is_featured: false,
};

export default function AdminCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('products');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<string>('all');
  const [prodAvailFilter, setProdAvailFilter] = useState<'all' | 'available' | 'sold_out'>('all');
  const [showProdForm, setShowProdForm] = useState(false);
  const [showCatForm, setShowCatForm] = useState(false);
  const [showBeanForm, setShowBeanForm] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const { data: products = [], isLoading: loadingProducts } = useAdminProducts();
  const { data: categories = [] } = useAdminCategories();
  const { data: beans = [] } = useAdminBeans();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();

  const shopToday = useMemo(() => getShopTodayIso(), []);
  const { data: dailyOrigins = [] } = useDailyFeaturedOrigins(shopToday);

  const todayHours = useMemo(() => {
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: SITE.timezone })
      .format(new Date())
      .toLowerCase() as DayKey;
    return hours[weekday] ?? DEFAULT_HOURS[weekday];
  }, [hours]);

  const todaysOrigins = useMemo(
    () => dailyOrigins.filter((o) => String(o.feature_date).slice(0, 10) === shopToday),
    [dailyOrigins, shopToday],
  );
  const upcomingOrigins = useMemo(
    () => dailyOrigins.filter((o) => String(o.feature_date).slice(0, 10) > shopToday),
    [dailyOrigins, shopToday],
  );
  const todayOriginByBeanId = useMemo(() => {
    const map = new Map<number, DailyFeaturedOrigin>();
    for (const o of todaysOrigins) map.set(o.coffee_bean_id, o);
    return map;
  }, [todaysOrigins]);

  // Daily origin schedule modal state
  const [showOriginModal, setShowOriginModal] = useState(false);
  const [editingOrigin, setEditingOrigin] = useState<DailyFeaturedOrigin | null>(null);
  const [defaultOriginBeanId, setDefaultOriginBeanId] = useState<number | null>(null);

  // Product modal state
  const [prodForm, setProdForm] = useState({
    name: '',
    description: '',
    price: 150,
    category_id: '',
    stock_quantity: 9999,
    is_best_seller: false,
  });
  const [customOptionsEnabled, setCustomOptionsEnabled] = useState(false);
  const [sizeOptions, setSizeOptions] = useState<Array<{ label: string; price: string }>>([]);
  const [addOnOptions, setAddOnOptions] = useState<Array<{ label: string; price_delta: string }>>([]);
  const [tempOptions, setTempOptions] = useState<string[]>([]);
  const [tempInput, setTempInput] = useState('');
  const [styleOptions, setStyleOptions] = useState<string[]>([]);
  const [styleInput, setStyleInput] = useState('');
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [rawImageFile, setRawImageFile] = useState<File | null>(null);
  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [pendingRawFile, setPendingRawFile] = useState<File | null>(null);
  const [pendingRawUrl, setPendingRawUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageOutputMeta, setImageOutputMeta] = useState<{ width: number; height: number } | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropSourceName, setCropSourceName] = useState('');
  const [cropAllowOriginal, setCropAllowOriginal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Category modal state
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catForm, setCatForm] = useState({ name: '', description: '', sort_order: 0 });

  // Coffee Bean modal state
  const [editingBeanId, setEditingBeanId] = useState<number | null>(null);
  const [beanForm, setBeanForm] = useState(EMPTY_BEAN_FORM);
  const [existingBeanImageUrl, setExistingBeanImageUrl] = useState<string | null>(null);
  const [beanImageFile, setBeanImageFile] = useState<File | null>(null);
  const [beanImagePreview, setBeanImagePreview] = useState<string | null>(null);
  const beanFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (categories.length === 0) {
      if (prodForm.category_id) {
        setProdForm((f) => ({ ...f, category_id: '' }));
      }
      return;
    }
    const stillExists = categories.some((c) => String(c.id) === prodForm.category_id);
    if (!prodForm.category_id || !stillExists) {
      setProdForm((f) => ({ ...f, category_id: String(categories[0].id) }));
    }
  }, [categories, prodForm.category_id]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  useEffect(() => {
    return () => {
      if (rawImageUrl) URL.revokeObjectURL(rawImageUrl);
    };
  }, [rawImageUrl]);

  useEffect(() => {
    return () => {
      if (pendingRawUrl && pendingRawUrl !== rawImageUrl) URL.revokeObjectURL(pendingRawUrl);
    };
  }, [pendingRawUrl, rawImageUrl]);

  useEffect(() => {
    return () => {
      if (beanImagePreview) URL.revokeObjectURL(beanImagePreview);
    };
  }, [beanImagePreview]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCatFilter !== 'all' && String(p.category_id ?? p.category?.id ?? '') !== prodCatFilter) return false;
      if (prodAvailFilter === 'available' && !p.is_available) return false;
      if (prodAvailFilter === 'sold_out' && p.is_available) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.description ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, prodSearch, prodCatFilter, prodAvailFilter]);

  /* ---------- Product image & modal helpers ---------- */
  const clearSelectedImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setImageOutputMeta(null);
    setRawImageFile(null);
    setRawImageUrl(null);
    setPendingRawFile(null);
    setPendingRawUrl(null);
    setCropModalOpen(false);
    setCropSourceUrl(null);
    setCropSourceName('');
    setCropAllowOriginal(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Image must be in JPEG, PNG, GIF, or WebP format.');
      return;
    }
    if (file.size > MAX_RAW_IMAGE_SIZE_BYTES) {
      setError('Selected image is too large (max 15MB before cropping).');
      return;
    }
    setError(null);
    const nextRawUrl = URL.createObjectURL(file);
    setPendingRawFile(file);
    setPendingRawUrl(nextRawUrl);
    setCropSourceUrl(nextRawUrl);
    setCropSourceName(file.name);
    setCropAllowOriginal(file.size <= MAX_IMAGE_SIZE_BYTES);
    setCropModalOpen(true);
  };

  const handleCancelCrop = () => {
    setCropModalOpen(false);
    setPendingRawFile(null);
    setPendingRawUrl(null);
  };

  const openCropForCurrentImage = () => {
    if (rawImageUrl && rawImageFile) {
      setPendingRawFile(null);
      setPendingRawUrl(null);
      setCropSourceUrl(rawImageUrl);
      setCropSourceName(rawImageFile.name);
      setCropAllowOriginal(rawImageFile.size <= MAX_IMAGE_SIZE_BYTES);
      setCropModalOpen(true);
      return;
    }
    if (existingImageUrl) {
      const resolved = assetUrl(existingImageUrl);
      if (resolved) {
        setPendingRawFile(null);
        setPendingRawUrl(null);
        setCropSourceUrl(resolved);
        setCropSourceName(prodForm.name || 'product-image');
        setCropAllowOriginal(false);
        setCropModalOpen(true);
      }
    }
  };

  const handleApplyCrop = (croppedFile: File, preset: { width: number; height: number }) => {
    if (pendingRawFile && pendingRawUrl) {
      setRawImageFile(pendingRawFile);
      setRawImageUrl(pendingRawUrl);
      setPendingRawFile(null);
      setPendingRawUrl(null);
    }
    setImageFile(croppedFile);
    setImagePreview(URL.createObjectURL(croppedFile));
    setImageOutputMeta(preset);
    setCropModalOpen(false);
    setError(null);
  };

  const handleUseOriginalImage = () => {
    const sourceFile = pendingRawFile ?? rawImageFile;
    const sourceUrl = pendingRawUrl ?? rawImageUrl;
    if (!sourceFile || !sourceUrl) {
      setCropModalOpen(false);
      return;
    }
    if (pendingRawFile && pendingRawUrl) {
      setRawImageFile(pendingRawFile);
      setRawImageUrl(pendingRawUrl);
      setPendingRawFile(null);
      setPendingRawUrl(null);
    }
    setImageFile(sourceFile);
    setImagePreview(URL.createObjectURL(sourceFile));
    setImageOutputMeta(null);
    setCropModalOpen(false);
    setError(null);
  };

  const startEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProdForm({
      name: product.name,
      description: product.description ?? '',
      price: Number(product.price) || 0,
      category_id: String(product.category_id ?? product.category?.id ?? categories[0]?.id ?? ''),
      stock_quantity: Number(product.stock_quantity ?? 0),
      is_best_seller: Boolean(product.is_best_seller),
    });
    const parsedOpts = parseProductOptions(product.customization_options);
    setCustomOptionsEnabled(hasProductOptions(product));
    setSizeOptions(parsedOpts.size.map((s) => ({ label: s.label, price: String(s.price) })));
    setAddOnOptions(parsedOpts.add_ons.map((a) => ({ label: a.label, price_delta: String(a.price_delta) })));
    setTempOptions(parsedOpts.temperature);
    setTempInput('');
    setStyleOptions(parsedOpts.style);
    setStyleInput('');
    setExistingImageUrl(product.image_url ?? null);
    clearSelectedImage();
    setShowProdForm(true);
    setError(null);
  };

  const cancelEditProduct = useCallback(() => {
    setEditingProductId(null);
    setExistingImageUrl(null);
    setShowProdForm(false);
    clearSelectedImage();
    setError(null);
    setProdForm((f) => ({
      name: '',
      description: '',
      price: 150,
      category_id: f.category_id || (categories[0]?.id ? String(categories[0].id) : ''),
      stock_quantity: 9999,
      is_best_seller: false,
    }));
    setCustomOptionsEnabled(false);
    setSizeOptions([]);
    setAddOnOptions([]);
    setTempOptions([]);
    setTempInput('');
    setStyleOptions([]);
    setStyleInput('');
  }, [categories]);

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = prodForm.name.trim();
    const trimmedDescription = prodForm.description.trim();
    if (trimmedName.length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!prodForm.category_id) {
      setError('Please select a category.');
      return;
    }
    if (!trimmedDescription) {
      setError('Product description is required.');
      return;
    }
    if (prodForm.price < 0) {
      setError('Price cannot be negative.');
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('name', trimmedName);
      formData.append('description', trimmedDescription);
      formData.append('price', String(prodForm.price));
      formData.append('category_id', String(Number(prodForm.category_id)));
      formData.append('is_best_seller', prodForm.is_best_seller ? '1' : '0');

      if (!customOptionsEnabled) {
        formData.append('customization_options', 'null');
      } else {
        const cleanSizes = sizeOptions
          .map((s) => ({ label: s.label.trim(), price: Number(s.price) }))
          .filter((s) => s.label !== '' && Number.isFinite(s.price) && s.price >= 0);
        const cleanAddOns = addOnOptions
          .map((a) => ({ label: a.label.trim(), price_delta: Number(a.price_delta) }))
          .filter((a) => a.label !== '' && Number.isFinite(a.price_delta) && a.price_delta >= 0);
        const payloadOpts: Record<string, unknown> = {};
        if (cleanSizes.length > 0) payloadOpts.size = cleanSizes;
        if (cleanAddOns.length > 0) payloadOpts.add_ons = cleanAddOns;
        if (tempOptions.length > 0) payloadOpts.temperature = tempOptions;
        if (styleOptions.length > 0) payloadOpts.style = styleOptions;
        formData.append(
          'customization_options',
          Object.keys(payloadOpts).length > 0 ? JSON.stringify(payloadOpts) : 'null',
        );
      }

      if (imageFile) formData.append('image', imageFile);

      if (editingProductId === null) {
        formData.append('stock_quantity', '9999');
        formData.append('is_available', '1');
        await postData('/products', formData);
      } else {
        formData.append('_method', 'PUT');
        await postData(`/products/${editingProductId}`, formData);
      }

      cancelEditProduct();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['recommendations'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'products'] }),
      ]);
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleProductAvailability = async (id: number, current: boolean | number) => {
    setError(null);
    try {
      await putData(`/products/${id}`, { is_available: !current });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['recommendations'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'products'] }),
      ]);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const toggleProductBestSeller = async (id: number, current: boolean) => {
    setError(null);
    try {
      await putData(`/products/${id}`, { is_best_seller: !current });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['recommendations'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'products'] }),
      ]);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  /* ---------- Category modal helpers ---------- */
  const openCreateCategory = () => {
    setEditingCatId(null);
    setCatForm({ name: '', description: '', sort_order: 0 });
    setError(null);
    setShowCatForm(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setCatForm({
      name: cat.name,
      description: cat.description ?? '',
      sort_order: Number(cat.sort_order ?? 0),
    });
    setError(null);
    setShowCatForm(true);
  };

  const closeCategoryModal = useCallback(() => {
    setShowCatForm(false);
    setEditingCatId(null);
    setCatForm({ name: '', description: '', sort_order: 0 });
    setError(null);
  }, []);

  const handleSubmitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = catForm.name.trim();
    if (!trimmedName) {
      setError('Category name is required.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: trimmedName,
        description: catForm.description.trim() || null,
        sort_order: Number(catForm.sort_order) || 0,
      };
      if (editingCatId === null) {
        await postData('/categories', { ...payload, is_active: true });
      } else {
        await putData(`/categories/${editingCatId}`, payload);
      }
      closeCategoryModal();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'categories'] }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'products'] }),
      ]);
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /* ---------- Coffee Bean image & modal helpers ---------- */
  const clearSelectedBeanImage = () => {
    setBeanImageFile(null);
    setBeanImagePreview(null);
    if (beanFileInputRef.current) beanFileInputRef.current.value = '';
  };

  const handleBeanImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      clearSelectedBeanImage();
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Image must be in JPEG, PNG, GIF, or WebP format.');
      clearSelectedBeanImage();
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError('Image size cannot exceed 2MB.');
      clearSelectedBeanImage();
      return;
    }
    setError(null);
    setBeanImageFile(file);
    setBeanImagePreview(URL.createObjectURL(file));
  };

  const openCreateBean = () => {
    setEditingBeanId(null);
    setBeanForm(EMPTY_BEAN_FORM);
    setExistingBeanImageUrl(null);
    clearSelectedBeanImage();
    setError(null);
    setShowBeanForm(true);
  };

  const openEditBean = (bean: CoffeeBean) => {
    setEditingBeanId(bean.id);
    setBeanForm({
      name: bean.name,
      origin_country: bean.origin_country ?? '',
      region: bean.region ?? '',
      elevation: bean.elevation ?? '',
      variety: bean.variety ?? '',
      processing_method: bean.processing_method ?? '',
      producer: bean.producer ?? '',
      tasting_notes: bean.tasting_notes ?? '',
      is_featured: Boolean(bean.is_featured),
    });
    setExistingBeanImageUrl(bean.image_url ?? null);
    clearSelectedBeanImage();
    setError(null);
    setShowBeanForm(true);
  };

  const closeBeanModal = useCallback(() => {
    setShowBeanForm(false);
    setEditingBeanId(null);
    setExistingBeanImageUrl(null);
    setBeanForm(EMPTY_BEAN_FORM);
    clearSelectedBeanImage();
    setError(null);
  }, []);

  const handleSubmitBean = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = beanForm.name.trim();
    const trimmedOrigin = beanForm.origin_country.trim();
    if (!trimmedName) {
      setError('Coffee bean name is required.');
      return;
    }
    if (!trimmedOrigin) {
      setError('Origin country is required.');
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('name', trimmedName);
      formData.append('origin_country', trimmedOrigin);
      formData.append('region', beanForm.region.trim());
      formData.append('elevation', beanForm.elevation.trim());
      formData.append('variety', beanForm.variety.trim());
      formData.append('processing_method', beanForm.processing_method.trim());
      formData.append('producer', beanForm.producer.trim());
      formData.append('tasting_notes', beanForm.tasting_notes.trim());
      formData.append('is_featured', beanForm.is_featured ? '1' : '0');
      if (beanImageFile) formData.append('image', beanImageFile);

      if (editingBeanId === null) {
        formData.append('stock_quantity', '9999');
        await postData('/admin/coffee-beans', formData);
      } else {
        formData.append('_method', 'PUT');
        await postData(`/admin/coffee-beans/${editingBeanId}`, formData);
      }

      closeBeanModal();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'beans'] }),
        queryClient.invalidateQueries({ queryKey: ['beans'] }),
        queryClient.invalidateQueries({ queryKey: ['recommendations'] }),
      ]);
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /* ---------- Delete helper ---------- */
  const handleDelete = async (endpoint: string, keys: string[][]) => {
    setError(null);
    try {
      await deleteData(endpoint);
      setConfirmDeleteKey(null);
      await Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: key })));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleToggleOriginActive = async (origin: DailyFeaturedOrigin) => {
    setError(null);
    try {
      await putData(`/barista/featured-origins/${origin.id}`, { is_active: !origin.is_active });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'featured-origins'] }),
        queryClient.invalidateQueries({ queryKey: ['featured-origins', 'today'] }),
      ]);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const openScheduleOrigin = (beanId?: number | null, existing?: DailyFeaturedOrigin | null) => {
    setEditingOrigin(existing ?? null);
    setDefaultOriginBeanId(beanId ?? null);
    setError(null);
    setShowOriginModal(true);
  };

  const tabs: Array<{ id: Tab; label: string; count: number; Icon: typeof Coffee }> = [
    { id: 'products', label: 'Products', count: products.length, Icon: Coffee },
    { id: 'categories', label: 'Categories', count: categories.length, Icon: Tag },
    { id: 'beans', label: 'Coffee Beans', count: beans.length, Icon: Leaf },
  ];

  const availableCount = useMemo(() => products.filter((p) => p.is_available).length, [products]);
  const soldOutCount = products.length - availableCount;
  const anyModalOpen = showProdForm || showCatForm || showBeanForm;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Seo title="Admin Catalog CRUD" path="/manage/admin/catalog" />

      {/* Tab Bar */}
      <ScrollStrip fadeFrom="ink-50" contentClassName="gap-2 pb-1">
        {tabs.map(({ id, label, count, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setConfirmDeleteKey(null);
                setError(null);
              }}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors sm:h-11 sm:text-sm',
                active
                  ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-xs'
                  : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              <span>{label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  active ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </ScrollStrip>

      {error && !anyModalOpen && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Products Tab */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
              <input
                type="search"
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Search products..."
                className="h-10 w-full rounded-full border border-ink-200 bg-white pr-8 pl-9 text-sm focus:border-brand-green-dark focus:outline-none"
              />
              {prodSearch && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setProdSearch('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-xs font-semibold">
                {(
                  [
                    ['all', `All (${products.length})`],
                    ['available', `Live (${availableCount})`],
                    ['sold_out', `Out (${soldOutCount})`],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProdAvailFilter(k)}
                    className={cn(
                      'rounded-full px-3 py-1.5 transition-colors',
                      prodAvailFilter === k ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
                    )}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setEditingProductId(null);
                  setExistingImageUrl(null);
                  setProdForm({
                    name: '',
                    description: '',
                    price: 150,
                    category_id: categories[0]?.id ? String(categories[0].id) : '',
                    stock_quantity: 9999,
                    is_best_seller: false,
                  });
                  clearSelectedImage();
                  setError(null);
                  setShowProdForm(true);
                }}
              >
                <Plus className="size-4" /> Add Product
              </Button>
            </div>
          </div>

          {categories.length > 0 && (
            <ScrollStrip fadeFrom="ink-50" contentClassName="pb-1">
              <button
                type="button"
                onClick={() => setProdCatFilter('all')}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  prodCatFilter === 'all'
                    ? 'border-brand-black bg-brand-black text-white'
                    : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                All Categories
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setProdCatFilter(String(c.id))}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    prodCatFilter === String(c.id)
                      ? 'border-brand-black bg-brand-black text-white'
                      : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </ScrollStrip>
          )}

          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={<Coffee className="size-6" />}
              title="No matching products"
              description="Try clearing your search or category filters."
              action={
                <Button variant="outline" size="sm" onClick={() => { setProdSearch(''); setProdCatFilter('all'); setProdAvailFilter('all'); }}>
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((p) => {
                const delKey = `prod-${p.id}`;
                const confirming = confirmDeleteKey === delKey;
                return (
                  <article
                    key={p.id}
                    className={cn(
                      'flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-soft transition-colors sm:rounded-3xl',
                      p.is_available ? 'border-ink-100' : 'border-amber-200/80 bg-amber-50/20',
                    )}
                  >
                    <div>
                      <div className="relative">
                        <SmartImage src={assetUrl(p.image_url)} alt={p.name} className="aspect-4/3 w-full" />
                        <span
                          className={cn(
                            'absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs',
                            p.is_available ? 'bg-brand-green-dark text-white' : 'bg-brand-black/85 text-white',
                          )}
                        >
                          {p.is_available ? 'Live' : 'Out'}
                        </span>
                        {(p.is_best_seller || p.is_auto_best_seller) && (
                          <span
                            title={
                              p.is_best_seller
                                ? 'Pinned Best Seller (Admin)'
                                : 'Auto Best Seller (top sales in last 30 days)'
                            }
                            className={cn(
                              'absolute top-2 right-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs',
                              p.is_best_seller
                                ? 'bg-amber-400 text-brand-black'
                                : 'bg-white/95 text-amber-800 ring-1 ring-amber-300',
                            )}
                          >
                            <Star className={cn('size-2.5', p.is_best_seller && 'fill-brand-black')} aria-hidden />
                            {p.is_best_seller ? 'Pinned' : 'Auto'}
                          </span>
                        )}
                      </div>
                      <div className="p-3 sm:p-4">
                        <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                          {p.category?.name ?? 'Uncategorized'}
                        </p>
                        <h3 className="mt-0.5 line-clamp-1 font-display text-base font-bold sm:text-lg">{p.name}</h3>
                        <p className="mt-0.5 text-sm font-bold text-brand-green-dark tabular-nums">
                          {formatPrice(p.price)}
                        </p>
                        {(() => {
                          const optsSummary = summarizeProductOptionsConfig(p.customization_options);
                          return optsSummary ? (
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2 py-0.5 text-[10px] font-semibold text-brand-green-dark ring-1 ring-brand-green/20">
                              <SlidersHorizontal className="size-2.5" aria-hidden />
                              {optsSummary}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-ink-100 p-3 pt-2.5 sm:p-4 sm:pt-3">
                      {confirming ? (
                        <div className="flex items-center justify-between gap-1.5 rounded-xl bg-red-50 px-2.5 py-1.5 text-[11px]">
                          <span className="font-semibold text-red-800">Delete?</span>
                          <div className="flex gap-1">
                            <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-md bg-white px-2 py-0.5 font-semibold text-ink-700">No</button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDelete(`/products/${p.id}`, [
                                  ['manage', 'admin', 'products'],
                                  ['products'],
                                  ['recommendations'],
                                  ['staff', 'pos', 'products'],
                                ])
                              }
                              className="rounded-md bg-red-600 px-2 py-0.5 font-semibold text-white"
                            >
                              Yes
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleProductAvailability(p.id, p.is_available)}
                            className={cn(
                              'h-8 flex-1 rounded-full px-2 text-[11px] font-semibold transition-colors',
                              p.is_available
                                ? 'border border-ink-200 bg-ink-50 text-ink-700 hover:bg-amber-50 hover:text-amber-800'
                                : 'bg-brand-green-dark text-white hover:bg-brand-green',
                            )}
                          >
                            {p.is_available ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleProductBestSeller(p.id, Boolean(p.is_best_seller))}
                            aria-label={p.is_best_seller ? 'Unpin best seller' : 'Pin as best seller'}
                            title={p.is_best_seller ? 'Unpin Best Seller' : 'Pin as Best Seller'}
                            className={cn(
                              'flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                              p.is_best_seller
                                ? 'border-amber-400 bg-amber-50 text-amber-600 hover:bg-amber-100'
                                : 'border-ink-200 text-ink-400 hover:border-amber-400 hover:text-amber-600',
                            )}
                          >
                            <Star className={cn('size-3.5', p.is_best_seller && 'fill-amber-400')} />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditProduct(p)}
                            aria-label="Edit product"
                            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            aria-label="Delete product"
                            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Categories Tab */}
      {tab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={openCreateCategory}>
              <Plus className="size-4" /> Add Category
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => {
              const delKey = `cat-${c.id}`;
              const confirming = confirmDeleteKey === delKey;
              return (
                <div
                  key={c.id}
                  className="flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border border-ink-100 bg-white p-4 shadow-soft"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-display text-base font-bold sm:text-lg">{c.name}</p>
                      {typeof c.products_count === 'number' && (
                        <Badge tone="muted" className="px-2 py-0.5 text-[10px] tabular-nums">
                          {c.products_count} {c.products_count === 1 ? 'item' : 'items'}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-ink-500">{c.description || 'Active category'}</p>
                  </div>
                  {confirming ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-lg bg-ink-100 px-2.5 py-1 text-xs font-semibold">No</button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleDelete(`/categories/${c.id}`, [
                            ['manage', 'admin', 'categories'],
                            ['categories'],
                            ['products'],
                            ['manage', 'admin', 'products'],
                            ['staff', 'pos', 'products'],
                          ])
                        }
                        className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Delete
                      </button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditCategory(c)}
                        aria-label={`Edit ${c.name}`}
                        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(delKey)}
                        aria-label={`Delete ${c.name}`}
                        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Coffee Beans Tab */}
      {tab === 'beans' && (
        <div className="space-y-4">
          {/* Today's Serving Origin (Home Page) Card */}
          <section className="min-w-0 space-y-3 rounded-2xl border border-brand-green/25 bg-leaf-50/60 p-4 shadow-soft sm:rounded-3xl sm:p-5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarDays className="size-4 shrink-0 text-brand-green-dark" aria-hidden />
                  <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">
                    Today&apos;s Serving Origin (Home Page)
                  </h2>
                  <Badge tone={todayHours.is_open ? 'green' : 'muted'} className="text-[10px]">
                    {todayHours.is_open
                      ? `${formatTime(todayHours.open)} – ${formatTime(todayHours.close)}`
                      : 'Closed today'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-ink-600">
                  Set which coffee bean origin is served during today&apos;s operating hours ({formatDate(shopToday)}).
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => openScheduleOrigin(null, null)}
                disabled={beans.length === 0}
                className="self-start sm:self-auto"
              >
                <CalendarDays className="size-4" aria-hidden /> Set Today&apos;s Origin
              </Button>
            </div>

            {todaysOrigins.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-brand-green/30 bg-white/80 px-4 py-4 text-xs text-ink-600 sm:text-sm">
                No daily origin is scheduled for today yet. The Home Page will fall back to beans marked <strong>Featured Origin</strong> until you set today&apos;s serving bean.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {todaysOrigins.map((origin) => {
                  const bean = origin.coffee_bean;
                  const delKey = `origin-${origin.id}`;
                  const confirming = confirmDeleteKey === delKey;
                  const start = origin.start_time ? formatTime(origin.start_time.slice(0, 5)) : todayHours.is_open ? formatTime(todayHours.open) : null;
                  const end = origin.end_time ? formatTime(origin.end_time.slice(0, 5)) : todayHours.is_open ? formatTime(todayHours.close) : null;
                  return (
                    <div
                      key={origin.id}
                      className={cn(
                        'flex min-w-0 items-center justify-between gap-3 rounded-2xl border bg-white p-3 shadow-xs',
                        origin.is_active ? 'border-brand-green/30' : 'border-ink-200 opacity-75',
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="size-12 shrink-0 overflow-hidden rounded-xl bg-ink-50">
                          <SmartImage
                            src={assetUrl(bean?.image_url)}
                            alt={bean?.name ?? 'Origin'}
                            kind="bean"
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-display text-sm font-bold text-brand-black sm:text-base">
                              {bean?.name ?? `Bean #${origin.coffee_bean_id}`}
                            </p>
                            <Badge tone={origin.is_active ? 'green' : 'muted'} className="px-1.5 py-0.5 text-[10px]">
                              {origin.is_active ? 'Live' : 'Paused'}
                            </Badge>
                          </div>
                          {start && end && (
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-ink-600 tabular-nums">
                              <Clock className="size-3 text-brand-green-dark" aria-hidden />
                              {start} – {end}
                            </p>
                          )}
                          {(origin.promotion_text || origin.special_notes) && (
                            <p className="mt-0.5 truncate text-[11px] text-ink-500">
                              {origin.promotion_text || origin.special_notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {confirming ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-lg bg-ink-100 px-2 py-1 text-[11px] font-semibold text-ink-700">No</button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDelete(`/barista/featured-origins/${origin.id}`, [
                                ['manage', 'featured-origins'],
                                ['featured-origins', 'today'],
                              ])
                            }
                            className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleOriginActive(origin)}
                            title={origin.is_active ? 'Pause on Home Page' : 'Activate on Home Page'}
                            aria-label={origin.is_active ? 'Pause origin' : 'Activate origin'}
                            className="flex size-8 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                          >
                            {origin.is_active ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openScheduleOrigin(null, origin)}
                            aria-label={`Edit ${bean?.name ?? 'origin'} schedule`}
                            className="flex size-8 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            aria-label={`Remove ${bean?.name ?? 'origin'} from today`}
                            className="flex size-8 items-center justify-center rounded-full border border-ink-200 text-ink-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {upcomingOrigins.length > 0 && (
              <div className="border-t border-brand-green/15 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  Upcoming Schedule ({upcomingOrigins.length})
                </p>
                <div className="space-y-1.5">
                  {upcomingOrigins.slice(0, 6).map((origin) => {
                    const delKey = `origin-${origin.id}`;
                    const confirming = confirmDeleteKey === delKey;
                    const dateStr = String(origin.feature_date).slice(0, 10);
                    return (
                      <div key={origin.id} className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-2 text-xs">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="shrink-0 font-semibold text-brand-green-dark tabular-nums">{formatDate(dateStr)}</span>
                          <span className="truncate font-bold text-brand-black">{origin.coffee_bean?.name ?? `Bean #${origin.coffee_bean_id}`}</span>
                          {origin.start_time && origin.end_time && (
                            <span className="text-ink-500 tabular-nums">
                              {formatTime(origin.start_time.slice(0, 5))} – {formatTime(origin.end_time.slice(0, 5))}
                            </span>
                          )}
                        </div>
                        {confirming ? (
                          <div className="flex shrink-0 gap-1">
                            <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded bg-ink-100 px-2 py-0.5 font-semibold">No</button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDelete(`/barista/featured-origins/${origin.id}`, [
                                  ['manage', 'featured-origins'],
                                  ['featured-origins', 'today'],
                                ])
                              }
                              className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white"
                            >
                              Yes
                            </button>
                          </div>
                        ) : (
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() => openScheduleOrigin(null, origin)}
                              aria-label="Edit upcoming origin"
                              className="rounded-full p-1 text-ink-500 hover:bg-ink-100 hover:text-brand-green-dark"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              aria-label="Delete upcoming origin"
                              className="rounded-full p-1 text-ink-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">Bean Library ({beans.length})</h2>
            <Button size="sm" onClick={openCreateBean}>
              <Plus className="size-4" /> Add Coffee Bean
            </Button>
          </div>

          {beans.length === 0 ? (
            <EmptyState
              icon={<Leaf className="size-6" />}
              title="No coffee beans yet"
              description="Add single-origin or blend beans with their tasting notes and label image."
              action={
                <Button size="sm" onClick={openCreateBean}>
                  <Plus className="size-4" /> Add Coffee Bean
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {beans.map((b) => {
                const delKey = `bean-${b.id}`;
                const confirming = confirmDeleteKey === delKey;
                const specs = [b.elevation, b.variety, b.processing_method].filter(Boolean);
                return (
                  <article
                    key={b.id}
                    className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft"
                  >
                    <div className="flex min-w-0 flex-1 gap-3 p-3.5">
                      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-ink-50">
                        <SmartImage
                          src={assetUrl(b.image_url)}
                          alt={b.name}
                          kind="bean"
                          label={b.origin_country}
                          className="h-full w-full"
                        />
                        {b.is_featured && (
                          <span
                            title="Featured bean"
                            className="absolute top-1 left-1 flex size-5 items-center justify-center rounded-full bg-brand-black/85 text-amber-300"
                          >
                            <Star className="size-3 fill-current" aria-hidden />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-base font-bold leading-snug text-brand-black sm:text-lg">
                              {b.name}
                            </h3>
                            <p className="truncate text-xs font-medium text-brand-green-dark">
                              {[b.region, b.origin_country].filter(Boolean).join(', ')}
                            </p>
                          </div>
                        </div>

                        {b.producer && (
                          <p className="mt-1 truncate text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                            {b.producer}
                          </p>
                        )}

                        {b.tasting_notes && (
                          <p className="mt-1 line-clamp-2 text-xs text-ink-600">{b.tasting_notes}</p>
                        )}
                      </div>
                    </div>

                    {specs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 px-3.5 pb-3">
                        {b.elevation && <Badge tone="muted" className="px-2 py-0.5 text-[10px]">{b.elevation}</Badge>}
                        {b.variety && <Badge tone="muted" className="px-2 py-0.5 text-[10px]">{b.variety}</Badge>}
                        {b.processing_method && <Badge tone="green" className="px-2 py-0.5 text-[10px]">{b.processing_method}</Badge>}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/40 px-3.5 py-2.5">
                      {(() => {
                        const scheduledToday = todayOriginByBeanId.get(b.id);
                        return (
                          <button
                            type="button"
                            onClick={() => openScheduleOrigin(b.id, scheduledToday ?? null)}
                            className={cn(
                              'inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors',
                              scheduledToday
                                ? scheduledToday.is_active
                                  ? 'bg-brand-green-dark text-white hover:bg-brand-green'
                                  : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                : 'border border-brand-green/30 bg-white text-brand-green-dark hover:bg-leaf-50',
                            )}
                          >
                            <CalendarDays className="size-3" aria-hidden />
                            {scheduledToday ? (scheduledToday.is_active ? 'On Bar Today' : 'Paused Today') : 'Serve Today'}
                          </button>
                        );
                      })()}

                      {confirming ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-ink-700 ring-1 ring-ink-200">No</button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(`/admin/coffee-beans/${b.id}`, [['manage', 'admin', 'beans'], ['beans'], ['recommendations']])}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditBean(b)}
                            aria-label={`Edit ${b.name}`}
                            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            aria-label={`Delete ${b.name}`}
                            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      <Modal
        open={showProdForm}
        onClose={cancelEditProduct}
        title={editingProductId ? 'Edit Product' : 'Add Product'}
        busy={busy}
        closeOnEscape={!cropModalOpen}
        asForm
        onSubmit={handleSubmitProduct}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={cancelEditProduct}
              className="h-8 px-3 text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
              <Plus className="size-4" /> {editingProductId ? 'Save Changes' : 'Create Product'}
            </Button>
          </>
        }
      >
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-5">
          {/* 1. Product Image */}
          <div className="space-y-1 md:w-36 md:shrink-0">
            <label htmlFor="product-image-upload" className="block text-sm font-medium text-ink-700">
              Image
            </label>
            <input
              ref={fileInputRef}
              id="product-image-upload"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              onChange={handleImageChange}
              className="sr-only"
            />
            <div className="flex items-center gap-3 md:flex-col md:items-stretch md:gap-2">
              <label
                htmlFor="product-image-upload"
                className="flex size-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-ink-200 bg-ink-50 transition-colors hover:border-brand-green-dark md:h-28 md:w-full"
              >
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt={prodForm.name || 'Selected product preview'}
                    className="h-full w-full object-cover"
                  />
                ) : editingProductId !== null && existingImageUrl ? (
                  <SmartImage
                    src={assetUrl(existingImageUrl)}
                    alt={prodForm.name || 'Product preview'}
                    className="h-full w-full"
                  />
                ) : (
                  <ImagePlus className="size-5 text-ink-400" aria-hidden />
                )}
              </label>

              <div className="min-w-0 flex-1 space-y-1.5 md:flex-none">
                <label
                  htmlFor="product-image-upload"
                  className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50 md:w-full"
                >
                  <ImagePlus className="size-3.5" aria-hidden />
                  {imagePreview || (editingProductId !== null && existingImageUrl) ? 'Change Image' : 'Upload Image'}
                </label>
                {(rawImageUrl || (editingProductId !== null && existingImageUrl)) && (
                  <button
                    type="button"
                    onClick={openCropForCurrentImage}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-brand-green/30 bg-leaf-50 px-3 text-xs font-semibold text-brand-green-dark transition-colors hover:bg-leaf-100 md:w-full"
                  >
                    <Crop className="size-3.5" aria-hidden />
                    Crop / Adjust
                  </button>
                )}
                <p className="text-[11px] leading-tight text-ink-500">JPG, PNG, GIF, WebP · Auto-cropped under 2MB</p>
                {imageFile && (
                  <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-ink-100 px-2.5 py-0.5 text-[11px] text-ink-700">
                    <span className="truncate">
                      {imageOutputMeta
                        ? `${imageOutputMeta.width}×${imageOutputMeta.height} · ${formatFileSizeKb(imageFile.size)}`
                        : `${imageFile.name} · ${formatFileSizeKb(imageFile.size)}`}
                    </span>
                    <button
                      type="button"
                      onClick={clearSelectedImage}
                      aria-label="Clear selected image"
                      className="rounded-full p-0.5 text-ink-500 hover:text-red-600"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 2. Name, 3. Price (+ Category & disabled Stock), 4. Description */}
          <div className="min-w-0 flex-1 space-y-2.5">
            <Field label="Name" required className="space-y-1">
              {(p) => (
                <Input
                  {...p}
                  required
                  minLength={2}
                  placeholder="e.g. Spanish Latte"
                  value={prodForm.name}
                  onChange={(e) => setProdForm((f) => ({ ...f, name: e.target.value }))}
                  className="h-9 px-3 py-1.5 text-sm sm:h-10"
                />
              )}
            </Field>

            <div className="grid grid-cols-12 gap-2.5">
              <Field label="Price (₱)" required className="col-span-5 space-y-1 sm:col-span-3">
                {(p) => (
                  <Input
                    {...p}
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodForm.price}
                    onChange={(e) => setProdForm((f) => ({ ...f, price: Number(e.target.value) }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>

              <Field label="Category" required className="col-span-7 space-y-1 sm:col-span-6">
                {(p) => (
                  <Select
                    {...p}
                    required
                    value={prodForm.category_id}
                    onChange={(e) => setProdForm((f) => ({ ...f, category_id: e.target.value }))}
                    className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10"
                  >
                    <option value="">Select category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              <Field label="Stock" className="col-span-12 space-y-1 sm:col-span-3">
                {(p) => (
                  <Input
                    {...p}
                    type="text"
                    value="Disabled"
                    disabled
                    aria-disabled="true"
                    title="Stock counting is disabled for now"
                    className="h-9 cursor-not-allowed bg-ink-100/70 px-3 py-1.5 text-sm text-ink-400 sm:h-10"
                  />
                )}
              </Field>
            </div>

            <Field label="Description" required className="space-y-1">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  required
                  placeholder="Short tasting notes or ingredients..."
                  value={prodForm.description}
                  onChange={(e) => setProdForm((f) => ({ ...f, description: e.target.value }))}
                  className="min-h-15 px-3 py-2 text-sm"
                />
              )}
            </Field>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3 py-2 text-xs transition-colors hover:bg-amber-50">
              <input
                type="checkbox"
                checked={prodForm.is_best_seller}
                onChange={(e) => setProdForm((f) => ({ ...f, is_best_seller: e.target.checked }))}
                className="mt-0.5 size-4 shrink-0 rounded border-amber-300 accent-amber-500"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1 font-semibold text-brand-black">
                  <Star className="size-3.5 fill-amber-400 text-amber-500" aria-hidden />
                  Pin as Best Seller
                </span>
                <span className="block text-[11px] leading-snug text-ink-500">
                  Pinned items always show ★ Best Seller; top sellers (5+ units / 30d) also earn it automatically.
                </span>
              </span>
            </label>

            {/* Opt-In Per-Product Sizes, Add-Ons & Options Builder */}
            <div className="space-y-3 rounded-xl border border-ink-200/80 bg-ink-50/50 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-black">
                    <SlidersHorizontal className="size-3.5 text-brand-green-dark" aria-hidden />
                    Custom Sizes, Add-Ons &amp; Options
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-500">
                    Enable only for products that offer alternate oz/mL prices, paid add-ons, or choices.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={customOptionsEnabled}
                  aria-label="Enable custom sizes, add-ons and options"
                  onClick={() => setCustomOptionsEnabled((v) => !v)}
                  className={cn(
                    'relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                    customOptionsEnabled ? 'bg-brand-green-dark' : 'bg-ink-300',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block size-4 rounded-full bg-white shadow-xs transition-transform',
                      customOptionsEnabled ? 'translate-x-5' : 'translate-x-1',
                    )}
                  />
                </button>
              </div>

              {customOptionsEnabled && (
                <div className="space-y-3 border-t border-ink-200/70 pt-3 text-xs">
                  {/* Sizes / Volumes */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-brand-black">Sizes / Volumes (oz or mL)</p>
                        <p className="text-[10px] text-ink-500">Exact price per size — can be lower or higher than base price.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSizeOptions((prev) => [...prev, { label: '', price: String(prodForm.price || 0) }])}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-green-dark ring-1 ring-brand-green/25 hover:bg-leaf-50"
                      >
                        <Plus className="size-3" /> Add Size
                      </button>
                    </div>
                    {sizeOptions.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <Input
                          value={row.label}
                          onChange={(e) =>
                            setSizeOptions((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)),
                            )
                          }
                          placeholder="e.g. 200mL or 16oz"
                          className="h-8 flex-1 px-2.5 text-xs"
                        />
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.price}
                          onChange={(e) =>
                            setSizeOptions((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, price: e.target.value } : s)),
                            )
                          }
                          placeholder="₱"
                          className="h-8 w-24 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setSizeOptions((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="Remove size"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Paid Add-Ons */}
                  <div className="space-y-1.5 border-t border-ink-200/60 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-brand-black">Add-Ons (+₱)</p>
                        <p className="text-[10px] text-ink-500">Optional extras added on top of the selected size price.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddOnOptions((prev) => [...prev, { label: '', price_delta: '10' }])}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-green-dark ring-1 ring-brand-green/25 hover:bg-leaf-50"
                      >
                        <Plus className="size-3" /> Add-On
                      </button>
                    </div>
                    {addOnOptions.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <Input
                          value={row.label}
                          onChange={(e) =>
                            setAddOnOptions((prev) =>
                              prev.map((a, i) => (i === idx ? { ...a, label: e.target.value } : a)),
                            )
                          }
                          placeholder="e.g. Vanilla Ice Cream"
                          className="h-8 flex-1 px-2.5 text-xs"
                        />
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.price_delta}
                          onChange={(e) =>
                            setAddOnOptions((prev) =>
                              prev.map((a, i) => (i === idx ? { ...a, price_delta: e.target.value } : a)),
                            )
                          }
                          placeholder="+₱"
                          className="h-8 w-24 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setAddOnOptions((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="Remove add-on"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Temperature & Style Choices */}
                  <div className="grid gap-2.5 border-t border-ink-200/60 pt-2.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-semibold text-brand-black">Temperature</p>
                        <button
                          type="button"
                          onClick={() => setTempOptions(['Hot', 'Iced'])}
                          className="text-[10px] font-semibold text-brand-green-dark hover:underline"
                        >
                          + Hot / Iced
                        </button>
                      </div>
                      <div className="flex gap-1">
                        <Input
                          value={tempInput}
                          onChange={(e) => setTempInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && tempInput.trim()) {
                              e.preventDefault();
                              const val = tempInput.trim();
                              setTempOptions((prev) => (prev.includes(val) ? prev : [...prev, val]));
                              setTempInput('');
                            }
                          }}
                          placeholder="e.g. Hot (5oz)"
                          className="h-8 flex-1 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = tempInput.trim();
                            if (!val) return;
                            setTempOptions((prev) => (prev.includes(val) ? prev : [...prev, val]));
                            setTempInput('');
                          }}
                          className="rounded-lg bg-white px-2.5 text-xs font-semibold text-brand-green-dark ring-1 ring-ink-200 hover:bg-leaf-50"
                        >
                          Add
                        </button>
                      </div>
                      {tempOptions.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {tempOptions.map((opt) => (
                            <span
                              key={opt}
                              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-ink-700 ring-1 ring-ink-200"
                            >
                              {opt}
                              <button
                                type="button"
                                onClick={() => setTempOptions((prev) => prev.filter((x) => x !== opt))}
                                aria-label={`Remove ${opt}`}
                                className="text-ink-400 hover:text-red-600"
                              >
                                <X className="size-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-semibold text-brand-black">Style</p>
                        <button
                          type="button"
                          onClick={() => setStyleOptions(['Diced', 'Sphere'])}
                          className="text-[10px] font-semibold text-brand-green-dark hover:underline"
                        >
                          + Diced / Sphere
                        </button>
                      </div>
                      <div className="flex gap-1">
                        <Input
                          value={styleInput}
                          onChange={(e) => setStyleInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && styleInput.trim()) {
                              e.preventDefault();
                              const val = styleInput.trim();
                              setStyleOptions((prev) => (prev.includes(val) ? prev : [...prev, val]));
                              setStyleInput('');
                            }
                          }}
                          placeholder="e.g. Diced"
                          className="h-8 flex-1 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = styleInput.trim();
                            if (!val) return;
                            setStyleOptions((prev) => (prev.includes(val) ? prev : [...prev, val]));
                            setStyleInput('');
                          }}
                          className="rounded-lg bg-white px-2.5 text-xs font-semibold text-brand-green-dark ring-1 ring-ink-200 hover:bg-leaf-50"
                        >
                          Add
                        </button>
                      </div>
                      {styleOptions.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {styleOptions.map((opt) => (
                            <span
                              key={opt}
                              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-ink-700 ring-1 ring-ink-200"
                            >
                              {opt}
                              <button
                                type="button"
                                onClick={() => setStyleOptions((prev) => prev.filter((x) => x !== opt))}
                                aria-label={`Remove ${opt}`}
                                className="text-ink-400 hover:text-red-600"
                              >
                                <X className="size-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* Add / Edit Category Modal */}
      <Modal
        open={showCatForm}
        onClose={closeCategoryModal}
        title={editingCatId === null ? 'Add Category' : 'Edit Category'}
        busy={busy}
        asForm
        onSubmit={handleSubmitCategory}
        maxWidthClass="sm:max-w-md"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={closeCategoryModal} className="h-8 px-3 text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
              <Plus className="size-4" /> {editingCatId === null ? 'Create Category' : 'Save Changes'}
            </Button>
          </>
        }
      >
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-12 gap-2.5">
          <Field label="Name" required className="col-span-8 space-y-1">
            {(p) => (
              <Input
                {...p}
                required
                placeholder="e.g. Signature Drinks"
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                className="h-9 px-3 py-1.5 text-sm sm:h-10"
              />
            )}
          </Field>

          <Field label="Sort Order" className="col-span-4 space-y-1">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                value={catForm.sort_order}
                onChange={(e) => setCatForm((f) => ({ ...f, sort_order: Number(e.target.value) }))}
                className="h-9 px-3 py-1.5 text-sm sm:h-10"
              />
            )}
          </Field>
        </div>

        <Field label="Description" className="space-y-1">
          {(p) => (
            <Textarea
              {...p}
              rows={2}
              placeholder="Optional description shown under category..."
              value={catForm.description}
              onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
              className="min-h-15 px-3 py-2 text-sm"
            />
          )}
        </Field>
      </Modal>

      {/* Add / Edit Coffee Bean Modal */}
      <Modal
        open={showBeanForm}
        onClose={closeBeanModal}
        title={editingBeanId === null ? 'Add Coffee Bean' : 'Edit Coffee Bean'}
        subtitle="Upload your bean card artwork and label details."
        busy={busy}
        asForm
        onSubmit={handleSubmitBean}
        maxWidthClass="sm:max-w-2xl"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={closeBeanModal} className="h-8 px-3 text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
              <Plus className="size-4" /> {editingBeanId === null ? 'Create Coffee Bean' : 'Save Changes'}
            </Button>
          </>
        }
      >
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-5">
          {/* Bean Image Upload */}
          <div className="space-y-1 md:w-36 md:shrink-0">
            <label htmlFor="bean-image-upload" className="block text-sm font-medium text-ink-700">
              Image
            </label>
            <input
              ref={beanFileInputRef}
              id="bean-image-upload"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              onChange={handleBeanImageChange}
              className="sr-only"
            />
            <div className="flex items-center gap-3 md:flex-col md:items-stretch md:gap-2">
              <label
                htmlFor="bean-image-upload"
                className="flex size-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-ink-200 bg-ink-50 transition-colors hover:border-brand-green-dark md:h-36 md:w-full"
              >
                {beanImagePreview ? (
                  <img
                    src={beanImagePreview}
                    alt={beanForm.name || 'Selected bean preview'}
                    className="h-full w-full object-cover"
                  />
                ) : editingBeanId !== null && existingBeanImageUrl ? (
                  <SmartImage
                    src={assetUrl(existingBeanImageUrl)}
                    alt={beanForm.name || 'Coffee bean preview'}
                    kind="bean"
                    className="h-full w-full"
                  />
                ) : (
                  <ImagePlus className="size-5 text-ink-400" aria-hidden />
                )}
              </label>

              <div className="min-w-0 flex-1 space-y-1 md:flex-none">
                <label
                  htmlFor="bean-image-upload"
                  className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50 md:w-full"
                >
                  <ImagePlus className="size-3.5" aria-hidden />
                  {beanImagePreview || (editingBeanId !== null && existingBeanImageUrl) ? 'Change Image' : 'Upload Image'}
                </label>
                <p className="text-[11px] leading-tight text-ink-500">JPG, PNG, GIF, WebP · 2MB</p>
                {beanImageFile && (
                  <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-ink-100 px-2.5 py-0.5 text-[11px] text-ink-700">
                    <span className="truncate">{beanImageFile.name}</span>
                    <button
                      type="button"
                      onClick={clearSelectedBeanImage}
                      aria-label="Clear selected bean image"
                      className="rounded-full p-0.5 text-ink-500 hover:text-red-600"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bean Label Details */}
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Field label="Bean Name" required className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    required
                    placeholder="e.g. Brazil"
                    value={beanForm.name}
                    onChange={(e) => setBeanForm((b) => ({ ...b, name: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
              <Field label="Origin Country" required className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    required
                    placeholder="e.g. Brazil"
                    value={beanForm.origin_country}
                    onChange={(e) => setBeanForm((b) => ({ ...b, origin_country: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Field label="Region" className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    placeholder="e.g. Minas Gerais"
                    value={beanForm.region}
                    onChange={(e) => setBeanForm((b) => ({ ...b, region: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
              <Field label="Roast / Producer" className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    placeholder="e.g. Medium Roast · Single Origin"
                    value={beanForm.producer}
                    onChange={(e) => setBeanForm((b) => ({ ...b, producer: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <Field label="Elevation" className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    placeholder="900 - 1350 M"
                    value={beanForm.elevation}
                    onChange={(e) => setBeanForm((b) => ({ ...b, elevation: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
              <Field label="Variety" className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    placeholder="Bourbon"
                    value={beanForm.variety}
                    onChange={(e) => setBeanForm((b) => ({ ...b, variety: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
              <Field label="Process" className="col-span-2 space-y-1 sm:col-span-1">
                {(p) => (
                  <Input
                    {...p}
                    placeholder="Natural"
                    value={beanForm.processing_method}
                    onChange={(e) => setBeanForm((b) => ({ ...b, processing_method: e.target.value }))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
            </div>

            <Field label="Tasting Notes" className="space-y-1">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  placeholder="Malty Chocolate, Nutty, Sweet Cocoa, Cereal."
                  value={beanForm.tasting_notes}
                  onChange={(e) => setBeanForm((b) => ({ ...b, tasting_notes: e.target.value }))}
                  className="min-h-14 px-3 py-2 text-sm"
                />
              )}
            </Field>

            <TastingNotePicker
              value={beanForm.tasting_notes}
              onChange={(next) => setBeanForm((b) => ({ ...b, tasting_notes: next }))}
            />

            <div className="grid grid-cols-12 gap-2.5 sm:items-end">
              <div className="col-span-7 sm:col-span-8">
                <label className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-ink-200 bg-ink-50/70 px-3 text-xs font-semibold text-ink-800 sm:h-10 sm:text-sm">
                  <input
                    type="checkbox"
                    checked={beanForm.is_featured}
                    onChange={(e) => setBeanForm((b) => ({ ...b, is_featured: e.target.checked }))}
                    className="size-4 rounded border-ink-300 text-brand-green-dark accent-brand-green-dark"
                  />
                  Featured Origin
                </label>
              </div>
              <Field label="Stock" className="col-span-5 space-y-1 sm:col-span-4">
                {(p) => (
                  <Input
                    {...p}
                    type="text"
                    value="Disabled"
                    disabled
                    aria-disabled="true"
                    title="Stock counting is disabled for now"
                    className="h-9 cursor-not-allowed bg-ink-100/70 px-3 py-1.5 text-sm text-ink-400 sm:h-10"
                  />
                )}
              </Field>
            </div>
          </div>
        </div>
      </Modal>

      <ImageCropModal
        open={cropModalOpen}
        sourceUrl={cropSourceUrl}
        sourceFileName={cropSourceName}
        allowUseOriginal={cropAllowOriginal}
        onCancel={handleCancelCrop}
        onApply={handleApplyCrop}
        onUseOriginal={handleUseOriginalImage}
      />

      <FeaturedOriginModal
        open={showOriginModal}
        onClose={() => {
          setShowOriginModal(false);
          setEditingOrigin(null);
          setDefaultOriginBeanId(null);
        }}
        beans={beans}
        editing={editingOrigin}
        defaultBeanId={defaultOriginBeanId}
        defaultDate={shopToday}
      />
    </div>
  );
}
