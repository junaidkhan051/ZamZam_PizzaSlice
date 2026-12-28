import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Wallet,
  Package,
  Users,
  ClipboardList,
  MapPin,
  Phone,
  LogOut,
  RefreshCw,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  Store,
  Truck,
  Navigation,
  Save,
  Sparkles,
  Send,
  Bike,
  Building2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationBell } from './NotificationBell';
import {
  fetchManagerOverview,
  fetchManagerOrders,
  updateOrderStatusManager,
  fetchManagerInventory,
  updateManagerInventory,
  fetchManagerExpenses,
  createManagerExpense,
  deleteManagerExpense,
  fetchManagerStaff,
  createManagerStaff,
  updateManagerStaff,
  deleteManagerStaff,
  updateManagerBudget,
  askManagerAiInsights,
  fetchDispatchData,
  assignRiderToOrder,
  fetchSuppliersData,
  createSupplier,
  deleteSupplier,
  createPurchaseOrder,
  receivePurchaseOrder,
  formatOrderTimestamp,
  type ManagerOverviewResponse,
  type ManagerOrderRecord,
  type InventoryItemRecord,
  type ExpenseRecord,
  type ExpenseCategory,
  type StaffMemberRecord,
  type StaffRole,
  type StaffShift,
  type StaffStatus,
  type AiManagerInsightsResponse,
  type DispatchRiderRecord,
  type DispatchOrderRecord,
  type SupplierRecord,
  type PurchaseOrderRecord,
} from '../services/api';
import type { OrderStatus } from '../types/pizza';
import { formatPrice } from '../utils/currency';

interface Props {
  embedded?: boolean;
  onCatalogChanged?: () => void;
}

type ManagerTab = 'overview' | 'orders' | 'dispatch' | 'inventory' | 'expenses' | 'suppliers' | 'staff' | 'ai';

const ALLOWED_TRANSITIONS: Record<string, OrderStatus[]> = {
  confirmed: ['confirmed', 'preparing', 'cancelled'],
  preparing: ['preparing', 'baking', 'cancelled'],
  baking: ['baking', 'on_the_way', 'cancelled'],
  on_the_way: ['on_the_way', 'delivered', 'cancelled'],
  delivered: ['delivered'],
  cancelled: ['cancelled'],
};

const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'ingredients', label: 'Ingredients & Kitchen' },
  { value: 'utilities', label: 'Utilities (Gas/Elec)' },
  { value: 'salaries', label: 'Staff Salaries' },
  { value: 'rent', label: 'Rent' },
  { value: 'packaging', label: 'Boxes & Packaging' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'other', label: 'Other' },
];

const STAFF_ROLES: StaffRole[] = ['manager', 'chef', 'rider', 'cashier', 'helper', 'cleaner'];
const STAFF_SHIFTS: { value: StaffShift; label: string }[] = [
  { value: 'full_day', label: 'Full Day' },
  { value: 'morning', label: 'Morning' },
  { value: 'evening', label: 'Evening' },
  { value: 'night', label: 'Night' },
];

