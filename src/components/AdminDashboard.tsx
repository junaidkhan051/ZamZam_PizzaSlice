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
  Database,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Search,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  subscribeAllOrdersAdmin,
  updateOrderStatusAdmin,
  fetchMenuItems,
  saveMenuItem,
  deleteMenuItem,
  seedInitialCatalog,
  fetchPromosAdmin,
  savePromo,
  deletePromo,
  fetchAdminSummaryWithServer,
  formatOrderTimestamp,
  type PersistedOrderRecord,
  type ManagedMenuItem,
  type PromoRecord,
  type AdminSummaryResponse,
} from '../services/firestoreService';
import { MENU_CATEGORIES, FALLBACK_IMAGES } from '../data/menuData';
import type { MenuCategoryId } from '../types/pizza';
import { formatPrice } from '../utils/currency';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCatalogChanged: () => void;
}

type AdminTab = 'orders' | 'menu' | 'promos' | 'mern';

const ORDER_STATUSES = ['confirmed', 'preparing', 'baking', 'on_the_way', 'delivered', 'cancelled'] as const;

export const AdminDashboard: React.FC<Props> = ({ isOpen, onClose, onCatalogChanged }) => {
  const { isAdmin, getIdToken, user } = useAuth();
  const [tab, setTab] = useState<AdminTab>('orders');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Orders state
  const [orders, setOrders] = useState<PersistedOrderRecord[]>([]);
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Menu state
  const [menuItems, setMenuItems] = useState<ManagedMenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [editingItem, setEditingItem] = useState<Partial<ManagedMenuItem> | null>(null);

  // Promos state
  const [promos, setPromos] = useState<PromoRecord[]>([]);
  const [newPromo, setNewPromo] = useState({
    code: '',
    discountPercent: 10,
    freeDelivery: false,
    minSubtotal: 500,
    description: '',
    isActive: true,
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
      (list) => setOrders(list),
      (err) => showBanner('err', err instanceof Error ? err.message : 'Order stream error')
    );
    return () => unsub();
  }, [isOpen, isAdmin]);

  const loadMenuAndPromos = async () => {
    setMenuLoading(true);
    try {
      const [items, promoList] = await Promise.all([fetchMenuItems(true), fetchPromosAdmin()]);
      setMenuItems(items);
      setPromos(promoList);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Failed to load catalog');
    } finally {
      setMenuLoading(false);
    }
  };

  const loadApiSummary = async () => {
    setApiLoading(true);
    try {
      const token = await getIdToken();
      const data = await fetchAdminSummaryWithServer(token);
      setApiSummary(data);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not fetch Express admin summary');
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

  const revenueTotal = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled').reduce((sum, o) => sum + (o.total || 0), 0),
    [orders]
  );

  if (!isOpen || !isAdmin) return null;

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const counts = await seedInitialCatalog();
      showBanner('ok', `Seeded ${counts.categories} categories, ${counts.menuItems} menu items, and ${counts.promos} promo codes.`);
      await loadMenuAndPromos();
      onCatalogChanged();
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Seed failed.');
    } finally {
      setSeeding(false);
    }
  };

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
      });
      setEditingItem(null);
      showBanner('ok', 'Menu item saved to Firestore.');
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
      setNewPromo({ code: '', discountPercent: 10, freeDelivery: false, minSubtotal: 500, description: '', isActive: true });
      showBanner('ok', 'Promo code saved.');
      await loadMenuAndPromos();
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not save promo.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-6xl bg-[#FFF9F2] rounded-3xl shadow-2xl border border-amber-200 flex flex-col max-h-[94vh] overflow-hidden">
        {/* Top Bar */}
        <div className="bg-[#171717] px-6 py-4 text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold font-serif">Zam Zam Admin Dashboard</h2>
            <p className="text-xs text-stone-300">Signed in as {user?.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            aria-label="Close admin dashboard"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="px-6 py-3 bg-white border-b border-amber-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Total Orders</div>
            <div className="text-xl font-bold font-mono text-stone-900 mt-0.5">{orders.length}</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Active Queue</div>
            <div className="text-xl font-bold font-mono text-red-700 mt-0.5">
              {orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Order Value (PKR)</div>
            <div className="text-xl font-bold font-mono text-emerald-700 mt-0.5">{formatPrice(revenueTotal)}</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#FFF9F2] border border-amber-100">
            <div className="text-stone-500 text-[11px] font-medium">Firestore Menu Items</div>
            <div className="text-xl font-bold font-mono text-stone-900 mt-0.5">{menuItems.length}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 bg-white border-b border-amber-100 flex items-center gap-2 overflow-x-auto scrollbar-none">
          {[
            { id: 'orders', label: 'Orders Queue', icon: ClipboardList },
            { id: 'menu', label: 'Menu Manager', icon: UtensilsCrossed },
            { id: 'promos', label: 'Promo Codes', icon: Tag },
            { id: 'mern', label: 'MERN Backend', icon: Server },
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
                              {ORDER_STATUSES.map((s) => (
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
                    disabled={seeding}
                    onClick={handleSeedCatalog}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-xs flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                    <span>{menuItems.length === 0 ? 'Seed Initial Menu' : 'Re-sync Sample Catalog'}</span>
                  </button>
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
                Note: Live Express price validation verifies checkout totals strictly against the server catalog (or MongoDB in the companion MERN backend). New custom IDs added here will display in the menu immediately; add them to the server catalog before live checkout validation.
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
                      {MENU_CATEGORIES.map((c) => (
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
                      Save to Firestore
                    </button>
                  </div>
                </form>
              )}

              {menuLoading ? (
                <div className="py-12 text-center text-stone-500 text-xs">Loading Firestore catalog...</div>
              ) : menuItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-amber-300 p-12 text-center space-y-3">
                  <div className="text-sm font-bold text-stone-800">Firestore catalog is empty</div>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    Click &ldquo;Seed Initial Menu&rdquo; above to upload all 15 categories, sample PKR menu items, and promo codes into Firestore once.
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
                    No promo documents stored in Firestore yet. Seed the initial menu or add one on the left.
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
                      Authenticated via Firebase ID token verification; companion backend built with MongoDB, Mongoose, Express &amp; Node.js.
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
                      <div className="text-stone-500 text-[11px]">Server Validated Items</div>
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
                  Companion MERN Stack Endpoints (mern-backend/)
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
                  Run the companion MongoDB server locally via <code className="text-amber-300">cd mern-backend &amp;&amp; npm install &amp;&amp; npm run seed &amp;&amp; npm run dev</code> after setting <code className="text-amber-300">MONGO_URI</code> and <code className="text-amber-300">JWT_SECRET</code> in <code className="text-amber-300">.env</code>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
