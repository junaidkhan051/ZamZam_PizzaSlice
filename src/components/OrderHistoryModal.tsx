import React, { useEffect, useState } from 'react';
import {
  X,
  ClipboardList,
  User,
  MapPin,
  Clock,
  AlertCircle,
  CheckCircle2,
  Ban,
  LogOut,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  subscribeCustomerOrders,
  cancelOrderCustomer,
  formatOrderTimestamp,
  toUiOrder,
  type PersistedOrderRecord,
} from '../services/api';
import { formatPrice } from '../utils/currency';
import type { MenuItem, Order } from '../types/pizza';

interface Props {
  catalog: MenuItem[];
  isOpen: boolean;
  onClose: () => void;
  onTrackOrder: (order: Order) => void;
  language: 'en' | 'ur';
}

const STATUS_STYLE: Record<string, string> = {
  confirmed: 'bg-amber-50 text-amber-900 border-amber-300',
  preparing: 'bg-sky-50 text-sky-900 border-sky-300',
  baking: 'bg-orange-50 text-orange-900 border-orange-300',
  on_the_way: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  delivered: 'bg-stone-100 text-stone-700 border-stone-300',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};

const STATUS_LABEL: Record<string, { en: string; ur: string }> = {
  confirmed: { en: 'Confirmed', ur: 'موصول ہوا' },
  preparing: { en: 'Preparing', ur: 'تیار ہو رہا ہے' },
  baking: { en: 'Baking', ur: 'اوون میں' },
  on_the_way: { en: 'On the Way', ur: 'راستے میں' },
  delivered: { en: 'Delivered', ur: 'پہنچ گیا' },
  cancelled: { en: 'Cancelled', ur: 'منسوخ' },
};

