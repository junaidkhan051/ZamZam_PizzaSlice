import { FALLBACK_IMAGES } from '../data/menuData';
import type { CartItem, CategoryInfo, MenuItem, Order, OrderStatus, RestaurantInfo } from '../types/pizza';

export interface PromoRecord {
  _id?: string;
  code: string;
  discountPercent: number;
  freeDelivery: boolean;
  minSubtotal: number;
  maxDiscount?: number | null;
  description: string;
  isActive: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  usedCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManagedMenuItem extends MenuItem {
  _id?: string;
  isAvailable?: boolean;
}

export interface PersistedOrderItem {
  menuItemId: string;
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  customizationSummary: string;
  customization?: unknown;
}

export interface PersistedOrderRecord {
  id: string;
  _id: string;
  orderNumber: string;
  customerId: string;
  customerUid?: string;
  customerEmail: string;
  customerName: string;
  contactNumber: string;
  orderType: 'delivery' | 'pickup';
  deliveryAddress: string;
  nearbyLandmark?: string;
  additionalInstructions?: string;
  liveCoordinates?: { lat: number; lng: number; isGpsLive?: boolean };
  paymentMethod: 'cod' | 'cash_pickup';
  items: PersistedOrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  voucherCode?: string | null;
  total: number;
  status: OrderStatus;
  progressPercent: number;
  estimatedDeliveryMinutes: number;
  createdAt: string;
  updatedAt?: string;
}

export interface PromoApiResult {
  valid: boolean;
  code?: string;
  discountPercent?: number;
  freeDelivery?: boolean;
  discountAmount?: number;
  description?: string;
  reason?: string;
}

export interface AdminSummaryResponse {
  adminVerified: boolean;
  catalogCount: number;
  activePromos: string[];
  categories: Record<string, number>;
  orders: {
    totalOrders: number;
    activeOrders: number;
    deliveredRevenue: number;
    grossNonCancelled: number;
  };
  architecture: {
    activeDatabase: string;
    liveApi: string;
    frontend: string;
  };
}

export interface AppConfig {
  restaurant: Omit<RestaurantInfo, 'minOrder' | 'deliveryFee' | 'freeDeliveryThreshold'>;
  pricing: {
    currency: string;
    minOrder: number;
    deliveryFee: number;
    freeDeliveryThreshold: number;
  };
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || data?.reason || `Request failed (${response.status})`);
  }
  return data as T;
}

export async function fetchAppConfig(): Promise<RestaurantInfo> {
  const data = await apiFetch<AppConfig>('/api/config');
  return {
    ...data.restaurant,
    minOrder: data.pricing.minOrder,
    deliveryFee: data.pricing.deliveryFee,
    freeDeliveryThreshold: data.pricing.freeDeliveryThreshold,
  };
}

export async function fetchCategories(): Promise<CategoryInfo[]> {
  const data = await apiFetch<{ categories: CategoryInfo[] }>('/api/categories');
  return data.categories;
}

export async function fetchMenuItems(includeUnavailable = false): Promise<ManagedMenuItem[]> {
  if (includeUnavailable) {
    const data = await apiFetch<{ items: ManagedMenuItem[] }>('/api/admin/menu');
    return data.items;
  }
  const data = await apiFetch<{ items: ManagedMenuItem[] }>('/api/menu');
  return data.items;
}

export function formatOrderTimestamp(value?: string): string {
  if (!value) return 'Just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toUiOrder(record: PersistedOrderRecord, catalog: MenuItem[] = []): Order {
  const items: CartItem[] = (record.items || []).map((item, index) => {
    const matched = catalog.find((menuItem) => menuItem.id === item.menuItemId);
    return {
      cartItemId: `${record.id}_${index}`,
      menuItem: matched || {
        id: item.menuItemId,
        name: item.name,
        urduName: item.name,
        description: '',
        price: item.unitPrice,
        category: (item.category as MenuItem['category']) || 'pizza',
        image: FALLBACK_IMAGES.pizza,
        fallbackCategory: 'pizza',
      },
      customizationSummary: item.customizationSummary,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    };
  });

  return {
    id: record.id || record._id,
    orderNumber: record.orderNumber,
    items,
    subtotal: record.subtotal,
    deliveryFee: record.deliveryFee,
    discount: record.discount,
    voucherCode: record.voucherCode || undefined,
    total: record.total,
    orderType: record.orderType,
    customerName: record.customerName,
    contactNumber: record.contactNumber,
    deliveryAddress: record.deliveryAddress,
    nearbyLandmark: record.nearbyLandmark,
    additionalInstructions: record.additionalInstructions,
    liveCoordinates: record.liveCoordinates,
    paymentMethod: record.paymentMethod,
    status: record.status,
    progressPercent: record.progressPercent,
    estimatedDeliveryMinutes: record.estimatedDeliveryMinutes,
    createdAt: formatOrderTimestamp(record.createdAt),
  };
}

