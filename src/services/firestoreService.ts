import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { CategoryInfo, MenuItem, CartItem, Order, OrderStatus } from '../types/pizza';
import { MENU_CATEGORIES, MENU_ITEMS } from '../data/menuData';

export interface PromoRecord {
  code: string;
  discountPercent: number;
  freeDelivery: boolean;
  minSubtotal: number;
  description: string;
  isActive: boolean;
  updatedAt?: Timestamp | string;
}

export interface ManagedMenuItem extends MenuItem {
  isAvailable?: boolean;
}

export interface PersistedOrderRecord extends Omit<Order, 'items' | 'createdAt' | 'rider'> {
  customerUid: string;
  customerEmail?: string;
  serverValidated: boolean;
  items: {
    menuItemId: string;
    name: string;
    category: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    customizationSummary: string;
  }[];
  createdAt: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ServerValidatedOrderResponse {
  serverValidated: boolean;
  orderNumber: string;
  customerUid: string;
  customerEmail?: string;
  orderType: 'delivery' | 'pickup';
  paymentMethod: 'cod' | 'cash_pickup';
  deliveryAddress: string;
  items: {
    menuItemId: string;
    name: string;
    category: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    customizationSummary: string;
  }[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  voucherCode: string | null;
  total: number;
  estimatedDeliveryMinutes: number;
  currency: string;
  validatedAt: string;
}

export interface PromoApiResult {
  valid: boolean;
  code?: string;
  discountPercent: number;
  freeDelivery: boolean;
  discountAmount: number;
  description?: string;
  reason?: string;
}

export interface AdminSummaryResponse {
  adminVerified: boolean;
  catalogCount: number;
  activePromos: string[];
  categories: Record<string, number>;
  architecture: {
    activeDatabase: string;
    liveApi: string;
    companionBackend: string;
  };
}

// Helper to convert Firestore timestamp to readable string
export function formatOrderTimestamp(ts: Timestamp | string | undefined): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') return ts;
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

// Helper to strip undefined fields (Firestore forbids undefined)
function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

// Convert persisted Firestore order to Order UI model
export function toUiOrder(record: PersistedOrderRecord): Order {
  const statusMap: Record<string, OrderStatus> = {
    confirmed: 'confirmed',
    preparing: 'preparing',
    baking: 'baking',
    on_the_way: 'on_the_way',
    delivered: 'delivered',
    cancelled: 'cancelled',
  };
  const safeStatus: OrderStatus = statusMap[record.status] || 'confirmed';
  const items: CartItem[] = (record.items || []).map((it, idx) => {
    const matched = MENU_ITEMS.find((m) => m.id === it.menuItemId);
    return {
      cartItemId: `${record.id}_${idx}`,
      menuItem: matched || {
        id: it.menuItemId,
        name: it.name,
        urduName: it.name,
        description: '',
        price: it.unitPrice,
        category: (it.category as MenuItem['category']) || 'pizza',
        image: MENU_ITEMS[0]?.image || '',
        fallbackCategory: 'pizza',
      },
      customizationSummary: it.customizationSummary,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      totalPrice: it.totalPrice,
    };
  });

  return {
    id: record.id,
    orderNumber: record.orderNumber,
    items,
    subtotal: record.subtotal,
    deliveryFee: record.deliveryFee,
    discount: record.discount,
    voucherCode: record.voucherCode,
    total: record.total,
    orderType: record.orderType,
    customerName: record.customerName,
    contactNumber: record.contactNumber,
    deliveryAddress: record.deliveryAddress,
    nearbyLandmark: record.nearbyLandmark,
    additionalInstructions: record.additionalInstructions,
    liveCoordinates: record.liveCoordinates,
    paymentMethod: record.paymentMethod,
    status: safeStatus,
    progressPercent: record.progressPercent,
    estimatedDeliveryMinutes: record.estimatedDeliveryMinutes,
    createdAt: formatOrderTimestamp(record.createdAt),
    rider: {
      name: 'Demo Rider Dispatch',
      phone: 'Simulated in preview',
      vehicle: 'Chowk Marley Delivery',
      rating: 4.9,
      currentLocationLat: 31.482,
      currentLocationLng: 74.302,
    },
  };
}

// ------------------------------------------------------------------
// Public Menu & Categories (bounded one-time reads)
// ------------------------------------------------------------------
export async function fetchCategories(): Promise<CategoryInfo[]> {
  try {
    const q = query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id as CategoryInfo['id'],
        name: String(data.name),
        urduName: String(data.urduName),
        icon: String(data.icon),
        description: String(data.description),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function fetchMenuItems(includeUnavailable = false): Promise<ManagedMenuItem[]> {
  try {
    const q = query(collection(db, 'menuItems'), limit(200));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data() as ManagedMenuItem;
      return {
        ...data,
        id: d.id,
        isAvailable: data.isAvailable !== false,
      };
    });
    return includeUnavailable ? list : list.filter((i) => i.isAvailable !== false);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'menuItems');
  }
}

// ------------------------------------------------------------------
// Explicit Admin One-Time Seed (never auto-runs on mount)
// ------------------------------------------------------------------
export async function seedInitialCatalog(): Promise<{ categories: number; menuItems: number; promos: number }> {
  const batch = writeBatch(db);

  MENU_CATEGORIES.forEach((cat, idx) => {
    const ref = doc(db, 'categories', cat.id);
    batch.set(ref, {
      id: cat.id,
      name: cat.name,
      urduName: cat.urduName,
      icon: cat.icon,
      description: cat.description,
      sortOrder: idx,
      updatedAt: serverTimestamp(),
    });
  });

  MENU_ITEMS.forEach((item) => {
    const ref = doc(db, 'menuItems', item.id);
    batch.set(
      ref,
      stripUndefined({
        id: item.id,
        name: item.name,
        urduName: item.urduName || item.name,
        description: item.description,
        urduDescription: item.urduDescription,
        price: item.price,
        category: item.category,
        image: item.image,
        fallbackCategory: item.fallbackCategory,
        isSpicy: Boolean(item.isSpicy),
        isVegetarian: Boolean(item.isVegetarian),
        isBestseller: Boolean(item.isBestseller),
        isFeaturedDeal: Boolean(item.isFeaturedDeal),
        isAvailable: true,
        dealItems: item.dealItems,
        customizable: Boolean(item.customizable),
        customizationType: item.customizationType,
        availableSizes: item.availableSizes,
        updatedAt: serverTimestamp(),
      })
    );
  });

  const promos: Omit<PromoRecord, 'updatedAt'>[] = [
    {
      code: 'SLICE20',
      discountPercent: 20,
      freeDelivery: false,
      minSubtotal: 500,
      description: '20% off sample discount on orders of Rs. 500 or more',
      isActive: true,
    },
    {
      code: 'FREEDEL',
      discountPercent: 0,
      freeDelivery: true,
      minSubtotal: 400,
      description: 'Free Chowk Marley delivery on orders of Rs. 400 or more',
      isActive: true,
    },
  ];

  promos.forEach((p) => {
    const ref = doc(db, 'promos', p.code);
    batch.set(ref, { ...p, updatedAt: serverTimestamp() });
  });

  try {
    await batch.commit();
    return { categories: MENU_CATEGORIES.length, menuItems: MENU_ITEMS.length, promos: promos.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalog_seed');
  }
}

// ------------------------------------------------------------------
// Admin Menu & Promo CRUD
// ------------------------------------------------------------------
export async function saveMenuItem(item: ManagedMenuItem): Promise<void> {
  const cleanId = item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60);
  const ref = doc(db, 'menuItems', cleanId);
  try {
    await setDoc(
      ref,
      stripUndefined({
        id: cleanId,
        name: item.name.trim().slice(0, 100),
        urduName: (item.urduName || item.name).trim().slice(0, 120),
        description: item.description.trim().slice(0, 400),
        urduDescription: item.urduDescription?.trim().slice(0, 400),
        price: Math.max(1, Math.round(Number(item.price) || 100)),
        category: item.category,
        image: item.image.trim().slice(0, 500),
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
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `menuItems/${cleanId}`);
  }
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'menuItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `menuItems/${itemId}`);
  }
}

export async function fetchPromosAdmin(): Promise<PromoRecord[]> {
  try {
    const q = query(collection(db, 'promos'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PromoRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'promos');
  }
}

export async function savePromo(promo: Omit<PromoRecord, 'updatedAt'>): Promise<void> {
  const code = promo.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  try {
    await setDoc(doc(db, 'promos', code), {
      code,
      discountPercent: Math.max(0, Math.min(90, Number(promo.discountPercent) || 0)),
      freeDelivery: Boolean(promo.freeDelivery),
      minSubtotal: Math.max(0, Math.min(50000, Number(promo.minSubtotal) || 0)),
      description: promo.description.trim().slice(0, 160),
      isActive: Boolean(promo.isActive),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promos/${code}`);
  }
}

export async function deletePromo(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promos', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promos/${code}`);
  }
}

// ------------------------------------------------------------------
// Express Server Validation Calls
// ------------------------------------------------------------------
export async function validatePromoWithServer(code: string, subtotal: number): Promise<PromoApiResult> {
  const res = await fetch('/api/promos/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, subtotal }),
  });
  return (await res.json()) as PromoApiResult;
}

export async function validateOrderWithServer(
  idToken: string,
  payload: {
    items: CartItem[];
    orderType: 'delivery' | 'pickup';
    customerName: string;
    contactNumber: string;
    deliveryAddress: string;
    voucherCode?: string;
  }
): Promise<ServerValidatedOrderResponse> {
  const apiItems = payload.items.map((it) => {
    const cust = it.customization;
    if (cust?.type === 'pizza') {
      return {
        menuItemId: it.menuItem.id,
        quantity: it.quantity,
        customization: {
          type: 'pizza' as const,
          sizeId: cust.sizeId,
          crust: cust.crust,
          cheeseLevel: cust.cheeseLevel,
          selectedToppingIds: cust.selectedToppings.map((t) => t.id),
          summary: it.customizationSummary || '',
        },
      };
    }
    if (cust?.type === 'burger') {
      return {
        menuItemId: it.menuItem.id,
        quantity: it.quantity,
        customization: {
          type: 'burger' as const,
          patty: cust.patty,
          extraCheese: cust.extraCheese,
          extraSauce: cust.extraSauce,
          summary: it.customizationSummary || '',
        },
      };
    }
    if (cust?.type === 'shawarma') {
      return {
        menuItemId: it.menuItem.id,
        quantity: it.quantity,
        customization: {
          type: 'shawarma' as const,
          extraCheese: cust.extraCheese,
          summary: it.customizationSummary || '',
        },
      };
    }
    return {
      menuItemId: it.menuItem.id,
      quantity: it.quantity,
      customization: { summary: it.customizationSummary || '' },
    };
  });

  const res = await fetch('/api/orders/validate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      orderType: payload.orderType,
      customerName: payload.customerName,
      contactNumber: payload.contactNumber,
      deliveryAddress: payload.deliveryAddress,
      voucherCode: payload.voucherCode || undefined,
      items: apiItems,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Order validation failed on server.');
  }
  return data as ServerValidatedOrderResponse;
}

export async function fetchAdminSummaryWithServer(idToken: string): Promise<AdminSummaryResponse> {
  const res = await fetch('/api/admin/summary', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load admin API summary.');
  }
  return data as AdminSummaryResponse;
}

// ------------------------------------------------------------------
// Orders Persistence & Live Subscriptions
// ------------------------------------------------------------------
export async function createPersistedOrder(params: {
  validated: ServerValidatedOrderResponse;
  customerUid: string;
  customerEmail?: string;
  customerName: string;
  contactNumber: string;
  nearbyLandmark?: string;
  additionalInstructions?: string;
  liveCoordinates?: { lat: number; lng: number; isGpsLive: boolean };
}): Promise<PersistedOrderRecord> {
  const { validated } = params;
  const orderPayload = stripUndefined({
    orderNumber: validated.orderNumber,
    customerUid: params.customerUid,
    customerEmail: params.customerEmail,
    customerName: params.customerName.trim().slice(0, 100),
    contactNumber: params.contactNumber.trim().slice(0, 24),
    orderType: validated.orderType,
    deliveryAddress: validated.deliveryAddress.trim().slice(0, 300),
    nearbyLandmark: params.nearbyLandmark?.trim() ? params.nearbyLandmark.trim().slice(0, 160) : undefined,
    additionalInstructions: params.additionalInstructions?.trim()
      ? params.additionalInstructions.trim().slice(0, 300)
      : undefined,
    liveCoordinates: params.liveCoordinates
      ? {
          lat: Number(params.liveCoordinates.lat),
          lng: Number(params.liveCoordinates.lng),
          isGpsLive: Boolean(params.liveCoordinates.isGpsLive),
        }
      : undefined,
    paymentMethod: validated.paymentMethod,
    items: validated.items,
    subtotal: validated.subtotal,
    deliveryFee: validated.deliveryFee,
    discount: validated.discount,
    voucherCode: validated.voucherCode || undefined,
    total: validated.total,
    serverValidated: true,
    status: 'confirmed',
    progressPercent: 20,
    estimatedDeliveryMinutes: validated.estimatedDeliveryMinutes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    const docRef = await addDoc(collection(db, 'orders'), orderPayload);
    return {
      ...(orderPayload as unknown as PersistedOrderRecord),
      id: docRef.id,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'orders');
  }
}

export function subscribeCustomerOrders(
  customerUid: string,
  onOrders: (orders: PersistedOrderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('customerUid', '==', customerUid),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<PersistedOrderRecord, 'id'>),
        id: d.id,
      }));
      onOrders(list);
    },
    (error) => {
      console.error('Customer orders listener error:', error);
      if (onError) onError(error);
    }
  );
}

export function subscribeAllOrdersAdmin(
  onOrders: (orders: PersistedOrderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<PersistedOrderRecord, 'id'>),
        id: d.id,
      }));
      onOrders(list);
    },
    (error) => {
      console.error('Admin orders listener error:', error);
      if (onError) onError(error);
    }
  );
}

export async function updateOrderStatusAdmin(
  orderId: string,
  status: 'confirmed' | 'preparing' | 'baking' | 'on_the_way' | 'delivered' | 'cancelled'
): Promise<void> {
  const progressMap: Record<typeof status, number> = {
    confirmed: 20,
    preparing: 40,
    baking: 60,
    on_the_way: 80,
    delivered: 100,
    cancelled: 0,
  };
  const etaMap: Record<typeof status, number> = {
    confirmed: 25,
    preparing: 20,
    baking: 15,
    on_the_way: 8,
    delivered: 0,
    cancelled: 0,
  };
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      progressPercent: progressMap[status],
      estimatedDeliveryMinutes: etaMap[status],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function cancelOrderCustomer(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      progressPercent: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}
