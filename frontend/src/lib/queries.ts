import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getData, toList } from '@/lib/api';
import {
  DEFAULT_CONTACT,
  DEFAULT_HOURS,
  type ContactInfo,
  type OperatingHours,
} from '@/config/brand';
import type {
  Announcement,
  Category,
  CoffeeBean,
  HomepageRecommendations,
  Product,
  Recipe,
  TeamMember,
  TimelineEntry,
  TodayFeaturedOriginsData,
} from '@/types/api';

const HOUR = 60 * 60 * 1000;

/** Business info — falls back to brand defaults when the API is unreachable. */
export function useContactInfo() {
  return useQuery({
    queryKey: ['settings', 'contact-info'],
    queryFn: async () => {
      const data = await getData<Partial<ContactInfo>>('/settings/contact-info');
      return {
        ...DEFAULT_CONTACT,
        ...data,
        address: { ...DEFAULT_CONTACT.address, ...data?.address },
        social_media: { ...DEFAULT_CONTACT.social_media, ...data?.social_media },
        map_coordinates: { ...DEFAULT_CONTACT.map_coordinates, ...data?.map_coordinates },
      } satisfies ContactInfo;
    },
    staleTime: HOUR,
    placeholderData: DEFAULT_CONTACT,
  });
}

export function useOperatingHours() {
  return useQuery({
    queryKey: ['settings', 'operating-hours'],
    queryFn: async (): Promise<OperatingHours> => {
      const data = await getData<Partial<OperatingHours>>('/settings/operating-hours');
      return {
        ...DEFAULT_HOURS,
        ...data,
        temporary_schedules: Array.isArray(data.temporary_schedules) ? data.temporary_schedules : [],
      };
    },
    staleTime: 10 * 60 * 1000,
    placeholderData: DEFAULT_HOURS,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      toList<Category>(await getData('/categories'))
        .filter((c) => c.is_active !== false)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    staleTime: 10 * 60 * 1000,
  });
}

export interface ProductFilters {
  category_id?: number;
  search?: string;
}

export function useProducts(filters: ProductFilters = {}) {
  return useQuery({
    queryKey: ['products', filters],
    queryFn: async () =>
      toList<Product>(
        await getData('/products', {
          per_page: 100,
          sort_by: 'name',
          sort_order: 'asc',
          ...(filters.category_id ? { category_id: filters.category_id } : {}),
          ...(filters.search ? { search: filters.search } : {}),
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
  });
}

export function useProduct(id?: string) {
  return useQuery({
    queryKey: ['product', id],
    queryFn: () => getData<Product>(`/products/${id}`),
    enabled: !!id,
  });
}

export function useRecipe(id?: string) {
  return useQuery({
    queryKey: ['product', id, 'recipe'],
    queryFn: () => getData<Recipe>(`/products/${id}/recipe`),
    enabled: !!id,
    retry: false,
  });
}

export function useCoffeeBeans() {
  return useQuery({
    queryKey: ['coffee-beans'],
    queryFn: async () => toList<CoffeeBean>(await getData('/coffee-beans', { per_page: 50 })),
    staleTime: 10 * 60 * 1000,
  });
}

export function useFeaturedBeans() {
  return useQuery({
    queryKey: ['coffee-beans', 'featured'],
    queryFn: async () => toList<CoffeeBean>(await getData('/coffee-beans/featured')),
    staleTime: 10 * 60 * 1000,
  });
}

export function useTodayFeaturedOrigins() {
  return useQuery({
    queryKey: ['featured-origins', 'today'],
    queryFn: () => getData<TodayFeaturedOriginsData>('/featured-origins/today'),
    staleTime: 2 * 60 * 1000,
  });
}

export function useHomepageRecommendations() {
  return useQuery({
    queryKey: ['recommendations', 'homepage'],
    queryFn: async () => {
      const data = await getData<HomepageRecommendations>('/recommendations/homepage');
      const products = toList<Product | { product?: Product }>(data?.recommended_products)
        .map((item) => ('product' in item && item.product ? item.product : (item as Product)))
        .filter((item): item is Product => Boolean(item && item.id));
      const beans = toList<CoffeeBean | { bean?: CoffeeBean }>(data?.recommended_coffee_beans)
        .map((item) => ('bean' in item && item.bean ? item.bean : (item as CoffeeBean)))
        .filter((item): item is CoffeeBean => Boolean(item && item.id));
      return { products, beans };
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useAnnouncements(limit = 6) {
  return useQuery({
    queryKey: ['announcements', limit],
    queryFn: async () => toList<Announcement>(await getData('/announcements', { per_page: limit })),
    staleTime: 5 * 60 * 1000,
  });
}

export function useTeamMembers() {
  return useQuery({
    queryKey: ['team-members'],
    queryFn: async () => toList<TeamMember>(await getData('/team-members')),
    staleTime: HOUR,
  });
}

export function useCompanyTimeline() {
  return useQuery({
    queryKey: ['company-timeline'],
    queryFn: async () => toList<TimelineEntry>(await getData('/company-timeline')),
    staleTime: HOUR,
  });
}
