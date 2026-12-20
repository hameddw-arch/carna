// Core Domain Types

// Cars & Listings — mirrors public.listings (migrations 14, 24)
export type ListingCurrency = 'USD' | 'SYP';
export type CustomsStatus = 'cleared' | 'not_cleared' | 'temporary';
export type PlateType = 'private' | 'public' | 'none';
export type PaintStatus = 'original' | 'partial' | 'full';
export type AccidentHistory = 'none' | 'minor' | 'major';
export type BodyType = 'sedan' | 'suv' | 'pickup' | 'van' | 'hatchback' | 'coupe';
export type CarCondition = 'new' | 'used';
export type SellerType = 'individual' | 'dealer';

export interface ListingRow {
  id: string;
  user_id?: string;
  title: string | null;
  description?: string | null;
  price: number | null;
  price_currency?: ListingCurrency;
  price_needs_review?: boolean;
  price_legacy_old_syp?: number | null;
  city: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  fuel?: string | null;
  transmission?: string | null;
  color?: string | null;
  body_type?: BodyType | null;
  condition?: CarCondition | null;
  customs_status?: CustomsStatus | null;
  plate_type?: PlateType | null;
  plate_governorate?: string | null;
  paint_status?: PaintStatus | null;
  painted_parts?: string[] | null;
  owners_count?: number | null;
  accident_history?: AccidentHistory | null;
  is_negotiable?: boolean;
  accepts_swap?: boolean;
  status?: string;
  seller_type?: SellerType | null;
  hide_phone?: boolean;
  views?: number | null;
  view_count?: number | null;
  reject_reason?: string | null;
  created_at?: string;
  /** Last paid «رفع للأعلى» (migration 29); server-owned. */
  bumped_at?: string | null;
  /** coalesce(bumped_at, created_at), generated; the default order. */
  sort_at?: string;
  /** Client-side only: live «مستعجل» / «مميز» promotions (listing_promotion_flags). */
  promo?: { urgent: boolean; pinned: boolean };
  listing_images?: { url: string; order?: number | null }[];
  listing_tags?: { tag: string }[];
  users?: { name: string | null; rating: number | null; rating_count: number | null } | null;
}

/** @deprecated use ListingRow */
export type Car = ListingRow;

export interface Listing extends ListingRow {
  car_make?: string;
}

// Users
export interface User {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  is_admin?: boolean;
  is_banned?: boolean;
  created_at?: string;
}

// Services/Workshops
export interface Service {
  id: string;
  name: string;
  user_type?: string;
  price?: number;
  is_active?: boolean;
  created_at?: string;
}

export interface Workshop extends Service {
  title?: string;
  instructor_name?: string;
  date?: string;
  description?: string;
  status?: string;
  is_active?: boolean;
}

// Reviews & Ratings
export interface Review {
  id: string;
  reviewer_name?: string;
  listing_title?: string;
  rating?: number;
  comment?: string;
  created_at?: string;
}

// Transactions & Wallet
export interface Transaction {
  id: string;
  user_id?: string;
  amount?: number;
  type?: string;
  status?: string;
  created_at?: string;
}

// Admin Log
export interface AdminLog {
  id: number | string;
  action: string;
  type: string;
  color: string;
  icon: string;
  users?: { name: string };
  created_at?: string;
}

// System Settings
export interface SystemSetting {
  key?: string;
  value?: string;
  description?: string;
}

export interface Governorate {
  id?: string;
  name: string;
  is_active?: boolean;
  created_at?: string;
}

// Governorate Settings
export interface GovernorateSettings {
  id?: string;
  name: string;
  is_active?: boolean;
}

// Query Parameters & Filters
export interface ListingsFilter {
  condition?: string;
  tag?: string;
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  make?: string;
  [key: string]: any;
}

// UI Component Props
export interface TabContentProps {
  activityLogs?: AdminLog[];
  listings?: Listing[];
  pendingTxs?: Transaction[];
  stats?: any;
  services?: Service[];
  workshops?: Workshop[];
  reviews?: Review[];
  allUsers?: User[];
  pendingWorkshops?: Workshop[];
  systemSettings?: SystemSetting[];
  governorates?: Governorate[];
  userSearch?: string;
  newGovName?: string;
  [key: string]: any;
}

// Handlers
export type Handler = (...args: any[]) => void | Promise<void>;
export type AsyncHandler = (...args: any[]) => Promise<void>;

// API Response
export interface ApiResponse<T = any> {
  data?: T;
  error?: string;
  status?: number;
}

// Common utility types
export type Maybe<T> = T | null | undefined;
export type Nullable<T> = T | null;