export async function saveMenuItem(item: ManagedMenuItem): Promise<ManagedMenuItem> {
  const payload = {
    id: item.id.trim(),
    name: item.name.trim(),
    urduName: (item.urduName || item.name).trim(),
    description: item.description.trim(),
    urduDescription: item.urduDescription?.trim() || undefined,
    price: Number(item.price),
    category: item.category,
    image: item.image.trim(),
    fallbackCategory: item.fallbackCategory || 'pizza',
    isSpicy: Boolean(item.isSpicy),
    isVegetarian: Boolean(item.isVegetarian),
    isBestseller: Boolean(item.isBestseller),
    isFeaturedDeal: Boolean(item.isFeaturedDeal),
    isAvailable: item.isAvailable !== false,
    dealItems: item.dealItems?.slice(0, 12),
    customizable: Boolean(item.customizable),
    customizationType: item.customizationType || 'standard',
    availableSizes: item.availableSizes?.slice(0, 6),
  };
  const data = await apiFetch<{ item: ManagedMenuItem }>('/api/admin/menu', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.item;
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  await apiFetch(`/api/admin/menu/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
}

export async function fetchPromosAdmin(): Promise<PromoRecord[]> {
  const data = await apiFetch<{ promos: PromoRecord[] }>('/api/admin/promos');
  return data.promos;
}

export async function savePromo(promo: PromoRecord): Promise<PromoRecord> {
  const data = await apiFetch<{ promo: PromoRecord }>('/api/admin/promos', {
    method: 'POST',
    body: JSON.stringify({
      code: promo.code.trim().toUpperCase(),
      discountPercent: Number(promo.discountPercent) || 0,
      freeDelivery: Boolean(promo.freeDelivery),
      minSubtotal: Number(promo.minSubtotal) || 0,
      maxDiscount: promo.maxDiscount ?? null,
      description: promo.description.trim(),
      isActive: Boolean(promo.isActive),
      startsAt: promo.startsAt || null,
      expiresAt: promo.expiresAt || null,
      usageLimit: promo.usageLimit ?? null,
      perUserLimit: promo.perUserLimit ?? null,
    }),
  });
  return data.promo;
}

export async function deletePromo(code: string): Promise<void> {
  await apiFetch(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' });
}

export async function validatePromoWithServer(code: string, subtotal: number): Promise<PromoApiResult> {
  try {
    return await apiFetch<PromoApiResult>('/api/promos/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    });
  } catch (error) {
    return {
      valid: false,
      discountPercent: 0,
      freeDelivery: false,
      discountAmount: 0,
      reason: error instanceof Error ? error.message : 'Could not validate promo code.',
    };
  }
}

function toApiCartItem(item: CartItem) {
  const cust = item.customization;
  if (cust?.type === 'pizza') {
    return {
      menuItemId: item.menuItem.id,
      quantity: item.quantity,
      customization: {
        type: 'pizza',
        sizeId: cust.sizeId,
        crust: cust.crust,
        cheeseLevel: cust.cheeseLevel,
        selectedToppingIds: cust.selectedToppings.map((topping) => topping.id),
        spiceLevel: cust.spiceLevel,
        specialInstructions: cust.specialInstructions,
      },
    };
  }
  if (cust?.type === 'burger') {
    return {
      menuItemId: item.menuItem.id,
      quantity: item.quantity,
      customization: {
        type: 'burger',
        patty: cust.patty,
        extraCheese: cust.extraCheese,
        extraSauce: cust.extraSauce,
        removeOnions: cust.removeOnions,
        removeTomatoes: cust.removeTomatoes,
        spiceLevel: cust.spiceLevel,
        specialInstructions: cust.specialInstructions,
      },
    };
  }
  if (cust?.type === 'shawarma') {
    return {
      menuItemId: item.menuItem.id,
      quantity: item.quantity,
      customization: {
        type: 'shawarma',
        sauce: cust.sauce,
        extraCheese: cust.extraCheese,
        spiceLevel: cust.spiceLevel,
        specialInstructions: cust.specialInstructions,
      },
    };
  }
  return {
    menuItemId: item.menuItem.id,
    quantity: item.quantity,
    customization: item.customizationSummary?.startsWith('Notes:')
      ? { specialInstructions: item.customizationSummary.replace(/^Notes:\s*/, '').slice(0, 200) }
      : undefined,
  };
}

export async function createOrder(payload: {
  items: CartItem[];
  orderType: 'delivery' | 'pickup';
  customerName: string;
  contactNumber: string;
  deliveryAddress: string;
  nearbyLandmark?: string;
  additionalInstructions?: string;
  voucherCode?: string;
  liveCoordinates?: { lat: number; lng: number; isGpsLive: boolean };
  idempotencyKey: string;
}): Promise<PersistedOrderRecord> {
  const data = await apiFetch<{ order: PersistedOrderRecord }>('/api/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': payload.idempotencyKey },
    body: JSON.stringify({
      orderType: payload.orderType,
      customerName: payload.customerName,
      contactNumber: payload.contactNumber,
      deliveryAddress: payload.deliveryAddress,
      nearbyLandmark: payload.nearbyLandmark || '',
      additionalInstructions: payload.additionalInstructions || '',
      voucherCode: payload.voucherCode || undefined,
      liveCoordinates: payload.liveCoordinates,
      idempotencyKey: payload.idempotencyKey,
      items: payload.items.map(toApiCartItem),
    }),
  });
  return data.order;
}

export async function fetchMyOrders(limit = 50): Promise<PersistedOrderRecord[]> {
  const data = await apiFetch<{ orders: PersistedOrderRecord[] }>(`/api/orders/mine?limit=${limit}`);
  return data.orders;
}

export async function fetchOrder(orderId: string): Promise<PersistedOrderRecord> {
  const data = await apiFetch<{ order: PersistedOrderRecord }>(`/api/orders/${encodeURIComponent(orderId)}`);
  return data.order;
}

export async function fetchAdminOrders(limit = 100): Promise<{ orders: PersistedOrderRecord[]; total: number }> {
  return apiFetch(`/api/admin/orders?limit=${limit}`);
}

export async function fetchAdminSummary(): Promise<AdminSummaryResponse> {
  return apiFetch('/api/admin/summary');
}

export async function updateOrderStatusAdmin(orderId: string, status: OrderStatus): Promise<PersistedOrderRecord> {
  const data = await apiFetch<{ order: PersistedOrderRecord }>(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return data.order;
}

export async function cancelOrderCustomer(orderId: string): Promise<PersistedOrderRecord> {
  const data = await apiFetch<{ order: PersistedOrderRecord }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({}),
  });
  return data.order;
}

function poll<T>(
  load: () => Promise<T>,
  onData: (data: T) => void,
  onError?: (error: unknown) => void,
  intervalMs = 5000
): () => void {
  let stopped = false;
  const run = async () => {
    try {
      const data = await load();
      if (!stopped) onData(data);
    } catch (error) {
      if (!stopped && onError) onError(error);
    }
  };
  void run();
  const timer = window.setInterval(run, intervalMs);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

export function subscribeCustomerOrders(
  onOrders: (orders: PersistedOrderRecord[]) => void,
  onError?: (error: unknown) => void
): () => void {
  return poll(() => fetchMyOrders(50), onOrders, onError);
}

export function subscribeAllOrdersAdmin(
  onOrders: (orders: PersistedOrderRecord[], total: number) => void,
  onError?: (error: unknown) => void
): () => void {
  return poll(
    () => fetchAdminOrders(100),
    (data) => onOrders(data.orders, data.total),
    onError
  );
}

// ---------- Admin User & Role Management ----------

export interface ManagedUserRecord {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: 'customer' | 'manager' | 'admin';
  phone?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export async function fetchUsersAdmin(): Promise<ManagedUserRecord[]> {
  const data = await apiFetch<{ users: ManagedUserRecord[] }>('/api/admin/users');
  return data.users;
}

export async function createUserAdmin(payload: {
  name: string;
  email: string;
  password: string;
  role: 'customer' | 'manager' | 'admin';
  phone?: string;
}): Promise<ManagedUserRecord> {
  const data = await apiFetch<{ user: ManagedUserRecord }>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function updateUserAdmin(
  userId: string,
  updates: { role?: 'customer' | 'manager' | 'admin'; isActive?: boolean }
): Promise<ManagedUserRecord> {
  const data = await apiFetch<{ user: ManagedUserRecord }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.user;
}

// ---------- Manager Operations API ----------

export interface SalesPeriodStats {
  orders: number;
  validOrders: number;
  cancelledOrders: number;
  revenue: number;
  deliveredRevenue: number;
  averageOrderValue: number;
  deliveryOrders: number;
  pickupOrders: number;
}

export interface ManagerOverviewResponse {
  sales: {
    daily: SalesPeriodStats;
    weekly: SalesPeriodStats;
    monthly: SalesPeriodStats;
    allTimeOrders: number;
    activeOrders: number;
    dailyTrend: Array<{
      date: string;
      label: string;
      orders: number;
      sales: number;
      expenses: number;
    }>;
  };
  expenses: {
    daily: number;
    weekly: number;
    monthly: number;
    byCategoryMonth: Array<{ category: string; total: number; count: number }>;
  };
  profit: {
    daily: number;
    weekly: number;
    monthly: number;
  };
  budget: {
    dailyBudget: number;
    weeklyBudget: number;
    monthlyBudget: number;
    dailyRemaining: number;
    weeklyRemaining: number;
    monthlyRemaining: number;
  };
  inventory: {
    totalItems: number;
    availableItems: number;
    outOfStockItems: number;
    lowStockItems: number;
    totalRemainingUnits: number;
  };
  staff: {
    totalStaff: number;
    activeStaff: number;
    onLeaveStaff: number;
    totalMonthlyPayroll: number;
  };
}

export interface ManagerOrderRecord extends PersistedOrderRecord {
  originSummary?: {
    channel: string;
    area: string;
    distanceFromRestaurantKm: number | null;
    hasLiveGps: boolean;
  };
}

export interface InventoryItemRecord {
  id: string;
  name: string;
  urduName?: string;
  category: string;
  price: number;
  isAvailable: boolean;
  stockQuantity: number;
  lowStockThreshold: number;
}

export type ExpenseCategory =
  | 'ingredients'
  | 'utilities'
  | 'salaries'
  | 'rent'
  | 'packaging'
  | 'maintenance'
  | 'marketing'
  | 'other';

export interface ExpenseRecord {
  _id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  paymentMethod: 'cash' | 'bank' | 'card' | 'other';
  notes?: string;
}

export type StaffRole = 'manager' | 'chef' | 'rider' | 'cashier' | 'helper' | 'cleaner';
export type StaffShift = 'morning' | 'evening' | 'night' | 'full_day';
export type StaffStatus = 'active' | 'on_leave' | 'inactive';

export interface StaffMemberRecord {
  _id: string;
  name: string;
  role: StaffRole;
  phone: string;
  shift: StaffShift;
  monthlySalary: number;
  status: StaffStatus;
  joinedAt?: string;
  notes?: string;
}

export async function fetchManagerOverview(): Promise<ManagerOverviewResponse> {
  return apiFetch('/api/manager/overview');
}

export async function fetchManagerOrders(limit = 100): Promise<{ orders: ManagerOrderRecord[]; total: number }> {
  return apiFetch(`/api/manager/orders?limit=${limit}`);
}

export async function updateOrderStatusManager(orderId: string, status: OrderStatus): Promise<ManagerOrderRecord> {
  const data = await apiFetch<{ order: ManagerOrderRecord }>(`/api/manager/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return data.order;
}

export async function fetchManagerInventory(): Promise<InventoryItemRecord[]> {
  const data = await apiFetch<{ items: InventoryItemRecord[] }>('/api/manager/inventory');
  return data.items;
}

export async function updateManagerInventory(
  itemId: string,
  updates: { stockQuantity?: number; lowStockThreshold?: number; isAvailable?: boolean }
): Promise<InventoryItemRecord> {
  const data = await apiFetch<{ item: InventoryItemRecord }>(`/api/manager/inventory/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.item;
}

export async function fetchManagerExpenses(category?: string): Promise<ExpenseRecord[]> {
  const qs = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
  const data = await apiFetch<{ expenses: ExpenseRecord[] }>(`/api/manager/expenses${qs}`);
  return data.expenses;
}

export async function createManagerExpense(payload: {
  title: string;
  category: ExpenseCategory;
  amount: number;
  date?: string;
  paymentMethod?: 'cash' | 'bank' | 'card' | 'other';
  notes?: string;
}): Promise<ExpenseRecord> {
  const data = await apiFetch<{ expense: ExpenseRecord }>('/api/manager/expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.expense;
}

export async function deleteManagerExpense(id: string): Promise<void> {
  await apiFetch(`/api/manager/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchManagerStaff(): Promise<StaffMemberRecord[]> {
  const data = await apiFetch<{ staff: StaffMemberRecord[] }>('/api/manager/staff');
  return data.staff;
}

export async function createManagerStaff(payload: {
  name: string;
  role: StaffRole;
  phone?: string;
  shift?: StaffShift;
  monthlySalary: number;
  status?: StaffStatus;
  notes?: string;
}): Promise<StaffMemberRecord> {
  const data = await apiFetch<{ member: StaffMemberRecord }>('/api/manager/staff', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.member;
}

export async function updateManagerStaff(
  id: string,
  updates: Partial<{
    name: string;
    role: StaffRole;
    phone: string;
    shift: StaffShift;
    monthlySalary: number;
    status: StaffStatus;
    notes: string;
  }>
): Promise<StaffMemberRecord> {
  const data = await apiFetch<{ member: StaffMemberRecord }>(`/api/manager/staff/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.member;
}

export async function deleteManagerStaff(id: string): Promise<void> {
  await apiFetch(`/api/manager/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function updateManagerBudget(payload: {
  dailyBudget: number;
  weeklyBudget: number;
  monthlyBudget: number;
}): Promise<void> {
  await apiFetch('/api/manager/budget', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

// ---------- AI Assistant & Operations Analyst ----------

export interface AiCustomerResponse {
  reply: string;
  recommendedItems: MenuItem[];
  provider: string;
}

export interface AiManagerInsightsResponse {
  answer: string;
  alerts: string[];
  recommendations: string[];
  provider: string;
}

export async function askCustomerAiAssistant(
  message: string,
  language: 'en' | 'ur'
): Promise<AiCustomerResponse> {
  return apiFetch('/api/ai/assistant', {
    method: 'POST',
    body: JSON.stringify({ message, language }),
  });
}

export async function askManagerAiInsights(question = ''): Promise<AiManagerInsightsResponse> {
  return apiFetch('/api/ai/manager-insights', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

// ---------- 1. Rider & Delivery Dispatch ----------

export interface DispatchRiderRecord {
  _id: string;
  name: string;
  phone: string;
  shift: StaffShift;
  deliveredCount: number;
}

export interface DispatchOrderRecord extends PersistedOrderRecord {
  assignedRiderId?: string | null;
  assignedRiderName?: string;
  assignedRiderPhone?: string;
}

export async function fetchDispatchData(): Promise<{
  riders: DispatchRiderRecord[];
  orders: DispatchOrderRecord[];
}> {
  return apiFetch('/api/dispatch');
}

export async function assignRiderToOrder(
  orderId: string,
  riderId: string,
  markOnTheWay = true
): Promise<DispatchOrderRecord> {
  const data = await apiFetch<{ order: DispatchOrderRecord }>(`/api/dispatch/${encodeURIComponent(orderId)}/assign`, {
    method: 'PATCH',
    body: JSON.stringify({ riderId, markOnTheWay }),
  });
  return data.order;
}

// ---------- 2. Customer Reviews & Ratings ----------

export interface ReviewRecord {
  _id: string;
  userId: string;
  userName: string;
  menuItemId: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  createdAt: string;
}

export async function fetchReviewsSummary(): Promise<Record<string, { avgRating: number; count: number }>> {
  const data = await apiFetch<{ summary: Record<string, { avgRating: number; count: number }> }>('/api/reviews/summary');
  return data.summary;
}

export async function fetchReviews(menuItemId?: string): Promise<ReviewRecord[]> {
  const qs = menuItemId ? `?menuItemId=${encodeURIComponent(menuItemId)}` : '';
  const data = await apiFetch<{ reviews: ReviewRecord[] }>(`/api/reviews${qs}`);
  return data.reviews;
}

export async function submitReview(payload: {
  menuItemId: string;
  rating: number;
  comment?: string;
}): Promise<ReviewRecord> {
  const data = await apiFetch<{ review: ReviewRecord }>('/api/reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.review;
}

export async function fetchReviewsAdmin(): Promise<ReviewRecord[]> {
  const data = await apiFetch<{ reviews: ReviewRecord[] }>('/api/reviews/admin');
  return data.reviews;
}

export async function moderateReviewAdmin(id: string, isApproved: boolean): Promise<ReviewRecord> {
  const data = await apiFetch<{ review: ReviewRecord }>(`/api/reviews/${encodeURIComponent(id)}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify({ isApproved }),
  });
  return data.review;
}

export async function deleteReviewAdmin(id: string): Promise<void> {
  await apiFetch(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ---------- 3. Loyalty Points & Rewards ----------

export interface LoyaltyTransactionRecord {
  _id: string;
  type: 'earn' | 'redeem';
  points: number;
  orderNumber?: string;
  description: string;
  createdAt: string;
}

export async function fetchMyLoyalty(): Promise<{
  points: number;
  pointValuePkr: number;
  earnRule: string;
  transactions: LoyaltyTransactionRecord[];
}> {
  return apiFetch('/api/loyalty/me');
}

// ---------- 4. Suppliers & Purchase Orders ----------

export interface SupplierRecord {
  _id: string;
  name: string;
  contactPerson: string;
  phone: string;
  category: 'ingredients' | 'packaging' | 'utilities' | 'equipment' | 'other';
  address: string;
}

export interface PurchaseOrderRecord {
  _id: string;
  supplierId: string;
  supplierName: string;
  itemDescription: string;
  quantityLabel: string;
  totalCost: number;
  status: 'ordered' | 'received' | 'cancelled';
  receivedAt?: string | null;
  createdAt: string;
}

export async function fetchSuppliersData(): Promise<{
  suppliers: SupplierRecord[];
  purchases: PurchaseOrderRecord[];
}> {
  return apiFetch('/api/suppliers');
}

export async function createSupplier(payload: {
  name: string;
  contactPerson?: string;
  phone?: string;
  category?: 'ingredients' | 'packaging' | 'utilities' | 'equipment' | 'other';
  address?: string;
}): Promise<SupplierRecord> {
  const data = await apiFetch<{ supplier: SupplierRecord }>('/api/suppliers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.supplier;
}

export async function deleteSupplier(id: string): Promise<void> {
  await apiFetch(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function createPurchaseOrder(payload: {
  supplierId: string;
  itemDescription: string;
  quantityLabel?: string;
  totalCost: number;
}): Promise<PurchaseOrderRecord> {
  const data = await apiFetch<{ purchase: PurchaseOrderRecord }>('/api/suppliers/purchases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.purchase;
}

export async function receivePurchaseOrder(id: string): Promise<PurchaseOrderRecord> {
  const data = await apiFetch<{ purchase: PurchaseOrderRecord }>(`/api/suppliers/purchases/${encodeURIComponent(id)}/receive`, {
    method: 'PATCH',
    body: JSON.stringify({}),
  });
  return data.purchase;
}

// ---------- 5. In-App Notifications ----------

export interface NotificationRecord {
  _id: string;
  title: string;
  message: string;
  type: 'order' | 'stock' | 'budget' | 'system';
  isRead: boolean;
  createdAt: string;
}

export async function fetchNotifications(): Promise<{
  unreadCount: number;
  notifications: NotificationRecord[];
}> {
  return apiFetch('/api/notifications');
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/api/notifications/read-all', { method: 'PATCH', body: JSON.stringify({}) });
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', body: JSON.stringify({}) });
}
