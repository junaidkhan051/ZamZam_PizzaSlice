import React, { useEffect, useState, useMemo } from 'react';
import {
  X,
  ClipboardList,
  UtensilsCrossed,
  Tag,
  Server,
  Plus,
  Trash2,
  Edit3,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Search,
  RefreshCw,
  Users,
  BarChart3,
  Eye,
  LogOut,
  Star,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationBell } from './NotificationBell';
import {
  subscribeAllOrdersAdmin,
  updateOrderStatusAdmin,
  fetchMenuItems,
  saveMenuItem,
  deleteMenuItem,
  fetchPromosAdmin,
  savePromo,
  deletePromo,
  fetchAdminSummary,
  fetchUsersAdmin,
  createUserAdmin,
  updateUserAdmin,
  fetchReviewsAdmin,
  moderateReviewAdmin,
  deleteReviewAdmin,
  formatOrderTimestamp,
  type PersistedOrderRecord,
  type ManagedMenuItem,
  type PromoRecord,
  type AdminSummaryResponse,
  type ManagedUserRecord,
  type ReviewRecord,
} from '../services/api';
import { ManagerDashboard } from './ManagerDashboard';
import { FALLBACK_IMAGES } from '../data/menuData';
import type { CategoryInfo, MenuCategoryId } from '../types/pizza';
import { formatPrice } from '../utils/currency';

interface Props {
  categories: CategoryInfo[];
  isOpen: boolean;
  onClose: () => void;
  onCatalogChanged: () => void;
  fullPage?: boolean;
  onPreviewStorefront?: () => void;
}

type AdminTab = 'orders' | 'menu' | 'promos' | 'users' | 'reviews' | 'operations' | 'mern';

const ORDER_STATUSES = ['confirmed', 'preparing', 'baking', 'on_the_way', 'delivered', 'cancelled'] as const;
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  confirmed: ['confirmed', 'preparing', 'cancelled'],
  preparing: ['preparing', 'baking', 'cancelled'],
  baking: ['baking', 'on_the_way', 'cancelled'],
  on_the_way: ['on_the_way', 'delivered', 'cancelled'],
  delivered: ['delivered'],
  cancelled: ['cancelled'],
};

