import type { LucideIcon } from 'lucide-react';
import {
  ArrowDown, ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpDown, ArrowUp, ArrowUpRight, Award, BadgeCheck, BadgeDollarSign, Ban,
  Banknote, Bell, BellRing, Building2, Calendar, Camera, Car, ChartColumn, Check, CheckCheck, ChevronDown,
  ChevronLeft, ChevronRight, ChevronUp, CircleCheck, CircleHelp, CirclePlus, CircleUser, CircleX, ClipboardCheck,
  ClipboardList, Clock, CloudOff, CloudUpload, Construction, Copy, ExternalLink, Eye, EyeOff, FilePen, FileText,
  Gauge, Hammer, Handshake, Heart, Hourglass, ImagePlus, Info, KeyRound, LayoutDashboard, LayoutGrid, Lightbulb, List,
  ListFilter, LoaderCircle, RefreshCw, Lock, LogOut, Mail, Map, MapPin, Megaphone, Menu, MessageCircle, MessageSquare,
  MessagesSquare, Moon, OctagonAlert, Pause, Pencil, Phone, Play, Plus, Save, Search, SearchX, Send, Settings, Share2, Shield,
  ShieldCheck, ShieldUser, ShoppingCart, SlidersHorizontal, Star, Store, Square, Sun, Tag, ToggleLeft, ToggleRight,
  Trash2, TrendingUp, TriangleAlert, Trophy, User, Users, UserX, Wallet, Wrench, X, Zap,
} from 'lucide-react';

// P1-11: icons used to come from the Material Symbols web font, which showed
// icon names as words until the font loaded. Names stay the Material ones so
// data saved with them (admin log icons) keeps working.
const ICONS: Record<string, LucideIcon> = {
  account_balance_wallet: Wallet, account_circle: CircleUser, add: Plus, add_a_photo: ImagePlus,
  add_business: Store, add_circle: CirclePlus, admin_panel_settings: ShieldUser, analytics: ChartColumn,
  arrow_back: ArrowLeft, arrow_downward: ArrowDown, arrow_forward: ArrowRight, arrow_upward: ArrowUp, block: Ban, bolt: Zap, build: Wrench,
  calendar_today: Calendar, call: Phone, call_made: ArrowUpRight, call_received: ArrowDownLeft,
  autorenew: RefreshCw, campaign: Megaphone, schedule: Clock, cancel: CircleX, car_repair: Wrench, chat: MessageCircle, chat_bubble: MessageSquare,
  check: Check, check_circle: CircleCheck, chevron_left: ChevronLeft, chevron_right: ChevronRight, close: X,
  compare: ArrowLeftRight, cloud_off: CloudOff, cloud_upload: CloudUpload, construction: Construction, content_copy: Copy,
  dark_mode: Moon, dashboard: LayoutDashboard, delete: Trash2, description: FileText, directions_car: Car,
  done: Check, done_all: CheckCheck, draft: FilePen, edit: Pencil, expand_less: ChevronUp,
  expand_more: ChevronDown, fact_check: ClipboardCheck, favorite: Heart, favorite_border: Heart,
  filter_list: ListFilter, forum: MessagesSquare, grid_view: LayoutGrid, group: Users, handshake: Handshake,
  key: KeyRound, handyman: Hammer, help: CircleHelp, home_repair_service: Wrench, hourglass_empty: Hourglass,
  hourglass_top: Hourglass, info: Info, light_mode: Sun, lightbulb: Lightbulb, lightning_bolt: Zap, list: List,
  list_alt: ClipboardList, location_city: Building2, location_on: MapPin, lock: Lock, logout: LogOut, mail: Mail,
  map: Map, menu: Menu, no_accounts: UserX, notifications: Bell, notifications_active: BellRing,
  open_in_new: ExternalLink, payments: Banknote, pending: Clock, pending_actions: Clock, person: User,
  photo_camera: Camera, plumbing: Wrench, price_check: BadgeDollarSign, progress_activity: LoaderCircle,
  report: OctagonAlert, search: Search, search_off: SearchX, security: Shield, sell: Tag, send: Send,
  settings: Settings, share: Share2, shield: Shield, shield_verified: ShieldCheck, shopping_cart: ShoppingCart,
  social_leaderboard: Trophy, sort: ArrowUpDown, speed: Gauge, star: Star, star_rate: Star, storefront: Store,
  toggle_off: ToggleLeft, toggle_on: ToggleRight, trending_up: TrendingUp, tune: SlidersHorizontal,
  verified: BadgeCheck, verified_user: ShieldCheck, visibility: Eye, visibility_off: EyeOff,
  pause: Pause, play_arrow: Play, stop: Square,
  save: Save, warning: TriangleAlert, workspace_premium: Award,
  receipt_long: FileText, upload_file: CloudUpload,
};

// Only solid shapes are filled: filling an icon with inner lines would hide them.
const FILLABLE = new Set(['star', 'star_rate', 'favorite']);

interface IconProps {
  name: string;
  className?: string;
  /** Solid star or heart (Material's FILL 1). */
  fill?: boolean;
  /** Spoken label; without it the icon is hidden from screen readers. */
  label?: string;
}

/** Size follows font-size (24px by default), so text-[20px] etc. still work. */
export default function Icon({ name, className = '', fill = false, label }: IconProps) {
  const Svg = ICONS[name];
  if (!Svg) return null;
  return (
    <Svg
      size="1em"
      className={`icon ${className}`.trim()}
      fill={fill && FILLABLE.has(name) ? 'currentColor' : 'none'}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
    />
  );
}
