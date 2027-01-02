export interface Category {
  id: number;
  name: string;
  description?: string | null;
  image_url?: string | null;
  sort_order?: number;
  is_active?: boolean;
  products_count?: number;
}

export interface Product {
  id: number;
  name: string;
  description?: string | null;
  price: number | string;
  image_url?: string | null;
  category_id?: number | null;
  category?: { id: number; name: string } | null;
  stock_quantity?: number | null;
  is_available: boolean | number;
  is_best_seller?: boolean;
  is_auto_best_seller?: boolean;
  is_effective_best_seller?: boolean;
  best_seller_source?: 'pinned' | 'sales' | null;
  customization_options?: unknown;
}

export interface Recipe {
  product_id: number;
  name: string;
  brewing_method?: string | null;
  recommended_water_temp?: string | number | null;
  recommended_brew_time?: string | number | null;
  coffee_to_water_ratio?: string | null;
  grind_size?: string | null;
  steps: string[];
}

export interface CoffeeBean {
  id: number;
  name: string;
  origin_country: string;
  region?: string | null;
  elevation?: string | null;
  processing_method?: string | null;
  variety?: string | null;
  tasting_notes?: string | null;
  producer?: string | null;
  is_featured?: boolean;
  image_url?: string | null;
}

export interface DailyFeaturedOrigin {
  id: number;
  coffee_bean_id: number;
  feature_date: string;
  start_time?: string | null;
  end_time?: string | null;
  effective_start_time?: string | null;
  effective_end_time?: string | null;
  is_serving_now?: boolean;
  special_notes?: string | null;
  promotion_text?: string | null;
  is_active: boolean;
  coffee_bean?: CoffeeBean | null;
  creator?: { id: number; name: string } | null;
}

export interface TodayFeaturedOriginsData {
  date: string;
  timezone: string;
  operating_hours: {
    day: string;
    is_open: boolean;
    open: string;
    close: string;
  };
  origins: DailyFeaturedOrigin[];
}

export type AnnouncementLayout = 'classic' | 'columns' | 'banner' | 'frame' | 'grid';

export interface Announcement {
  id: number;
  title: string;
  content: string;
  category: 'promo' | 'event' | 'news' | 'update';
  audience?: 'public' | 'vip_only';
  featured_image?: string | null;
  images?: string[] | null;
  layout?: AnnouncementLayout | null;
  is_published?: boolean;
  is_pinned?: boolean;
  published_at?: string | null;
  expires_at?: string | null;
  created_at?: string;
}

export interface TeamMember {
  id: number;
  name: string;
  position: string;
  bio?: string;
  photo_url?: string;
  specialties?: string[];
}

export type MilestoneCategory =
  | 'origin'
  | 'opening'
  | 'award'
  | 'menu'
  | 'community'
  | 'expansion'
  | 'digital';

export interface TimelineEntry {
  id: number;
  year: number;
  date_label?: string | null;
  category?: MilestoneCategory | string | null;
  highlight?: string | null;
  title: string;
  description: string;
  image_url?: string | null;
  order?: number;
}

export interface HomepageRecommendations {
  recommended_products: Product[];
  recommended_coffee_beans: CoffeeBean[];
  is_authenticated: boolean;
}

export interface AuthUserImpersonation {
  active: boolean;
  actor_id: number | null;
  reason: string;
  expires_at?: string | null;
}

export interface VipSummary {
  is_active: boolean;
  pass_number: string;
  card_number?: string | null;
  expires_at?: string | null;
  discount_percent?: number;
  birth_month_eligible?: boolean;
  birth_month_claimed?: boolean;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  roles: string[];
  permissions?: string[];
  has_password?: boolean;
  profile_picture?: string | null;
  vip?: VipSummary | null;
  impersonation?: AuthUserImpersonation | null;
}

export interface AuthProvidersResponse {
  google?: {
    enabled: boolean;
    client_id: string | null;
    mode?: 'redirect' | 'popup';
    redirect_uri?: string | null;
  };
  facebook?: {
    enabled: boolean;
    client_id: string | null;
    redirect_uri?: string | null;
  };
}

export interface LinkedAccountsStatus {
  has_password: boolean;
  google: {
    enabled: boolean;
    linked: boolean;
    email: string | null;
  };
  facebook: {
    enabled: boolean;
    linked: boolean;
    email: string | null;
    name: string | null;
  };
}

export interface AuthLoginResult {
  user?: AuthUser;
  token?: string;
  requires_2fa?: boolean;
  temp_token?: string;
  expires_in?: string;
}

export interface CartItem {
  id: number;
  cart_id?: number;
  product_id: number;
  quantity: number;
  unit_price: number;
  customizations?: Record<string, unknown> | null;
  special_instructions?: string | null;
  product: Product;
}

export interface CartData {
  cart_id?: number;
  items: CartItem[];
  subtotal: number;
  total_items: number;
  total_amount: number;
}