export const AdminDashboard: React.FC<Props> = ({
  categories,
  isOpen,
  onClose,
  onCatalogChanged,
  fullPage = false,
  onPreviewStorefront,
}) => {
  const { isAdmin, user, signOut } = useAuth();
  const [tab, setTab] = useState<AdminTab>('orders');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [usersList, setUsersList] = useState<ManagedUserRecord[]>([]);
  const [reviewsList, setReviewsList] = useState<ReviewRecord[]>([]);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'manager' as 'customer' | 'manager' | 'admin',
    phone: '',
  });

  // Orders state
  const [orders, setOrders] = useState<PersistedOrderRecord[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Menu state
  const [menuItems, setMenuItems] = useState<ManagedMenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [editingItem, setEditingItem] = useState<Partial<ManagedMenuItem> | null>(null);

  // Promos state
  const [promos, setPromos] = useState<PromoRecord[]>([]);
  const [newPromo, setNewPromo] = useState({
    code: '',
    discountPercent: 10,
    freeDelivery: false,
    minSubtotal: 500,
    maxDiscount: null as number | null,
    description: '',
    isActive: true,
    expiresAt: null as string | null,
    usageLimit: null as number | null,
    perUserLimit: null as number | null,
  });

  // Live API summary
  const [apiSummary, setApiSummary] = useState<AdminSummaryResponse | null>(null);
  const [apiLoading, setApiLoading] = useState(false);

  const showBanner = (type: 'ok' | 'err', msg: string) => {
    setBanner({ type, msg });
    if (type === 'ok') {
      setTimeout(() => setBanner(null), 4000);
    }
  };

  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    const unsub = subscribeAllOrdersAdmin(
      (list, total) => { setOrders(list); setOrdersTotal(total); },
      (err) => showBanner('err', err instanceof Error ? err.message : 'Order stream error')
    );
    return () => unsub();
  }, [isOpen, isAdmin]);

  const loadMenuAndPromos = async () => {
    setMenuLoading(true);
    try {
      const [items, promoList, users, reviews] = await Promise.all([
        fetchMenuItems(true),
        fetchPromosAdmin(),
        fetchUsersAdmin(),
        fetchReviewsAdmin(),
      ]);
      setMenuItems(items);
      setPromos(promoList);
      setUsersList(users);
      setReviewsList(reviews);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Failed to load catalog');
    } finally {
      setMenuLoading(false);
    }
  };

  const loadApiSummary = async () => {
    setApiLoading(true);
    try {
      const data = await fetchAdminSummary();
      setApiSummary(data);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not fetch MERN admin summary');
    } finally {
      setApiLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    void loadMenuAndPromos();
    void loadApiSummary();
  }, [isOpen, isAdmin]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.contactNumber.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
    );
  }, [menuItems, menuSearch]);

  const revenueTotal = apiSummary?.orders.deliveredRevenue || 0;

  if (!isOpen || !isAdmin) return null;

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.id || !editingItem.name || !editingItem.description) {
      showBanner('err', 'Item ID, name, and description are required.');
      return;
    }
    try {
      const cat = (editingItem.category || 'pizza') as MenuCategoryId;
      await saveMenuItem({
        id: editingItem.id,
        name: editingItem.name,
        urduName: editingItem.urduName || editingItem.name,
        description: editingItem.description,
        price: Number(editingItem.price) || 100,
        category: cat,
        image: editingItem.image?.trim() || FALLBACK_IMAGES.pizza,
        fallbackCategory: editingItem.fallbackCategory || 'pizza',
        isAvailable: editingItem.isAvailable !== false,
        isSpicy: Boolean(editingItem.isSpicy),
        isBestseller: Boolean(editingItem.isBestseller),
        isVegetarian: Boolean(editingItem.isVegetarian),
        customizable: Boolean(editingItem.customizable),
        customizationType: editingItem.customizationType || 'standard',
        availableSizes: editingItem.availableSizes,
        dealItems: editingItem.dealItems,
        isFeaturedDeal: Boolean(editingItem.isFeaturedDeal),
        urduDescription: editingItem.urduDescription,
      });
      setEditingItem(null);
      showBanner('ok', 'Menu item saved to MongoDB.');
      await loadMenuAndPromos();
      onCatalogChanged();
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Failed to save item.');
    }
  };

  const handleToggleAvailable = async (item: ManagedMenuItem) => {
    try {
      await saveMenuItem({ ...item, isAvailable: !(item.isAvailable !== false) });
      await loadMenuAndPromos();
      onCatalogChanged();
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Toggle failed.');
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!window.confirm(`Delete menu item ${id}? This cannot be undone.`)) return;
    try {
      await deleteMenuItem(id);
      showBanner('ok', `Deleted item ${id}.`);
      await loadMenuAndPromos();
      onCatalogChanged();
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromo.code.trim() || !newPromo.description.trim()) {
      showBanner('err', 'Promo code and description are required.');
      return;
    }
    try {
      await savePromo(newPromo);
      setNewPromo({ code: '', discountPercent: 10, freeDelivery: false, minSubtotal: 500, maxDiscount: null, description: '', isActive: true, expiresAt: null, usageLimit: null, perUserLimit: null });
      showBanner('ok', 'Promo code saved.');
      await loadMenuAndPromos();
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not save promo.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUserAdmin(newUserForm);
      setNewUserForm({ name: '', email: '', password: '', role: 'manager', phone: '' });
      showBanner('ok', 'Account created successfully.');
      const users = await fetchUsersAdmin();
      setUsersList(users);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not create user.');
    }
  };

  const handleUpdateUser = async (userId: string, updates: { role?: 'customer' | 'manager' | 'admin'; isActive?: boolean }) => {
    try {
      const updated = await updateUserAdmin(userId, updates);
      setUsersList((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updated } : u)));
      showBanner('ok', 'User permissions updated.');
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not update user.');
    }
  };

  return (
    <div
      className={
        fullPage
          ? 'min-h-screen bg-[#FFF9F2] flex flex-col'
          : 'fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in'
      }
    >
      <div
        className={
          fullPage
            ? 'w-full flex-1 flex flex-col'
            : 'relative w-full max-w-6xl bg-[#FFF9F2] rounded-3xl shadow-2xl border border-amber-200 flex flex-col max-h-[94vh] overflow-hidden'
        }
      >
        {/* Top Bar */}
        <div className="bg-[#171717] px-6 py-4 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-700 text-white flex items-center justify-center font-black text-lg border border-amber-400/40">
              🍕
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold font-serif">Zam Zam Admin Control Panel</h2>
                <span className="px-2 py-0.5 rounded-full bg-red-600/30 text-amber-300 border border-amber-400/30 text-[10px] font-bold uppercase">
                  Administrator
                </span>
              </div>
              <p className="text-xs text-stone-300">Signed in as {user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell dark />
            {onPreviewStorefront && (
              <button
                type="button"
                onClick={onPreviewStorefront}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Storefront</span>
              </button>
            )}
            {fullPage ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                aria-label="Close admin dashboard"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="px-6 py-3 bg-white border-b border-amber-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Total Orders</div>
            <div className="text-xl font-bold font-mono text-stone-900 mt-0.5">{apiSummary?.orders.totalOrders ?? ordersTotal}</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Active Queue</div>
            <div className="text-xl font-bold font-mono text-red-700 mt-0.5">
              {apiSummary?.orders.activeOrders ?? orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Delivered Revenue (PKR)</div>
            <div className="text-xl font-bold font-mono text-emerald-700 mt-0.5">{formatPrice(revenueTotal)}</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">MongoDB Menu Items</div>
            <div className="text-xl font-bold font-mono text-stone-900 mt-0.5">{menuItems.length}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 bg-white border-b border-amber-100 flex items-center gap-2 overflow-x-auto scrollbar-none">
          {[
            { id: 'orders', label: 'Orders Queue', icon: ClipboardList },
            { id: 'menu', label: 'Menu Manager', icon: UtensilsCrossed },
            { id: 'promos', label: 'Promo Codes', icon: Tag },
            { id: 'users', label: `Users & Roles (${usersList.length})`, icon: Users },
            { id: 'reviews', label: `Reviews (${reviewsList.length})`, icon: Star },
            { id: 'operations', label: 'Manager Operations', icon: BarChart3 },
            { id: 'mern', label: 'System & API', icon: Server },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as AdminTab)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                  tab === t.id ? 'bg-red-700 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {banner && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                banner.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {banner.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{banner.msg}</span>
            </div>
          )}

          {/* TAB 1: ORDERS QUEUE */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, name, phone..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-700"
                  />
                </div>
                <select
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-stone-200 rounded-xl font-semibold text-stone-700"
                >
                  <option value="all">All Statuses</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace('_', ' ').toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-12 text-center text-xs text-stone-500">
                  No matching orders found yet.
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Items</th>
                        <th className="px-4 py-3">Total (PKR)</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-amber-50/40">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-stone-900">#{ord.orderNumber}</div>
                            <div className="text-[11px] text-stone-500">{formatOrderTimestamp(ord.createdAt)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-stone-900">{ord.customerName}</div>
                            <div className="text-[11px] text-stone-500">{ord.contactNumber} · {ord.orderType}</div>
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            {(ord.items || []).map((it, idx) => (
                              <div key={idx} className="truncate text-stone-700">
                                {it.quantity}x {it.name}
                              </div>
                            ))}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-red-700 whitespace-nowrap">
                            {formatPrice(ord.total)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              value={ord.status}
                              onChange={async (e) => {
                                try {
                                  await updateOrderStatusAdmin(ord.id, e.target.value as (typeof ORDER_STATUSES)[number]);
                                  showBanner('ok', `Order #${ord.orderNumber} updated to ${e.target.value}.`);
                                } catch (err) {
                                  showBanner('err', err instanceof Error ? err.message : 'Status update failed.');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold"
                            >
                              {ORDER_STATUSES.filter((s) => ALLOWED_TRANSITIONS[ord.status]?.includes(s)).map((s) => (
                                <option key={s} value={s}>
                                  {s.replace('_', ' ')}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MENU MANAGER */}
          {tab === 'menu' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Filter menu items..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-200 rounded-xl"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({
                        id: '',
                        name: '',
                        urduName: '',
                        description: '',
                        price: 500,
                        category: 'pizza',
                        image: FALLBACK_IMAGES.pizza,
                        fallbackCategory: 'pizza',
                        isAvailable: true,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                MongoDB is the single source of truth. Menu prices, availability, new items, and promos saved here are used immediately by checkout.
              </div>

              {editingItem && (
                <form onSubmit={handleSaveItem} className="bg-white p-5 rounded-2xl border border-amber-300 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-serif font-bold text-sm text-stone-900">
                      {editingItem.id ? 'Edit Menu Item' : 'Create Menu Item'}
                    </h4>
                    <button type="button" onClick={() => setEditingItem(null)} className="text-xs text-stone-500 hover:text-stone-800">
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      placeholder="Item ID (e.g. pz-tikka-special)"
                      value={editingItem.id || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, id: e.target.value })}
                      className="px-3 py-2 border border-stone-300 rounded-xl font-mono"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Item Name (English)"
                      value={editingItem.name || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                      className="px-3 py-2 border border-stone-300 rounded-xl"
                      required
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Base Price (PKR)"
                      value={editingItem.price ?? 500}
                      onChange={(e) => setEditingItem({ ...editingItem, price: Number(e.target.value) })}
                      className="px-3 py-2 border border-stone-300 rounded-xl font-mono"
                      required
                    />
                    <select
                      value={editingItem.category || 'pizza'}
                      onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value as MenuCategoryId })}
                      className="px-3 py-2 border border-stone-300 rounded-xl"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Urdu Name"
                      value={editingItem.urduName || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, urduName: e.target.value })}
                      className="px-3 py-2 border border-stone-300 rounded-xl"
                    />
                    <input
                      type="text"
                      placeholder="Image URL"
                      value={editingItem.image || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, image: e.target.value })}
                      className="px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                  <textarea
                    placeholder="Description"
                    value={editingItem.description || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
                    rows={2}
                    required
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-4 text-xs">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editingItem.isAvailable !== false}
                          onChange={(e) => setEditingItem({ ...editingItem, isAvailable: e.target.checked })}
                        />
                        <span>Available</span>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(editingItem.isBestseller)}
                          onChange={(e) => setEditingItem({ ...editingItem, isBestseller: e.target.checked })}
                        />
                        <span>Best Seller</span>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(editingItem.isSpicy)}
                          onChange={(e) => setEditingItem({ ...editingItem, isSpicy: e.target.checked })}
                        />
                        <span>Spicy</span>
                      </label>
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-bold">
                      Save to MongoDB
                    </button>
                  </div>
                </form>
              )}

              {menuLoading ? (
                <div className="py-12 text-center text-stone-500 text-xs">Loading MongoDB catalog...</div>
              ) : menuItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-amber-300 p-12 text-center space-y-3">
                  <div className="text-sm font-bold text-stone-800">MongoDB catalog is empty</div>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    Run npm run seed in the project root to insert all 15 categories, 68 menu items, and promo codes into MongoDB.
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Price</th>
                        <th className="px-4 py-3">Availability</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredMenu.map((it) => (
                        <tr key={it.id} className="hover:bg-amber-50/40">
                          <td className="px-4 py-2.5">
                            <div className="font-bold text-stone-900">{it.name}</div>
                            <div className="text-[10px] font-mono text-stone-400">{it.id}</div>
                          </td>
                          <td className="px-4 py-2.5 text-stone-600">{it.category}</td>
                          <td className="px-4 py-2.5 font-mono font-bold text-red-700">{formatPrice(it.price)}</td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={() => handleToggleAvailable(it)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                it.isAvailable !== false
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-stone-100 text-stone-500 border-stone-200'
                              }`}
                            >
                              {it.isAvailable !== false ? 'In Stock' : 'Hidden'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setEditingItem(it)}
                              className="p-1.5 text-stone-600 hover:text-red-700"
                              title="Edit"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(it.id)}
                              className="p-1.5 text-stone-400 hover:text-red-700"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PROMOS */}
          {tab === 'promos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleAddPromo} className="lg:col-span-5 bg-white p-5 rounded-2xl border border-stone-200 space-y-3 text-xs h-fit">
                <h4 className="font-serif font-bold text-sm text-stone-900">Add or Update Promo</h4>
                <input
                  type="text"
                  placeholder="Code (e.g. ZAMZAM15)"
                  value={newPromo.code}
                  onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono uppercase"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">Discount %</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={newPromo.discountPercent}
                      onChange={(e) => setNewPromo({ ...newPromo, discountPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">Min Subtotal (PKR)</label>
                    <input
                      type="number"
                      min={0}
                      value={newPromo.minSubtotal}
                      onChange={(e) => setNewPromo({ ...newPromo, minSubtotal: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Short description"
                  value={newPromo.description}
                  onChange={(e) => setNewPromo({ ...newPromo, description: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  required
                />
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newPromo.freeDelivery}
                      onChange={(e) => setNewPromo({ ...newPromo, freeDelivery: e.target.checked })}
                    />
                    <span>Free Delivery</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newPromo.isActive}
                      onChange={(e) => setNewPromo({ ...newPromo, isActive: e.target.checked })}
                    />
                    <span>Active</span>
                  </label>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-red-700 text-white font-bold">
                  Save Promo Code
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {promos.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-10 text-center text-xs text-stone-500">
                    No promo codes stored in MongoDB yet. Run npm run seed or add one on the left.
                  </div>
                ) : (
                  promos.map((p) => (
                    <div key={p.code} className="bg-white p-4 rounded-2xl border border-stone-200 flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-stone-900">{p.code}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              p.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'
                            }`}
                          >
                            {p.isActive ? 'ACTIVE' : 'PAUSED'}
                          </span>
                        </div>
                        <div className="text-xs text-stone-600 mt-0.5">{p.description}</div>
                        <div className="text-[11px] font-mono text-stone-400 mt-0.5">
                          {p.discountPercent}% off · Free Delivery: {p.freeDelivery ? 'Yes' : 'No'} · Min {formatPrice(p.minSubtotal)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete promo ${p.code}?`)) return;
                          await deletePromo(p.code);
                          await loadMenuAndPromos();
                        }}
                        className="p-2 text-stone-400 hover:text-red-700"
                        title="Delete promo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: USERS & ROLES */}
          {tab === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <form onSubmit={handleCreateUser} className="bg-white p-5 rounded-2xl border border-amber-100 space-y-3 h-fit">
                <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-red-700" />
                  Create Staff / Manager Account
                </h3>
                <input
                  required
                  placeholder="Full Name"
                  value={newUserForm.name}
                  onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="email"
                  placeholder="Email Address"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="password"
                  minLength={8}
                  placeholder="Password (min 8 chars)"
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value as 'customer' | 'manager' | 'admin' })}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold"
                  >
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                    <option value="customer">Customer</option>
                  </select>
                  <input
                    placeholder="Phone (optional)"
                    value={newUserForm.phone}
                    onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold">
                  Create Account
                </button>
              </form>

              <div className="lg:col-span-2 bg-white rounded-2xl border border-amber-100 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[11px]">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-stone-50/60">
                        <td className="py-3 px-4">
                          <div className="font-bold text-stone-900">{u.name}</div>
                          <div className="text-[11px] text-stone-500">{u.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={u.role}
                            disabled={u.id === user?.id}
                            onChange={(e) => void handleUpdateUser(u.id, { role: e.target.value as 'customer' | 'manager' | 'admin' })}
                            className="rounded-lg border border-stone-200 px-2 py-1 text-xs font-bold bg-white disabled:opacity-60"
                          >
                            <option value="customer">customer</option>
                            <option value="manager">manager</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.isActive !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                            {u.isActive !== false ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {u.id !== user?.id && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateUser(u.id, { isActive: u.isActive === false })}
                              className="px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-[11px] font-bold"
                            >
                              {u.isActive !== false ? 'Disable' : 'Enable'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: REVIEWS MODERATION */}
          {tab === 'reviews' && (
            <div className="space-y-3">
              {reviewsList.length === 0 ? (
                <div className="bg-white rounded-2xl border border-amber-100 p-8 text-center text-xs text-stone-400">
                  No customer reviews submitted yet.
                </div>
              ) : (
                reviewsList.map((r) => (
                  <div key={r._id} className="bg-white rounded-2xl border border-amber-100 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-stone-900">
                        {r.userName} · <span className="text-red-700">{r.menuItemId}</span> · <span className="text-amber-600">{'★'.repeat(r.rating)}</span>
                      </div>
                      {r.comment && <p className="text-xs text-stone-600 mt-1">{r.comment}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = await moderateReviewAdmin(r._id, !r.isApproved);
                          setReviewsList((prev) => prev.map((x) => (x._id === r._id ? updated : x)));
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-bold ${
                          r.isApproved ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {r.isApproved ? 'Approved' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteReviewAdmin(r._id);
                          setReviewsList((prev) => prev.filter((x) => x._id !== r._id));
                        }}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: MANAGER OPERATIONS */}
          {tab === 'operations' && (
            <ManagerDashboard embedded onCatalogChanged={onCatalogChanged} />
          )}

          {/* TAB 4: MERN BACKEND & LIVE API */}
          {tab === 'mern' && (
            <div className="space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-serif font-bold text-base text-stone-900">
                      Live Express API Status
                    </h4>
                    <p className="text-xs text-stone-500">
                      Authenticated with a JWT httpOnly cookie. This dashboard, checkout, menu, promos, and orders all use MongoDB through Express.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadApiSummary}
                    disabled={apiLoading}
                    className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${apiLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {apiSummary && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
                    <div className="p-3 rounded-xl bg-[#FFF9F2] border border-amber-100">
                      <div className="text-stone-500 text-[11px]">Active Database</div>
                      <div className="font-bold text-stone-900 mt-0.5">{apiSummary.architecture.activeDatabase}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FFF9F2] border border-amber-100">
                      <div className="text-stone-500 text-[11px]">MongoDB Catalog Items</div>
                      <div className="font-mono font-bold text-stone-900 mt-0.5">{apiSummary.catalogCount} SKUs</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FFF9F2] border border-amber-100">
                      <div className="text-stone-500 text-[11px]">Active Promos</div>
                      <div className="font-mono font-bold text-emerald-700 mt-0.5">
                        {apiSummary.activePromos.join(', ')}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-[#171717] text-stone-100 p-5 rounded-2xl space-y-3 text-xs">
                <div className="text-amber-400 font-bold uppercase tracking-wider text-[11px]">
                  MERN Stack Endpoints (server/src/)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono text-[11px]">
                  {[
                    'GET  /api/health              — Server & MongoDB health',
                    'GET  /api/menu                — Query menu items & filters',
                    'POST /api/auth/register       — Customer signup (bcrypt + JWT)',
                    'POST /api/auth/login          — Customer / admin login',
                    'POST /api/promos/validate     — Server-side promo check',
                    'POST /api/orders              — Validated order creation',
                    'GET  /api/orders/mine         — Customer order history',
                    'PATCH /api/admin/orders/:id   — Admin order status update',
                    'POST /api/admin/menu          — Admin create menu item',
                    'PATCH /api/admin/menu/:id     — Admin update menu item',
                  ].map((line, idx) => (
                    <div key={idx} className="bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-stone-200">
                      {line}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-stone-400 font-sans pt-1">
                  Run the full MERN app from the project root with <code className="text-amber-300">npm install</code>, <code className="text-amber-300">npm run seed</code>, and <code className="text-amber-300">npm run dev</code> after setting <code className="text-amber-300">MONGO_URI</code> and <code className="text-amber-300">JWT_SECRET</code> in <code className="text-amber-300">.env</code>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