export const OrderHistoryModal: React.FC<Props> = ({ catalog, isOpen, onClose, onTrackOrder, language }) => {
  const { user, profile, signOut, updateProfileDefaults } = useAuth();
  const isUr = language === 'ur';

  const [tab, setTab] = useState<'orders' | 'profile'>('orders');
  const [orders, setOrders] = useState<PersistedOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Saved profile form
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [defaultAddress, setDefaultAddress] = useState(profile?.defaultAddress || '');
  const [nearbyLandmark, setNearbyLandmark] = useState(profile?.nearbyLandmark || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhone(profile?.phone || '');
    setDefaultAddress(profile?.defaultAddress || '');
    setNearbyLandmark(profile?.nearbyLandmark || '');
  }, [profile, user]);

  useEffect(() => {
    if (!isOpen || !user) return;
    setLoading(true);
    setError(null);
    const unsub = subscribeCustomerOrders(
      (list) => {
        setOrders(list);
        setLoading(false);
      },
      (err) => {
        setError(err instanceof Error ? err.message : 'Unable to load order history.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    setError(null);
    try {
      await cancelOrderCustomer(orderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    setError(null);
    try {
      await updateProfileDefaults({ displayName, phone, defaultAddress, nearbyLandmark });
      setProfileSavedMsg(isUr ? 'پروفائل محفوظ ہو گیا۔' : 'Delivery details saved.');
      setTimeout(() => setProfileSavedMsg(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-amber-200 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-[#171717] px-6 py-4 text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold font-serif truncate">
              {isUr ? 'میرا اکاؤنٹ اور آرڈر ہسٹری' : 'My Account & Order History'}
            </h2>
            <p className="text-xs text-stone-300 truncate">{user.email}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await signOut();
                onClose();
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isUr ? 'لاگ آؤٹ' : 'Sign Out'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="px-6 py-3 bg-[#FFF9F2] border-b border-amber-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              tab === 'orders' ? 'bg-red-700 text-white' : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{isUr ? `میرے آرڈرز (${orders.length})` : `My Orders (${orders.length})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              tab === 'profile' ? 'bg-red-700 text-white' : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>{isUr ? 'پتہ اور پروفائل' : 'Saved Profile'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'orders' && (
            <>
              {loading ? (
                <div className="py-16 text-center text-stone-500 text-xs flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-red-700" />
                  <span>Loading your saved orders...</span>
                </div>
              ) : orders.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <div className="text-4xl">🍕</div>
                  <h3 className="font-serif font-bold text-stone-900">
                    {isUr ? 'ابھی تک کوئی آرڈر نہیں' : 'No orders placed yet'}
                  </h3>
                  <p className="text-xs text-stone-500 max-w-xs mx-auto">
                    {isUr
                      ? 'آپ کے تمام محفوظ شدہ آرڈرز اور لائیو اسٹیٹس یہاں نظر آئیں گے۔'
                      : 'Once you confirm an order from your cart, it will appear here with live kitchen status updates.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((ord) => {
                    const labelObj = STATUS_LABEL[ord.status] || STATUS_LABEL.confirmed;
                    const badgeClass = STATUS_STYLE[ord.status] || STATUS_STYLE.confirmed;
                    return (
                      <div key={ord.id} className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3 hover:border-amber-300 transition-colors">
                        <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-stone-100">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-sm text-stone-900">
                                #{ord.orderNumber}
                              </span>
                              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badgeClass}`}>
                                {isUr ? labelObj.ur : labelObj.en}
                              </span>
                              {true && (
                                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Verified PKR</span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-stone-500 mt-1">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatOrderTimestamp(ord.createdAt)}
                              </span>
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {ord.orderType === 'pickup' ? 'Self Pickup' : 'Delivery'}
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-[10px] text-stone-400 uppercase font-semibold">Total</div>
                            <div className="font-mono font-bold text-base text-red-700">
                              {formatPrice(ord.total)}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1 text-xs text-stone-700">
                          {(ord.items || []).map((it, idx) => (
                            <div key={idx} className="flex justify-between gap-3">
                              <div className="min-w-0">
                                <span className="font-bold text-stone-900">{it.quantity}x</span> {it.name}
                                {it.customizationSummary && (
                                  <div className="text-[11px] text-stone-500 truncate">{it.customizationSummary}</div>
                                )}
                              </div>
                              <span className="font-mono font-semibold shrink-0">{formatPrice(it.totalPrice)}</span>
                            </div>
                          ))}
                        </div>

                        <div className="text-[11px] text-stone-500 pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                          <span className="truncate max-w-sm">
                            <strong className="text-stone-700">Address:</strong> {ord.deliveryAddress}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {ord.status === 'confirmed' && (
                              <button
                                type="button"
                                disabled={cancellingId === ord.id}
                                onClick={() => handleCancelOrder(ord.id)}
                                className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                              >
                                <Ban className="w-3 h-3" />
                                <span>{cancellingId === ord.id ? 'Cancelling...' : isUr ? 'منسوخ کریں' : 'Cancel'}</span>
                              </button>
                            )}
                            {ord.status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={() => {
                                  onTrackOrder(toUiOrder(ord, catalog));
                                  onClose();
                                }}
                                className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-bold"
                              >
                                {isUr ? 'ٹریکر دیکھیں' : 'Track Status'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isUr ? 'پورا نام' : 'Full Name'}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-700"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isUr ? 'فون / واٹس ایپ نمبر' : 'Phone / WhatsApp Number'}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-700"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isUr ? 'ڈیلیوری پتہ (چوک مرلی)' : 'Default Delivery Address (Chowk Marley)'}
                </label>
                <input
                  type="text"
                  value={defaultAddress}
                  onChange={(e) => setDefaultAddress(e.target.value)}
                  placeholder="House #, Street, Sector in Chowk Marley"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-700"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isUr ? 'قریبی لینڈ مارک' : 'Nearby Landmark'}
                </label>
                <input
                  type="text"
                  value={nearbyLandmark}
                  onChange={(e) => setNearbyLandmark(e.target.value)}
                  placeholder="e.g. Near Main Commercial Market"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-700"
                />
              </div>
              {profileSavedMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  {profileSavedMsg}
                </div>
              )}
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-xs disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : isUr ? 'تفصیلات محفوظ کریں' : 'Save Delivery Defaults'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