export interface Address {
  id: number;
  type: 'home' | 'work' | 'other';
  street: string;
  city: string;
  province: string;
  postal_code: string;
  latitude?: number | null;
  longitude?: number | null;
  landmark?: string | null;
  is_default: boolean;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled'
  | 'cancellation_requested';

export type OrderType = 'dine-in' | 'take-out' | 'delivery';
export type PaymentMethod = 'cash' | 'gcash' | 'card';

export interface OrderItem {
  id: number;
  product_id: number;
  quantity: number;
  unit_price: number | string;
  special_instructions?: string | null;
  customizations?: Record<string, unknown> | null;
  product?: Product;
}

export interface Order {
  id: number;
  order_number: string;
  status: OrderStatus;
  order_type: OrderType;
  subtotal: number | string;
  arbiter_pass_id?: number | null;
  arbiter_pass_number?: string | null;
  is_vip_order?: boolean;
  discount_type?: string | null;
  discount_amount?: number | string | null;
  delivery_fee: number | string;
  total_amount: number | string;
  payment_method: PaymentMethod;
  payment_status: string;
  delivery_address_id?: number | null;
  delivery_address?: Address | null;
  scheduled_time?: string | null;
  notes?: string | null;
  order_items?: OrderItem[];
  user?: { id: number; name: string; email?: string; vip?: VipSummary | null } | null;
  created_at: string;
  updated_at?: string;
}

export interface CustomerDashboardData {
  statistics: {
    total_orders: number;
    completed_orders: number;
    active_orders: number;
    total_spent: number;
  };
  recent_orders: Order[];
  active_order: Order | null;
  user: {
    name: string;
    email: string;
    member_since: string;
  };
}

export interface CustomerProfile {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  birthday?: string | null;
  address?: string | null;
  taste_preferences?: Record<string, unknown> | null;
  profile_picture?: string | null;
  created_at?: string;
}

export interface FavoriteEntry {
  id: number;
  product: {
    id: number;
    name: string;
    description?: string | null;
    price: number | string;
    image_url?: string | null;
    category_id?: number | null;
    category_name?: string | null;
  };
  added_at?: string;
}

export interface RewardCatalogItem {
  id: number;
  name: string;
  title?: string;
  description: string;
  points: number;
  cost?: number;
  image_url?: string | null;
}

export interface LoyaltyStampEntry {
  id: number;
  stamp_number: number;
  order_id: number | null;
  order_number: string | null;
  order_amount: number | null;
  source: string;
  notes: string | null;
  stamped_at: string | null;
}

export interface LoyaltyMilestone {
  type: 'starter' | 'coffee';
  stamp_required: number;
  title: string;
  description: string;
  unlocked: boolean;
  claimed: boolean;
  claimed_at: string | null;
  claim_code: string | null;
}

export interface LoyaltyCardSummary {
  id: number;
  card_number: string;
  status: 'active' | 'completed' | 'expired';
  stamps_count: number;
  max_stamps: number;
  stamps_remaining: number;
  issued_at: string | null;
  expires_at: string | null;
  days_remaining: number | null;
  is_expiring_soon: boolean;
  completed_at: string | null;
  stamps: LoyaltyStampEntry[];
  milestones: LoyaltyMilestone[];
}

export interface LoyaltyUnclaimedReward {
  card_id: number;
  card_number: string;
  reward_type: 'starter' | 'coffee';
  title: string;
  description: string;
  expires_at: string | null;
}

export interface LoyaltyRules {
  min_order_amount: number;
  max_stamps: number;
  max_stamps_per_order: number;
  validity_months: number;
  eligible_order_types: string[];
  starter_milestone: number;
  coffee_milestone: number;
  terms_url: string;
}

export interface LoyaltyCardData {
  card: LoyaltyCardSummary;
  unclaimed_rewards: LoyaltyUnclaimedReward[];
  past_cards: LoyaltyCardSummary[];
  rules: LoyaltyRules;
}

export interface PosCustomerTasteSummary {
  has_profile: boolean;
  families: string[];
  notes: string[];
  process: string | null;
  brew_style: string | null;
  serving_temp: string | null;
  acidity_level: string | null;
  milk_preference: string | null;
  headline: string;
}

export interface LoyaltyLookupResult {
  customer: {
    id: number;
    name: string;
    email: string;
  };
  card: LoyaltyCardSummary;
  unclaimed_rewards: LoyaltyUnclaimedReward[];
  rules: LoyaltyRules;
  arbiter_pass?: PosArbiterPassLookup | null;
  taste_profile?: PosCustomerTasteSummary | null;
}

export interface PosReceiptLoyalty {
  card_number: string;
  customer_name: string;
  stamp_awarded: boolean;
  stamps_count: number;
  max_stamps: number;
  unlocked_reward: 'starter' | 'coffee' | null;
  expires_at: string | null;
  message: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  data?: Record<string, unknown>;
  action?: { label?: string; url?: string } | string | null;
  read: boolean;
  createdAt: string;
}

export interface OrderAlertPreferences {
  enabled: boolean;
  online_orders: boolean;
  pos_orders: boolean;
  station_filter: 'smart' | 'all';
  loyalty_and_vip?: boolean;
  announcements_and_promos?: boolean;
  featured_origins?: boolean;
  staff_reminders?: boolean;
  quiet_hours_enabled?: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  is_staff_or_admin: boolean;
  show_station_filter: boolean;
}

export interface ReminderAutomationConfig {
  enabled: boolean;
  loyalty_stamp_alerts: boolean;
  loyalty_expiry_reminders: boolean;
  vip_qualification_alerts: boolean;
  vip_birth_month_reminders: boolean;
  vip_expiry_reminders: boolean;
  featured_origin_alerts: boolean;
  profile_birthday_nudges: boolean;
  low_stock_alerts: boolean;
  shift_reminders: boolean;
  task_reminders: boolean;
  unattended_order_escalations: boolean;
  unattended_order_minutes: number;
  quiet_hours_default_start: string;
  quiet_hours_default_end: string;
}

export interface ReminderSummaryData {
  config: ReminderAutomationConfig;
  dispatched_24h: {
    total: number;
    by_category: Record<string, number>;
  };
  last_dispatched_at: string | null;
}

export interface OrderQueueData {
  pending_orders: Order[];
  confirmed_orders: Order[];
  preparing_orders: Order[];
  ready_orders: Order[];
  cancellation_requested_orders?: Order[];
  total_queue: number;
}

export interface BaristaDashboardStats {
  pending_orders: number;
  preparing_orders: number;
  completed_today: number;
  total_revenue_today: number | string;
  average_preparation_time: string;
}

export interface KitchenDashboardStats {
  pending_orders: number;
  preparing_orders: number;
  completed_today: number;
  total_food_orders_today: number;
  average_preparation_time: string;
}

export interface PosProduct {
  id: number;
  name: string;
  price: number;
  image_url?: string | null;
  stock_quantity: number;
  customization_options?: unknown;
}

export interface PosCategory {
  id: number;
  name: string;
  products: PosProduct[];
}

export type PosDiscountType = 'senior' | 'pwd' | 'arbiter_pass';

export interface ArbiterPassBirthdayDrink {
  birthday_set: boolean;
  birth_month: string | null;
  eligible_now: boolean;
  claimed_this_year: boolean;
  claimed_at: string | null;
  claim_code: string | null;
}

export type ArbiterPassFeeStatus =
  | 'paid'
  | 'legacy'
  | 'waived'
  | 'submitted'
  | 'counter_pending'
  | 'unpaid';

export type ArbiterPassPaymentEntryType = 'initial' | 'renewal' | 'reissue' | 'adjustment';
export type ArbiterPassPaymentMethod = 'cash' | 'gcash' | 'bank_transfer' | 'waived';
export type ArbiterPassPaymentStatus = 'paid' | 'voided' | 'refunded';

export interface ArbiterPassPaymentRecord {
  id: number;
  arbiter_pass_id: number;
  pass_number?: string | null;
  card_number?: string | null;
  user_id: number;
  member_name: string;
  member_email: string;
  entry_type: ArbiterPassPaymentEntryType;
  amount: number;
  payment_method: ArbiterPassPaymentMethod;
  reference_number?: string | null;
  status: ArbiterPassPaymentStatus;
  is_legacy: boolean;
  received_by_name?: string | null;
  paid_at?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  notes?: string | null;
  voided_at?: string | null;
  voided_by_name?: string | null;
  void_reason?: string | null;
  created_at?: string | null;
}

export interface ArbiterPassDiscountOrderRecord {
  order_id: number;
  order_number: string;
  channel: 'pos' | 'online';
  order_type: string;
  member_name?: string;
  member_email?: string;
  pass_number?: string | null;
  card_number?: string | null;
  subtotal: number;
  discount_amount: number;
  perk_discount_amount?: number;
  total_amount: number;
  payment_method: string;
  date?: string | null;
}

export interface ArbiterPassPerkRecord {
  id: number;
  arbiter_pass_id: number;
  pass_number?: string | null;
  card_number?: string | null;
  user_id: number;
  member_name: string;
  member_email: string;
  perk_type: 'birthday_drink' | 'custom_perk' | string;
  title: string;
  claim_code?: string | null;
  estimated_value: number;
  order_id?: number | null;
  order_number?: string | null;
  verification_method?: 'none' | 'otp' | 'valid_id' | string | null;
  status?: 'redeemed' | 'voided';
  redeemed_by_name?: string | null;
  redeemed_at: string;
  notes?: string | null;
  voided_at?: string | null;
  voided_by_name?: string | null;
  void_reason?: string | null;
}

export interface ArbiterPassPerksHistory {
  summary: {
    total_saved: number;
    discounted_orders_count: number;
    perks_redeemed_count: number;
    total_fees_paid: number;
    has_legacy_waiver: boolean;
    paid_for_itself: boolean;
  };
  discounts: ArbiterPassDiscountOrderRecord[];
  perks: ArbiterPassPerkRecord[];
  payments: ArbiterPassPaymentRecord[];
}

export interface ArbiterPassAdminLedger {
  range: 'all' | 'month' | '30d' | 'year';
  kpis: {
    fees_collected: number;
    fees_paid_count: number;
    waived_count: number;
    legacy_count: number;
    voided_count: number;
    fees_by_method: {
      cash: number;
      gcash: number;
      bank_transfer: number;
    };
    discounts_granted: number;
    discounted_orders_count: number;
    vip_order_revenue: number;
    net_program_balance: number;
    perks_redeemed_count: number;
    perks_estimated_value: number;
    comp_perks_value?: number;
  };
  payments: ArbiterPassPaymentRecord[];
  discounts: ArbiterPassDiscountOrderRecord[];
  perks: ArbiterPassPerkRecord[];
}

export interface ArbiterPassRecord {
  id: number;
  user_id: number;
  pass_number: string;
  card_number?: string | null;
  status: 'pending' | 'active' | 'expired' | 'revoked' | 'declined';
  is_active: boolean;
  qualification_basis: 'spend' | 'manual' | string;
  qualifying_spend: number;
  application_payment_method?: 'counter' | 'gcash' | null;
  application_payment_reference?: string | null;
  application_fee_amount?: number | null;
  renewal_requested_at?: string | null;
  renewal_payment_method?: 'counter' | 'gcash' | null;
  renewal_payment_reference?: string | null;
  renewal_fee_amount?: number | null;
  days_until_expiry?: number | null;
  renewal_eligible?: boolean;
  fee_status?: ArbiterPassFeeStatus;
  total_fees_paid?: number;
  total_discounts_granted?: number;
  discounted_orders_count?: number;
  perks_redeemed_count?: number;
  applied_at?: string | null;
  approved_at?: string | null;
  approved_by_name?: string | null;
  expires_at?: string | null;
  revoked_at?: string | null;
  birthday_drink_claimed_year?: number | null;
  birthday_drink_claimed_at?: string | null;
  birthday_drink_claim_code?: string | null;
  notes?: string | null;
  member_name: string;
  member_email: string;
  member_avatar?: string | null;
  birthday?: string | null;
  birthday_drink?: ArbiterPassBirthdayDrink | null;
  created_at?: string | null;
}

export type ArbiterPassPerkKind = 'voucher' | 'time_window' | 'order_perk' | 'challenge';

export interface ArbiterPassCatalogPerk {
  id: number;
  code: string;
  title: string;
  reward_text: string;
  description?: string | null;
  perk_kind: ArbiterPassPerkKind;
  campaign_month?: string | null;
  campaign_label?: string | null;
  max_uses?: number | null;
  max_uses_per_day?: number | null;
  target_count: number;
  estimated_value: number;
  discount_amount: number;
  is_free_item: boolean;
  reward_product_id?: number | null;
  reward_product_name?: string | null;
  reward_product_price?: number | null;
  reward_quantity: number;
  min_order_amount: number;
  applicable_category_ids: number[];
  applicable_category_names: string[];
  start_time?: string | null;
  end_time?: string | null;
  weekdays_only: boolean;
  dine_in_takeout_only: boolean;
  verification_mode: 'none' | 'otp_or_id';
  require_proof_note: boolean;
  is_active: boolean;
  sort_order: number;
  uses_count: number;
  today_uses_count: number;
  is_claimed: boolean;
  daily_limit_reached: boolean;
  is_window_active: boolean;
  window_reason?: string | null;
  current_count: number;
  completed_cycles: number;
  can_increment: boolean;
  can_redeem_now: boolean;
  total_redemptions_count?: number | null;
}

export interface ArbiterPassConfig {
  spend_threshold: number;
  membership_fee?: number;
  renewal_fee?: number;
  reissue_fee?: number;
  discount_percent: number;
  validity_months: number;
  birthday_window: string;
  apply_discount_on_delivery?: boolean;
}

export interface ArbiterPassOverview {
  pass: ArbiterPassRecord | null;
  spend: {
    total_settled_spend: number;
    threshold: number;
    remaining: number;
    progress_percent: number;
    qualified: boolean;
  };
  config: ArbiterPassConfig;
  birthday_drink: ArbiterPassBirthdayDrink;
  vip_announcements: Announcement[];
  perks_history?: ArbiterPassPerksHistory;
  monthly_perks?: ArbiterPassCatalogPerk[];
}

export interface ArbiterPassAdminList {
  items: ArbiterPassRecord[];
  summary: {
    active: number;
    pending: number;
    expired: number;
    revoked: number;
    renewal_requested?: number;
    total: number;
  };
  config: ArbiterPassConfig;
}

export interface PosArbiterPassLookup {
  pass: ArbiterPassRecord;
  discount_percent: number;
  birthday_drink: ArbiterPassBirthdayDrink | null;
  taste_profile?: PosCustomerTasteSummary | null;
  monthly_perks?: ArbiterPassCatalogPerk[];
}

export interface PalateBucket {
  id: string;
  label: string;
  count: number;
  percent: number;
}

export interface AdminPalateInsightsData {
  total_profiles: number;
  flavor_families: PalateBucket[];
  processing_styles: PalateBucket[];
  brew_styles: PalateBucket[];
  serving_temps: PalateBucket[];
  acidity_levels: PalateBucket[];
  milk_preferences: PalateBucket[];
  top_notes: Array<{ note: string; count: number }>;
}

export interface PosOrderPayload {
  items: Array<{
    product_id: number;
    quantity: number;
    special_instructions?: string;
    customizations?: Record<string, unknown> | null;
  }>;
  order_type: 'dine-in' | 'take-out';
  payment_method: 'cash' | 'gcash' | 'card';
  amount_tendered?: number;
  reference_number?: string;
  customer_name?: string;
  loyalty_card_number?: string;
  arbiter_pass_number?: string;
  arbiter_pass_perks?: Array<{
    perk_id: number;
    verification_method?: 'none' | 'otp' | 'valid_id';
    counter_otp?: string;
    notes?: string;
  }>;
  arbiter_pass_free_items?: Array<{
    perk_id: number;
    product_id?: number;
    verification_method?: 'none' | 'otp' | 'valid_id';
    counter_otp?: string;
    notes?: string;
  }>;
  birthday_drink?: {
    product_id: number;
    customizations?: Record<string, unknown> | null;
  };
  discount_type?: PosDiscountType;
  discount_percent?: number;
  notes?: string;
}

export interface PosReceiptArbiterPass {
  pass_number: string;
  member_name: string;
  discount_applied: boolean;
  discount_percent: number;
  discount_amount: number;
  vip_discount_amount?: number;
  perk_discount_amount?: number;
  applied_perks?: Array<{
    perk_id: number;
    title: string;
    claim_code: string;
    discount_amount: number;
  }>;
  free_items?: Array<{
    perk_id: number | null;
    title: string;
    product_name: string;
    quantity: number;
    claim_code: string;
    comp_value: number;
  }>;
  expires_at?: string | null;
  birth_month_eligible?: boolean;
}

export interface PosOrderReceipt {
  order: {
    id: number;
    order_number: string;
    status: OrderStatus;
    order_type: 'dine-in' | 'take-out';
    subtotal: number;
    discount_type?: string | null;
    discount_amount: number;
    perk_discount_amount?: number;
    is_vip_order?: boolean;
    arbiter_pass_number?: string | null;
    total_amount: number;
    payment_method: string;
    payment_status: string;
    customer_name?: string | null;
    barista_name: string;
    items: Array<{
      product_name: string;
      quantity: number;
      unit_price: number;
      total: number;
      is_complimentary?: boolean;
      comp_label?: string | null;
      comp_claim_code?: string | null;
      comp_original_price?: number | null;
    }>;
    created_at: string;
  };
  payment: {
    amount: number;
    method: string;
    amount_tendered: number;
    change: number;
    reference: string;
  };
  loyalty?: PosReceiptLoyalty | null;
  arbiter_pass?: PosReceiptArbiterPass | null;
}

export interface HeldOrder {
  id: number;
  order_number: string;
  customer_name?: string | null;
  order_type: 'dine-in' | 'take-out';
  items: Array<{
    product_id: number;
    product_name: string;
    quantity: number;
    unit_price: number;
    customizations?: Record<string, unknown> | null;
  }>;
  total_amount: number;
  created_at: string;
}

export interface ResumedHeldOrder {
  order_type: 'dine-in' | 'take-out';
  customer_name?: string | null;
  items: Array<{
    product_id: number;
    product_name: string;
    price: number;
    quantity: number;
    image_url?: string | null;
    special_instructions?: string | null;
    customizations?: Record<string, unknown> | null;
  }>;
}

export interface PosDailySummary {
  total_orders: number;
  total_sales: number;
  my_orders: number;
  my_sales: number;
  average_order: number;
  payment_breakdown: Array<{ method: string; count: number; total: number }>;
  held_orders: number;
  voided_orders: number;
}

export interface PosTransaction {
  id: number;
  order_number: string;
  status: OrderStatus;
  order_type: 'dine-in' | 'take-out';
  total_amount: number;
  discount_type?: string | null;
  discount_amount?: number;
  is_vip_order?: boolean;
  arbiter_pass_number?: string | null;
  payment_method: string;
  payment_status: string;
  item_count: number;
  created_at: string;
}

export interface AttendanceRecord {
  id: number;
  employee_id: number;
  date: string;
  clock_in?: string | null;
  clock_in_latitude?: number | null;
  clock_in_longitude?: number | null;
  clock_in_distance_meters?: number | null;
  clock_in_accuracy_meters?: number | null;
  clock_out?: string | null;
  status: string;
  hours_worked?: number | null;
}

export type StationDutyMode = 'off' | 'clock_in_only' | 'clock_in_and_shift';

export interface StationDutyConfig {
  mode: StationDutyMode;
  early_grace_minutes: number;
  late_grace_minutes: number;
  exempt_admins: boolean;
  require_shift_when_unscheduled: boolean;
  kill_switch_enabled: boolean;
}

export interface StationDutyShiftInfo {
  id: number;
  date: string;
  start_time: string;
  end_time: string;
  start_label: string;
  end_label: string;
  window_start_label: string;
  window_end_label: string;
  position?: string | null;
  status: string;
}

export interface StationDutyStatus {
  allowed: boolean;
  enforced: boolean;
  bypassed: boolean;
  bypass_reason: 'gate_off' | 'kill_switch_paused' | 'admin_exempt' | null;
  code: 'NO_EMPLOYEE_PROFILE' | 'NOT_CLOCKED_IN' | 'ALREADY_CLOCKED_OUT' | 'NO_SHIFT_TODAY' | 'OUTSIDE_SHIFT_HOURS' | null;
  message: string;
  can_clock_in_to_unlock: boolean;
  station: 'pos' | 'barista' | 'kitchen';
  mode: StationDutyMode;
  config: StationDutyConfig;
  clock_in: string | null;
  clock_out: string | null;
  shift: StationDutyShiftInfo | null;
  minutes_until_lock: number | null;
  geofence: AttendanceGeofenceConfig;
}

export interface CompanyGuideReminder {
  label: string;
  text: string;
}

export interface CompanyGuideRule {
  num: number;
  title: string;
  points: string[];
}

export interface CompanyGuideRoleHandbook {
  title: string;
  location: string;
  summary: string;
  responsibilities: string[];
  requirements: string[];
}

export interface CompanyGuideData {
  quick_reminders: CompanyGuideReminder[];
  sop_rules: CompanyGuideRule[];
  role_handbook: CompanyGuideRoleHandbook;
  updated_at?: string | null;
}

export interface AttendanceGeofenceConfig {
  enabled: boolean;
  shop_name: string;
  shop_latitude: number;
  shop_longitude: number;
  radius_meters: number;
}

export interface MyAttendanceData {
  today: AttendanceRecord | null;
  history: AttendanceRecord[];
  stats: {
    present: number;
    late: number;
    absent: number;
    total_hours: number;
  };
  geofence?: AttendanceGeofenceConfig;
}

export interface ShiftItem {
  id: number;
  employee_id: number;
  date: string;
  start_time: string;
  end_time: string;
  role?: string | null;
  position?: string | null;
  status?: string | null;
  notes?: string | null;
}

export interface StaffTask {
  id: number;
  title: string;
  description?: string | null;
  status: 'pending' | 'in_progress' | 'completed';
  priority?: string | null;
  due_date?: string | null;
  completed_at?: string | null;
  assigned_by?: { id: number; name: string } | null;
}

export interface LeaveRequestItem {
  id: number;
  employee_id?: number;
  type: 'sick' | 'vacation' | 'personal' | 'emergency' | 'bereavement';
  start_date: string;
  end_date: string;
  days_requested?: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  review_notes?: string | null;
  employee?: { id: number; user?: { id: number; name: string } | null } | null;
  created_at?: string;
}

export interface EmployeeRecord {
  id: number;
  user_id: number;
  employee_number?: string;
  position?: string | null;
  department?: string | null;
  hire_date?: string | null;
  salary?: number | string | null;
  status?: string | null;
  user?: { id: number; name: string; email: string; phone?: string | null } | null;
}

export interface EmployeeStats {
  total_employees?: number;
  active_employees?: number;
  on_leave?: number;
  by_position?: Array<{ position: string | null; count: number }>;
  by_department?: Array<{ department: string | null; count: number }>;
  [key: string]: unknown;
}

export interface WorkforceAttendanceEntry extends AttendanceRecord {
  employee?: { id: number; user?: { id: number; name: string } | null } | null;
}

export interface WorkforceShiftEntry extends ShiftItem {
  employee?: { id: number; user?: { id: number; name: string } | null } | null;
}

export interface WorkforceTaskEntry extends StaffTask {
  assigned_to?: number | { id: number; user?: { id: number; name: string } | null } | null;
  assignee?: { id: number; user?: { id: number; name: string } | null } | null;
}

export interface PerformanceReviewItem {
  id: number;
  employee_id: number;
  review_period_start: string;
  review_period_end: string;
  speed_score: number;
  quality_score: number;
  attendance_score: number;
  teamwork_score: number;
  customer_service_score: number;
  overall_score?: number;
  strengths?: string | null;
  areas_for_improvement?: string | null;
  goals?: string | null;
  comments?: string | null;
  employee?: { id: number; user?: { id: number; name: string } | null } | null;
  created_at?: string;
}

export type InventoryItemType = 'bar' | 'kitchen' | 'baking' | 'deli' | 'packaging' | 'cleaning' | 'stationery';

export interface InventoryLog {
  id: number;
  inventory_item_id: number;
  type: 'restock' | 'usage' | 'wastage' | 'adjustment';
  quantity: number;
  notes?: string | null;
  created_at: string;
  inventory_item?: { id: number; name: string; unit: string } | null;
  user?: { id: number; name: string } | null;
}

export interface InventoryItem {
  id: number;
  name: string;
  category?: string | null;
  source?: string | null;
  type: InventoryItemType;
  quantity: number;
  unit: string;
  reorder_level: number;
  cost_per_unit?: number | null;
  logs?: InventoryLog[];
}

export interface AdminDashboardOverview {
  today: { sales: number | string; orders: number; customers: number };
  this_week: { sales: number | string; orders: number; customers: number };
  this_month: { sales: number | string; orders: number; customers: number };
  pending_orders: number;
  active_employees: number;
  low_stock_items: number;
}

export interface AdminDashboardStats {
  stats: {
    totalOrders: number;
    totalUsers: number;
    totalProducts: number;
    totalRevenue: number;
  };
  recentOrders: Order[];
}

export interface SalesAnalytics {
  totalRevenue: number;
  totalOrders: number;
  totalCustomers: number;
  averageOrderValue: number;
  topProducts: Array<{
    id?: number;
    name: string;
    category?: string | null;
    total_sold?: number;
    quantity?: number;
    total_quantity?: number;
    revenue?: number;
    total_revenue?: number;
  }>;
  revenueByCategory?: Array<{
    name: string;
    order_count: number;
    revenue: number | string;
    percentage: number | string;
  }>;
  ordersByStatus?: Array<{
    status: string;
    count: number;
    total: number | string;
    percentage: number | string;
  }>;
  daily_sales: Array<{ date: string; sales?: number; total?: number; revenue?: number; orders?: number }>;
  order_type_breakdown: Array<{ order_type: string; count: number; total: number }>;
  payment_method_breakdown: Array<{ payment_method: string; count: number; total: number }>;
  vip_analytics?: {
    active_vips: number;
    vip_orders: number;
    vip_revenue: number;
    vip_revenue_share: number;
    vip_discounts_granted: number;
  };
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  deleted_at?: string | null;
  roles?: Array<{ id: number; name: string }>;
  vip?: VipSummary | null;
  created_at?: string;
}

export interface ContactRecord {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  inquiry_type: string;
  subject?: string | null;
  message: string;
  status: string;
  created_at: string;
}

export interface InquiryRecord {
  id: number;
  type: string;
  full_name: string;
  email: string;
  phone?: string | null;
  status: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface SystemConfigEntry {
  id?: number;
  key: string;
  value: unknown;
  type?: string;
  description?: string | null;
}

/* ---------- System Administrator (Phase 1) ---------- */

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface PublicPlatformStatus {
  maintenance_banner: {
    enabled: boolean;
    message: string;
    tone: 'amber' | 'red' | 'green';
  };
  switches: {
    online_ordering_enabled: boolean;
    delivery_enabled: boolean;
    google_oauth_enabled: boolean;
    facebook_oauth_enabled?: boolean;
    loyalty_auto_stamp_enabled: boolean;
    public_registration_enabled: boolean;
    coffee_belt_3d_globe_enabled?: boolean;
    arbiter_pass_enabled?: boolean;
    attendance_geofence_enabled?: boolean;
    delivery_map_pin_required?: boolean;
    order_push_notifications_enabled?: boolean;
  };
}

export interface SystemServiceCheck {
  status: 'ok' | 'error';
  response_time_ms: number | null;
  driver?: string;
  disk?: string;
  queue_size?: number | null;
  message: string;
}

export interface SystemOverview {
  status: 'healthy' | 'degraded';
  timestamp: string;
  services: {
    database: SystemServiceCheck;
    cache: SystemServiceCheck;
    storage: SystemServiceCheck;
    queue: SystemServiceCheck;
  };
  runtime: {
    php_version: string;
    laravel_version: string;
    environment: string;
    memory_usage_mb: number;
    memory_peak_mb: number;
    database_connections: number;
    cache_hit_rate: number;
    cache_hits: number;
    cache_misses: number;
    pending_jobs: number;
    failed_jobs: number;
  };
  governance: {
    total_users: number;
    active_users: number;
    super_admins_count: number;
    locked_accounts_count: number;
    active_sessions_count: number;
    audit_events_24h: number;
    audit_warnings_24h: number;
    paused_switches_count: number;
    maintenance_banner_enabled: boolean;
    active_vips_count?: number;
    pending_vips_count?: number;
    geofence_blocked_24h?: number;
    realtime_driver?: string;
    realtime_configured?: boolean;
  };
}

export interface AuditLogEntry {
  id: number;
  event_type: 'authentication' | 'authorization' | 'data_change' | 'security' | 'system';
  action: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  actor_id: number | null;
  actor_email: string | null;
  actor_role: string | null;
  subject_type: string | null;
  subject_id: string | null;
  description: string;
  metadata: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  actor?: { id: number; name: string; email: string } | null;
}

export interface ActiveSessionEntry {
  id: number;
  name: string;
  user_id: number;
  user_name: string;
  user_email: string;
  user_roles: string[];
  abilities: string[];
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string | null;
  is_current: boolean;
}

export interface SystemFeatureFlag {
  name: string;
  label: string;
  category: 'maintenance' | 'commerce' | 'auth' | 'loyalty' | string;
  description: string;
  enabled: boolean;
  conditions: {
    message?: string;
    tone?: 'amber' | 'red' | 'green';
    [key: string]: unknown;
  } | null;
  updated_at: string | null;
}

/* ---------- System Administrator (Phase 2 — Control) ---------- */

export interface SystemRbacRole {
  id: number;
  name: string;
  locked: boolean;
  users_count: number;
  permissions: string[];
}

export interface SystemRbacPermission {
  id: number;
  name: string;
  label?: string;
  group?: string;
  description?: string;
}

export interface SystemRbacMatrix {
  roles: SystemRbacRole[];
  permissions: SystemRbacPermission[];
}

export interface SystemIntegrationsStatus {
  google_oauth: {
    configured: boolean;
    client_id_set: boolean;
    client_secret_set: boolean;
    redirect_uri: string | null;
    mode: 'redirect' | 'popup';
    kill_switch_enabled: boolean;
  };
  web_push: {
    configured: boolean;
    subject: string;
    active_subscriptions_count: number;
    my_subscriptions_count: number;
  };
  fcm_push?: {
    configured: boolean;
    project_id: string | null;
    active_devices_count: number;
    my_devices_count: number;
  };
  mail: {
    configured: boolean;
    mailer: string;
    status_label: string;
    host: string | null;
    port: number | null;
    from_address: string;
    from_name: string;
  };
  payments: {
    default_gateway: string;
    gateways: {
      cash: { enabled: boolean; configured: boolean };
      gcash: { configured: boolean };
      paypal: { configured: boolean; mode: string };
      stripe: { configured: boolean };
      maya: { configured: boolean };
    };
    payments_24h_count: number;
    failed_payments_24h_count: number;
  };
  realtime: {
    driver: string;
    configured: boolean;
    cluster?: string | null;
  };
}

export interface SystemLogFile {
  name: string;
  size_bytes: number;
  modified_at: string | null;
}

export interface SystemLogEntry {
  timestamp: string;
  channel: string;
  level: string;
  message: string;
  context: string;
}

export interface SystemLogsResponse {
  files: SystemLogFile[];
  selected_file: string | null;
  entries: SystemLogEntry[];
  truncated_tail: boolean;
}

export interface SystemFailedJob {
  id: number;
  uuid: string;
  connection: string;
  queue: string;
  job_name: string;
  exception_summary: string;
  exception_full: string;
  failed_at: string;
}

export interface SystemFailedJobsResponse extends PaginatedResponse<SystemFailedJob> {
  pending_jobs_count: number;
}

export interface SystemStorageFolder {
  folder: string;
  file_count: number;
  total_bytes: number;
  orphan_count: number;
  orphan_bytes: number;
}

export interface SystemStorageOrphan {
  path: string;
  folder: string;
  size_bytes: number;
  last_modified: string | null;
}

export interface SystemStorageSummary {
  total_files: number;
  total_bytes: number;
  orphan_count: number;
  orphan_bytes: number;
  folders: SystemStorageFolder[];
  orphans: SystemStorageOrphan[];
}

/* ---------- System Administrator (Phase 3 — Advanced) ---------- */

export interface SystemSecurityOverview {
  auth_heatmap_7d: Array<{ date: string; succeeded: number; failed: number }>;
  top_failed_ips: Array<{ ip_address: string; count: number }>;
  top_targeted_emails: Array<{ email: string; count: number }>;
  locked_accounts: Array<{
    id: number;
    name: string;
    email: string;
    failed_login_attempts: number;
    locked_until: string | null;
  }>;
  fraud_alerts: {
    cancelled_orders_30d: number;
    cancelled_amount_30d: number;
    stamp_threshold_cancellations: Array<{
      id: number;
      order_number: string;
      order_type: string;
      total_amount: number;
      customer_email: string | null;
      created_at: string | null;
    }>;
    staff_void_leaders: Array<{
      user_id: number;
      name: string;
      email: string;
      void_count: number;
      void_amount: number;
    }>;
    rapid_stamp_cards: Array<{
      loyalty_card_id: number;
      card_number: string;
      user_email: string;
      stamp_day: string;
      stamp_count: number;
    }>;
  };
}

export interface SystemPrivacyUser {
  id: number;
  name: string;
  email: string;
  roles: string[];
  orders_count: number;
  loyalty_cards_count: number;
  is_deleted: boolean;
  is_anonymized: boolean;
  is_super_admin: boolean;
  created_at: string | null;
}

export interface SystemBackupFile {
  filename: string;
  size_bytes: number;
  created_at: string | null;
  table_count?: number;
  row_count?: number;
}