export const ManagerDashboard: React.FC<Props> = ({ embedded = false, onCatalogChanged }) => {
  const { user, signOut } = useAuth();
  const [tab, setTab] = useState<ManagerTab>('overview');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [overview, setOverview] = useState<ManagerOverviewResponse | null>(null);
  const [orders, setOrders] = useState<ManagerOrderRecord[]>([]);
  const [inventory, setInventory] = useState<InventoryItemRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [staff, setStaff] = useState<StaffMemberRecord[]>([]);

  // Filters
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'delivery' | 'pickup'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [invSearch, setInvSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'low' | 'out'>('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('all');

  // Budget form
  const [budgetForm, setBudgetForm] = useState({ dailyBudget: 15000, weeklyBudget: 90000, monthlyBudget: 350000 });
  const [savingBudget, setSavingBudget] = useState(false);

  // New Expense form
  const [newExpense, setNewExpense] = useState({
    title: '',
    category: 'ingredients' as ExpenseCategory,
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash' as 'cash' | 'bank' | 'card' | 'other',
    notes: '',
  });

  // New Staff form
  const [newStaff, setNewStaff] = useState({
    name: '',
    role: 'chef' as StaffRole,
    phone: '',
    shift: 'full_day' as StaffShift,
    monthlySalary: 30000,
    status: 'active' as StaffStatus,
    notes: '',
  });

  // AI Insights state
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReport, setAiReport] = useState<AiManagerInsightsResponse | null>(null);

  // Dispatch state
  const [dispatchRiders, setDispatchRiders] = useState<DispatchRiderRecord[]>([]);
  const [dispatchOrders, setDispatchOrders] = useState<DispatchOrderRecord[]>([]);

  // Suppliers & Purchase Orders state
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrderRecord[]>([]);
  const [newSupplier, setNewSupplier] = useState({ name: '', contactPerson: '', phone: '', category: 'ingredients' as 'ingredients' | 'packaging' | 'utilities' | 'equipment' | 'other', address: '' });
  const [newPurchase, setNewPurchase] = useState({ supplierId: '', itemDescription: '', quantityLabel: '1 lot', totalCost: 0 });

  const showBanner = (type: 'ok' | 'err', msg: string) => {
    setBanner({ type, msg });
    if (type === 'ok') {
      window.setTimeout(() => setBanner(null), 4000);
    }
  };

  const loadAll = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ov, ord, inv, exp, stf, disp, sup] = await Promise.all([
        fetchManagerOverview(),
        fetchManagerOrders(100),
        fetchManagerInventory(),
        fetchManagerExpenses(),
        fetchManagerStaff(),
        fetchDispatchData(),
        fetchSuppliersData(),
      ]);
      setOverview(ov);
      setBudgetForm({
        dailyBudget: ov.budget.dailyBudget,
        weeklyBudget: ov.budget.weeklyBudget,
        monthlyBudget: ov.budget.monthlyBudget,
      });
      setOrders(ord.orders);
      setInventory(inv);
      setExpenses(exp);
      setStaff(stf);
      setDispatchRiders(disp.riders);
      setDispatchOrders(disp.orders);
      setSuppliers(sup.suppliers);
      setPurchases(sup.purchases);
      if (!newPurchase.supplierId && sup.suppliers.length > 0) {
        setNewPurchase((prev) => ({ ...prev, supplierId: sup.suppliers[0]._id }));
      }
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Failed to load manager data.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    const timer = window.setInterval(() => {
      void loadAll(true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (orderTypeFilter !== 'all' && o.orderType !== orderTypeFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.contactNumber.toLowerCase().includes(q) ||
        o.deliveryAddress.toLowerCase().includes(q) ||
        (o.nearbyLandmark || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderTypeFilter, orderSearch]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventory.filter((item) => {
      const qty = item.stockQuantity ?? 50;
      const threshold = item.lowStockThreshold ?? 10;
      if (invFilter === 'out' && item.isAvailable && qty > 0) return false;
      if (invFilter === 'low' && !(qty > 0 && qty <= threshold)) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
    });
  }, [inventory, invSearch, invFilter]);

  const filteredExpenses = useMemo(() => {
    if (expenseCategoryFilter === 'all') return expenses;
    return expenses.filter((e) => e.category === expenseCategoryFilter);
  }, [expenses, expenseCategoryFilter]);

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      const updated = await updateOrderStatusManager(orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      showBanner('ok', `Order ${updated.orderNumber} updated to ${status.replace('_', ' ')}.`);
      void loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not update order.');
    }
  };

  const handleInventoryUpdate = async (
    itemId: string,
    updates: { stockQuantity?: number; lowStockThreshold?: number; isAvailable?: boolean }
  ) => {
    try {
      const updated = await updateManagerInventory(itemId, updates);
      setInventory((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
      onCatalogChanged?.();
      showBanner('ok', `Updated stock for ${updated.name}.`);
      void loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not update inventory.');
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBudget(true);
    try {
      await updateManagerBudget(budgetForm);
      showBanner('ok', 'Budget targets saved.');
      await loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not save budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpense.title.trim() || newExpense.amount <= 0) {
      showBanner('err', 'Enter expense title and a valid amount.');
      return;
    }
    try {
      await createManagerExpense(newExpense);
      setNewExpense({
        title: '',
        category: 'ingredients',
        amount: 0,
        date: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        notes: '',
      });
      showBanner('ok', 'Expense recorded.');
      await loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not add expense.');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await deleteManagerExpense(id);
      setExpenses((prev) => prev.filter((e) => e._id !== id));
      showBanner('ok', 'Expense removed.');
      await loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not delete expense.');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaff.name.trim()) {
      showBanner('err', 'Staff name is required.');
      return;
    }
    try {
      await createManagerStaff(newStaff);
      setNewStaff({
        name: '',
        role: 'chef',
        phone: '',
        shift: 'full_day',
        monthlySalary: 30000,
        status: 'active',
        notes: '',
      });
      showBanner('ok', 'Staff member added.');
      await loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not add staff member.');
    }
  };

  const handleStaffStatus = async (id: string, status: StaffStatus) => {
    try {
      const updated = await updateManagerStaff(id, { status });
      setStaff((prev) => prev.map((s) => (s._id === id ? updated : s)));
      showBanner('ok', `${updated.name} marked ${status.replace('_', ' ')}.`);
      await loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not update staff.');
    }
  };

  const handleDeleteStaff = async (id: string) => {
    try {
      await deleteManagerStaff(id);
      setStaff((prev) => prev.filter((s) => s._id !== id));
      showBanner('ok', 'Staff member removed.');
      await loadAll(true);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'Could not remove staff member.');
    }
  };

  const tabs: { id: ManagerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Sales & Budget', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'orders', label: `Orders & Origin (${orders.length})`, icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'dispatch', label: `Dispatch (${dispatchOrders.length})`, icon: <Bike className="w-4 h-4" /> },
    { id: 'inventory', label: `Items & Stock (${inventory.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'expenses', label: `Expenses (${expenses.length})`, icon: <Wallet className="w-4 h-4" /> },
    { id: 'suppliers', label: `Suppliers (${suppliers.length})`, icon: <Building2 className="w-4 h-4" /> },
    { id: 'staff', label: `Staff (${staff.length})`, icon: <Users className="w-4 h-4" /> },
    { id: 'ai', label: 'AI Analyst', icon: <Sparkles className="w-4 h-4" /> },
  ];

  const runAiAnalysis = async (q = '') => {
    setAiLoading(true);
    try {
      const res = await askManagerAiInsights(q);
      setAiReport(res);
    } catch (err) {
      showBanner('err', err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const renderBudgetBar = (label: string, spent: number, limit: number) => {
    const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
    const over = limit > 0 && spent > limit;
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-4">
        <div className="flex items-center justify-between text-xs font-bold text-stone-700 mb-2">
          <span>{label}</span>
          <span className={over ? 'text-red-700' : 'text-emerald-700'}>
            {formatPrice(spent)} / {formatPrice(limit)} ({pct}%)
          </span>
        </div>
        <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${over ? 'bg-red-600' : pct > 80 ? 'bg-amber-500' : 'bg-emerald-600'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-[11px] text-stone-500 mt-1.5">
          {over ? `Over budget by ${formatPrice(spent - limit)}` : `Remaining: ${formatPrice(Math.max(0, limit - spent))}`}
        </p>
      </div>
    );
  };

  return (
    <div className={embedded ? 'space-y-5' : 'min-h-screen bg-[#FFFDF9] text-[#171717]'}>
      {!embedded && (
        <header className="sticky top-0 z-40 bg-[#171717] text-white border-b border-amber-500/30 shadow-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center font-black text-lg">
                🍕
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-serif font-bold text-base sm:text-lg leading-none">
                    ZAM ZAM <span className="text-amber-400">MANAGER PORTAL</span>
                  </h1>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold uppercase">
                    Manager
                  </span>
                </div>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  Signed in as {user?.name} ({user?.email})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <NotificationBell dark />
              <button
                type="button"
                onClick={() => void loadAll()}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={embedded ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5'}>
        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-stone-200 shadow-xs">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
                tab === t.id
                  ? 'bg-[#171717] text-amber-400 shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {banner && (
          <div
            className={`px-4 py-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
              banner.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {banner.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{banner.msg}</span>
          </div>
        )}

        {loading && !overview ? (
          <div className="py-16 flex items-center justify-center gap-2 text-stone-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading restaurant operations...</span>
          </div>
        ) : (
          <>
            {/* TAB 1: SALES, PROFIT & BUDGET */}
            {tab === 'overview' && overview && (
              <div className="space-y-6">
                {/* Daily / Weekly / Monthly Sales Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { title: 'Today (Daily Sales)', data: overview.sales.daily, exp: overview.expenses.daily, profit: overview.profit.daily, accent: 'border-emerald-200 bg-emerald-50/40' },
                    { title: 'Last 7 Days (Weekly)', data: overview.sales.weekly, exp: overview.expenses.weekly, profit: overview.profit.weekly, accent: 'border-amber-200 bg-amber-50/40' },
                    { title: 'This Month (Monthly)', data: overview.sales.monthly, exp: overview.expenses.monthly, profit: overview.profit.monthly, accent: 'border-sky-200 bg-sky-50/40' },
                  ].map((period) => (
                    <div key={period.title} className={`rounded-2xl border p-5 ${period.accent}`}>
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">{period.title}</p>
                      <p className="text-2xl font-black text-stone-900 mt-1">{formatPrice(period.data.revenue)}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-white/80 rounded-xl p-2 border border-stone-200/70">
                          <span className="text-stone-500 block">Orders</span>
                          <span className="font-bold text-stone-900">{period.data.validOrders} ({period.data.cancelledOrders} cancelled)</span>
                        </div>
                        <div className="bg-white/80 rounded-xl p-2 border border-stone-200/70">
                          <span className="text-stone-500 block">Avg Order</span>
                          <span className="font-bold text-stone-900">{formatPrice(period.data.averageOrderValue)}</span>
                        </div>
                        <div className="bg-white/80 rounded-xl p-2 border border-stone-200/70">
                          <span className="text-stone-500 block">Expenses</span>
                          <span className="font-bold text-red-700">{formatPrice(period.exp)}</span>
                        </div>
                        <div className="bg-white/80 rounded-xl p-2 border border-stone-200/70">
                          <span className="text-stone-500 block">Net Profit</span>
                          <span className={`font-bold ${period.profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                            {formatPrice(period.profit)}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-2.5">
                        Delivery: <strong>{period.data.deliveryOrders}</strong> · Pickup: <strong>{period.data.pickupOrders}</strong>
                      </p>
                    </div>
                  ))}
                </div>

                {/* Quick Operations Snapshot */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Active Orders</p>
                    <p className="text-2xl font-black text-red-700 mt-1">{overview.sales.activeOrders}</p>
                    <p className="text-[11px] text-stone-500">All-time: {overview.sales.allTimeOrders}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Total / Remaining Items</p>
                    <p className="text-2xl font-black text-stone-900 mt-1">
                      {overview.inventory.availableItems} / {overview.inventory.totalItems}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {overview.inventory.totalRemainingUnits} units · {overview.inventory.lowStockItems} low stock
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Active Staff</p>
                    <p className="text-2xl font-black text-stone-900 mt-1">
                      {overview.staff.activeStaff} / {overview.staff.totalStaff}
                    </p>
                    <p className="text-[11px] text-stone-500">Payroll: {formatPrice(overview.staff.totalMonthlyPayroll)}/mo</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Monthly Budget Left</p>
                    <p className={`text-2xl font-black mt-1 ${overview.budget.monthlyRemaining >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                      {formatPrice(overview.budget.monthlyRemaining)}
                    </p>
                    <p className="text-[11px] text-stone-500">Cap: {formatPrice(overview.budget.monthlyBudget)}</p>
                  </div>
                </div>

                {/* Budget Progress & Editor */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {renderBudgetBar('Daily Expense Budget', overview.expenses.daily, overview.budget.dailyBudget)}
                  {renderBudgetBar('Weekly Expense Budget', overview.expenses.weekly, overview.budget.weeklyBudget)}
                  {renderBudgetBar('Monthly Expense Budget', overview.expenses.monthly, overview.budget.monthlyBudget)}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* 7-Day Sales vs Expenses */}
                  <div className="bg-white rounded-2xl border border-stone-200 p-5">
                    <h3 className="font-bold text-sm text-stone-900 mb-3">Last 7 Days — Sales vs Expenses</h3>
                    <div className="space-y-2.5">
                      {overview.sales.dailyTrend.map((day) => (
                        <div key={day.date} className="flex items-center justify-between text-xs py-1.5 border-b border-stone-100 last:border-0">
                          <div>
                            <span className="font-bold text-stone-800">{day.label}</span>
                            <span className="text-stone-400 ml-2">({day.orders} orders)</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-emerald-700 font-bold">+{formatPrice(day.sales)}</span>
                            <span className="text-red-600 font-bold">-{formatPrice(day.expenses)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Budget Settings Form */}
                  <form onSubmit={handleSaveBudget} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                    <h3 className="font-bold text-sm text-stone-900">Configure Restaurant Expense Budgets</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="text-xs font-semibold text-stone-600">
                        Daily Budget (PKR)
                        <input
                          type="number"
                          min={0}
                          className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                          value={budgetForm.dailyBudget}
                          onChange={(e) => setBudgetForm({ ...budgetForm, dailyBudget: Number(e.target.value) })}
                        />
                      </label>
                      <label className="text-xs font-semibold text-stone-600">
                        Weekly Budget (PKR)
                        <input
                          type="number"
                          min={0}
                          className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                          value={budgetForm.weeklyBudget}
                          onChange={(e) => setBudgetForm({ ...budgetForm, weeklyBudget: Number(e.target.value) })}
                        />
                      </label>
                      <label className="text-xs font-semibold text-stone-600">
                        Monthly Budget (PKR)
                        <input
                          type="number"
                          min={0}
                          className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                          value={budgetForm.monthlyBudget}
                          onChange={(e) => setBudgetForm({ ...budgetForm, monthlyBudget: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={savingBudget}
                      className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingBudget ? 'Saving...' : 'Save Budget Targets'}</span>
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 2: ORDERS & ORIGIN */}
            {tab === 'orders' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order #, customer, phone, area or address..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-white text-xs"
                    />
                  </div>
                  <select
                    value={orderTypeFilter}
                    onChange={(e) => setOrderTypeFilter(e.target.value as 'all' | 'delivery' | 'pickup')}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">All Channels</option>
                    <option value="delivery">Delivery Only</option>
                    <option value="pickup">Self Pickup Only</option>
                  </select>
                  <select
                    value={orderFilter}
                    onChange={(e) => setOrderFilter(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">All Statuses</option>
                    {['confirmed', 'preparing', 'baking', 'on_the_way', 'delivered', 'cancelled'].map((s) => (
                      <option key={s} value={s}>{s.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-sm text-stone-500">
                    No matching orders found.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredOrders.map((o) => {
                      const nextChoices = ALLOWED_TRANSITIONS[o.status] || [o.status];
                      return (
                        <div key={o.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-xs">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-black text-red-700 text-sm">{o.orderNumber}</span>
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                                  o.orderType === 'delivery'
                                    ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}>
                                  {o.orderType === 'delivery' ? <Truck className="w-3 h-3" /> : <Store className="w-3 h-3" />}
                                  {o.originSummary?.channel || (o.orderType === 'delivery' ? 'Delivery' : 'Pickup')}
                                </span>
                                {o.originSummary?.distanceFromRestaurantKm !== null && o.originSummary?.distanceFromRestaurantKm !== undefined && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1">
                                    <Navigation className="w-3 h-3" />
                                    {o.originSummary.distanceFromRestaurantKm} km away
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-stone-700 font-semibold mt-1">
                                {o.customerName} · <Phone className="w-3 h-3 inline text-stone-400" /> {o.contactNumber} · {o.customerEmail}
                              </p>
                              <p className="text-xs text-stone-600 mt-1 flex items-start gap-1">
                                <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                                <span>
                                  <strong>From:</strong> {o.deliveryAddress}
                                  {o.nearbyLandmark ? ` (Landmark: ${o.nearbyLandmark})` : ''}
                                </span>
                              </p>
                              <p className="text-[11px] text-stone-400 mt-0.5">
                                Placed: {formatOrderTimestamp(o.createdAt)} · Payment: {o.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Cash on Pickup'}
                              </p>
                            </div>

                            <div className="text-right space-y-1.5">
                              <div className="text-base font-black text-stone-900">{formatPrice(o.total)}</div>
                              <select
                                value={o.status}
                                onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}
                                className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                {nextChoices.map((st) => (
                                  <option key={st} value={st}>{st.replace('_', ' ')}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="bg-stone-50 rounded-xl p-3 text-xs text-stone-700 space-y-1">
                            {o.items.map((item, idx) => (
                              <div key={idx} className="flex justify-between gap-2">
                                <span>
                                  <strong>{item.quantity}x</strong> {item.name}
                                  {item.customizationSummary ? <span className="text-stone-500"> ({item.customizationSummary})</span> : null}
                                </span>
                                <span className="font-semibold">{formatPrice(item.totalPrice)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ITEMS & STOCK */}
            {tab === 'inventory' && overview && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Total Items</p>
                    <p className="text-xl font-black text-stone-900">{overview.inventory.totalItems}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Available</p>
                    <p className="text-xl font-black text-emerald-700">{overview.inventory.availableItems}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Low Stock</p>
                    <p className="text-xl font-black text-amber-600">{overview.inventory.lowStockItems}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-stone-200 p-4">
                    <p className="text-[11px] font-bold uppercase text-stone-400">Out of Stock</p>
                    <p className="text-xl font-black text-red-700">{overview.inventory.outOfStockItems}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      placeholder="Search menu item or category..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-white text-xs"
                    />
                  </div>
                  {(['all', 'low', 'out'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setInvFilter(f)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                        invFilter === f ? 'bg-[#171717] text-amber-400 border-[#171717]' : 'bg-white text-stone-600 border-stone-200'
                      }`}
                    >
                      {f === 'all' ? 'All Items' : f === 'low' ? 'Low Stock' : 'Out of Stock'}
                    </button>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Item</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Price</th>
                        <th className="py-3 px-4">Remaining Qty</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Quick Restock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredInventory.map((item) => {
                        const qty = item.stockQuantity ?? 50;
                        const threshold = item.lowStockThreshold ?? 10;
                        const isOut = !item.isAvailable || qty <= 0;
                        const isLow = !isOut && qty <= threshold;
                        return (
                          <tr key={item.id} className="hover:bg-stone-50/60">
                            <td className="py-3 px-4 font-bold text-stone-900">{item.name}</td>
                            <td className="py-3 px-4 text-stone-500 capitalize">{item.category}</td>
                            <td className="py-3 px-4 font-semibold">{formatPrice(item.price)}</td>
                            <td className="py-3 px-4">
                              <span className={`font-black ${isOut ? 'text-red-700' : isLow ? 'text-amber-600' : 'text-emerald-700'}`}>
                                {qty}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => void handleInventoryUpdate(item.id, { isAvailable: !item.isAvailable })}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  item.isAvailable ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {item.isAvailable ? 'Available' : 'Unavailable'}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5">
                              <button
                                type="button"
                                onClick={() => void handleInventoryUpdate(item.id, { stockQuantity: Math.max(0, qty - 5) })}
                                className="px-2 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 font-bold"
                              >
                                -5
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleInventoryUpdate(item.id, { stockQuantity: qty + 10, isAvailable: true })}
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                              >
                                +10
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: EXPENSES */}
            {tab === 'expenses' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form onSubmit={handleAddExpense} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 h-fit">
                  <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-red-700" />
                    Record Restaurant Expense
                  </h3>
                  <input
                    required
                    placeholder="Expense title (e.g. Cheese 10kg)"
                    value={newExpense.title}
                    onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newExpense.category}
                      onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value as ExpenseCategory })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder="Amount (PKR)"
                      value={newExpense.amount || ''}
                      onChange={(e) => setNewExpense({ ...newExpense, amount: Number(e.target.value) })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={newExpense.date}
                      onChange={(e) => setNewExpense({ ...newExpense, date: e.target.value })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    />
                    <select
                      value={newExpense.paymentMethod}
                      onChange={(e) => setNewExpense({ ...newExpense, paymentMethod: e.target.value as 'cash' | 'bank' | 'card' | 'other' })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank">Bank Transfer</option>
                      <option value="card">Card</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <input
                    placeholder="Notes (optional)"
                    value={newExpense.notes}
                    onChange={(e) => setNewExpense({ ...newExpense, notes: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
                  >
                    Add Expense
                  </button>
                </form>

                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-stone-900">Expense Ledger</h3>
                    <select
                      value={expenseCategoryFilter}
                      onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                      className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="all">All Categories</option>
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    {filteredExpenses.map((exp) => (
                      <div key={exp._id} className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-stone-900">{exp.title}</span>
                            <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-bold uppercase">
                              {exp.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            {new Date(exp.date).toLocaleDateString()} · {exp.paymentMethod.toUpperCase()}
                            {exp.notes ? ` · ${exp.notes}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-black text-red-700 text-sm">-{formatPrice(exp.amount)}</span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteExpense(exp._id)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50"
                            aria-label="Delete expense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: STAFF DETAILS */}
            {tab === 'staff' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form onSubmit={handleAddStaff} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 h-fit">
                  <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-red-700" />
                    Add Staff Member
                  </h3>
                  <input
                    required
                    placeholder="Full Name"
                    value={newStaff.name}
                    onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newStaff.role}
                      onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as StaffRole })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs capitalize"
                    >
                      {STAFF_ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <select
                      value={newStaff.shift}
                      onChange={(e) => setNewStaff({ ...newStaff, shift: e.target.value as StaffShift })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    >
                      {STAFF_SHIFTS.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Phone (03XX-...)"
                      value={newStaff.phone}
                      onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Monthly Salary"
                      value={newStaff.monthlySalary}
                      onChange={(e) => setNewStaff({ ...newStaff, monthlySalary: Number(e.target.value) })}
                      className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
                  >
                    Add Staff Member
                  </button>
                </form>

                <div className="lg:col-span-2 space-y-3">
                  {staff.map((member) => (
                    <div key={member._id} className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">{member.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold uppercase">
                            {member.role}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold">
                            {member.shift.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 mt-1">
                          Phone: {member.phone || 'N/A'} · Salary: <strong className="text-stone-800">{formatPrice(member.monthlySalary)}/mo</strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={member.status}
                          onChange={(e) => void handleStaffStatus(member._id, e.target.value as StaffStatus)}
                          className="rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-bold"
                        >
                          <option value="active">Active</option>
                          <option value="on_leave">On Leave</option>
                          <option value="inactive">Inactive</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleDeleteStaff(member._id)}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50"
                          aria-label="Remove staff member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: DISPATCH */}
            {tab === 'dispatch' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {dispatchRiders.map((r) => (
                    <div key={r._id} className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-sm text-stone-900">{r.name}</div>
                        <div className="text-[11px] text-stone-500">{r.phone || 'No phone'} · {r.shift.replace('_', ' ')}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                        {r.deliveredCount} delivered
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {dispatchOrders.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-400">
                      No active delivery orders awaiting dispatch.
                    </div>
                  ) : (
                    dispatchOrders.map((o) => (
                      <div key={o.id} className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-red-700 text-sm">{o.orderNumber}</span>
                            <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-bold uppercase">{o.status.replace('_', ' ')}</span>
                            {o.assignedRiderName && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                Rider: {o.assignedRiderName}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-stone-600 mt-1">{o.customerName} · {o.deliveryAddress}</p>
                        </div>

                        <select
                          value={o.assignedRiderId || ''}
                          onChange={async (e) => {
                            if (!e.target.value) return;
                            try {
                              await assignRiderToOrder(o.id, e.target.value, true);
                              showBanner('ok', `Rider assigned to ${o.orderNumber}.`);
                              await loadAll(true);
                            } catch (err) {
                              showBanner('err', err instanceof Error ? err.message : 'Could not assign rider.');
                            }
                          }}
                          className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold"
                        >
                          <option value="">Assign Rider...</option>
                          {dispatchRiders.map((r) => (
                            <option key={r._id} value={r._id}>{r.name}</option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB: SUPPLIERS & PURCHASE ORDERS */}
            {tab === 'suppliers' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await createSupplier(newSupplier);
                        setNewSupplier({ name: '', contactPerson: '', phone: '', category: 'ingredients', address: '' });
                        showBanner('ok', 'Supplier added.');
                        await loadAll(true);
                      } catch (err) {
                        showBanner('err', err instanceof Error ? err.message : 'Could not add supplier.');
                      }
                    }}
                    className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5"
                  >
                    <h3 className="font-bold text-xs uppercase text-stone-700">Add Supplier</h3>
                    <input required placeholder="Supplier Name" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder="Contact Person" value={newSupplier.contactPerson} onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })} className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                      <input placeholder="Phone" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                    </div>
                    <select value={newSupplier.category} onChange={(e) => setNewSupplier({ ...newSupplier, category: e.target.value as 'ingredients' | 'packaging' | 'utilities' | 'equipment' | 'other' })} className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs">
                      <option value="ingredients">Ingredients</option>
                      <option value="packaging">Packaging</option>
                      <option value="utilities">Utilities</option>
                      <option value="equipment">Equipment</option>
                      <option value="other">Other</option>
                    </select>
                    <button type="submit" className="w-full py-2 rounded-xl bg-[#171717] text-amber-300 text-xs font-bold">Add Supplier</button>
                  </form>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await createPurchaseOrder(newPurchase);
                        setNewPurchase({ supplierId: suppliers[0]?._id || '', itemDescription: '', quantityLabel: '1 lot', totalCost: 0 });
                        showBanner('ok', 'Purchase order created.');
                        await loadAll(true);
                      } catch (err) {
                        showBanner('err', err instanceof Error ? err.message : 'Could not create purchase order.');
                      }
                    }}
                    className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5"
                  >
                    <h3 className="font-bold text-xs uppercase text-stone-700">New Purchase Order</h3>
                    <select required value={newPurchase.supplierId} onChange={(e) => setNewPurchase({ ...newPurchase, supplierId: e.target.value })} className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs">
                      <option value="">Select Supplier</option>
                      {suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                    </select>
                    <input required placeholder="Items (e.g. 20kg Mozzarella)" value={newPurchase.itemDescription} onChange={(e) => setNewPurchase({ ...newPurchase, itemDescription: e.target.value })} className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder="Qty (e.g. 20kg)" value={newPurchase.quantityLabel} onChange={(e) => setNewPurchase({ ...newPurchase, quantityLabel: e.target.value })} className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                      <input type="number" required min={1} placeholder="Cost (PKR)" value={newPurchase.totalCost || ''} onChange={(e) => setNewPurchase({ ...newPurchase, totalCost: Number(e.target.value) })} className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                    </div>
                    <button type="submit" className="w-full py-2 rounded-xl bg-red-700 text-white text-xs font-bold">Create Purchase Order</button>
                  </form>
                </div>

                <div className="lg:col-span-2 space-y-4">
                  <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2">
                    <h3 className="font-bold text-xs uppercase text-stone-600">Registered Suppliers</h3>
                    {suppliers.map((s) => (
                      <div key={s._id} className="flex items-center justify-between text-xs py-2 border-b border-stone-100 last:border-0">
                        <div>
                          <span className="font-bold text-stone-900">{s.name}</span>{' '}
                          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-[10px] font-bold uppercase">{s.category}</span>
                          <div className="text-[11px] text-stone-500">{s.contactPerson} · {s.phone}</div>
                        </div>
                        <button type="button" onClick={async () => { await deleteSupplier(s._id); await loadAll(true); }} className="text-stone-400 hover:text-red-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2">
                    <h3 className="font-bold text-xs uppercase text-stone-600">Purchase Orders (Receive auto-logs Expense)</h3>
                    {purchases.length === 0 ? (
                      <p className="text-xs text-stone-400 py-4 text-center">No purchase orders yet.</p>
                    ) : (
                      purchases.map((p) => (
                        <div key={p._id} className="flex flex-wrap items-center justify-between gap-2 text-xs py-2 border-b border-stone-100 last:border-0">
                          <div>
                            <div className="font-bold text-stone-900">{p.itemDescription} <span className="text-stone-400">({p.quantityLabel})</span></div>
                            <div className="text-[11px] text-stone-500">{p.supplierName} · {formatPrice(p.totalCost)}</div>
                          </div>
                          {p.status === 'received' ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">Received</span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await receivePurchaseOrder(p._id);
                                showBanner('ok', 'Purchase order received and expense logged.');
                                await loadAll(true);
                              }}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                            >
                              Mark Received
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 6: AI OPERATIONS ANALYST */}
            {tab === 'ai' && (
              <div className="space-y-4">
                <div className="bg-[#171717] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-400 text-stone-950 flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-serif font-bold text-base">AI Restaurant Operations Analyst</h3>
                      <p className="text-xs text-stone-300">
                        Analyzes live MongoDB sales, expenses, budget limits, remaining stock, and staff payroll.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runAiAnalysis('')}
                    disabled={aiLoading}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold flex items-center gap-1.5"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Generate Executive Brief</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAiAnalysis(aiQuestion);
                  }}
                  className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap gap-2"
                >
                  <input
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="Ask AI anything (e.g. 'How are my profits this month?', 'Which items need restocking?', 'Budget status?')"
                    className="flex-1 min-w-[240px] rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-red-600"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading}
                    className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Ask AI</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {[
                    'How are my daily, weekly, and monthly profits?',
                    'Which items are low or out of stock?',
                    'How are my expenses vs budget?',
                    'Summarize staff payroll',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setAiQuestion(preset);
                        void runAiAnalysis(preset);
                      }}
                      className="px-3 py-1.5 rounded-full bg-white border border-stone-200 hover:border-amber-400 text-xs font-semibold text-stone-700"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {aiReport && (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-800">AI Answer</span>
                        <span className="text-[10px] font-mono text-stone-400">Engine: {aiReport.provider}</span>
                      </div>
                      <p className="text-sm text-stone-800 whitespace-pre-line leading-relaxed">{aiReport.answer}</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-red-50/60 rounded-2xl border border-red-200 p-4 space-y-2">
                        <h4 className="text-xs font-bold uppercase text-red-800">Alerts</h4>
                        {aiReport.alerts.length === 0 ? (
                          <p className="text-xs text-stone-600">No critical alerts right now.</p>
                        ) : (
                          <ul className="space-y-1.5 text-xs text-red-900 list-disc pl-4">
                            {aiReport.alerts.map((a, i) => <li key={i}>{a}</li>)}
                          </ul>
                        )}
                      </div>
                      <div className="bg-emerald-50/60 rounded-2xl border border-emerald-200 p-4 space-y-2">
                        <h4 className="text-xs font-bold uppercase text-emerald-800">Recommendations</h4>
                        <ul className="space-y-1.5 text-xs text-emerald-900 list-disc pl-4">
                          {aiReport.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

