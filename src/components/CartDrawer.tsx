import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Tag,
  Crosshair,
  MessageCircle,
  Store,
  Bike,
  AlertCircle,
  Settings,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  LogIn,
} from 'lucide-react';
import { CartItem, Order } from '../types/pizza';
import { RESTAURANT_INFO } from '../data/menuData';
import { formatPrice } from '../utils/currency';
import { useAuth } from '../contexts/AuthContext';
import {
  validatePromoWithServer,
  validateOrderWithServer,
  createPersistedOrder,
  toUiOrder,
} from '../services/firestoreService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (cartItemId: string, newQty: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  onPlaceOrder: (order: Order) => void;
  currentAddress: string;
  language: 'en' | 'ur';
}

export const CartDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onPlaceOrder,
  currentAddress,
  language,
}) => {
  const { user, profile, openSignInModal, getIdToken, updateProfileDefaults } = useAuth();
  const isUr = language === 'ur';

  const [orderType, setOrderType] = useState<'delivery' | 'pickup'>('delivery');
  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [addressInput, setAddressInput] = useState(currentAddress || 'Chowk Marley, Punjab, Pakistan');
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  // WhatsApp number configuration
  const [customWhatsAppPhone, setCustomWhatsAppPhone] = useState(RESTAURANT_INFO.whatsappPhone);
  const [isPhoneConfigOpen, setIsPhoneConfigOpen] = useState(false);

  // Promo state (validated via Express API)
  const [voucherCode, setVoucherCode] = useState('SLICE20');
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    discountPercent: number;
    freeDelivery?: boolean;
    discountAmount: number;
    description?: string;
  } | null>(null);
  const [voucherError, setVoucherError] = useState('');
  const [voucherLoading, setVoucherLoading] = useState(false);

  // Checkout state
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    order: Order;
    whatsappUrl: string;
  } | null>(null);

  // Live Location State for Chowk Marley
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number }>({
    lat: 31.4826,
    lng: 74.3032,
  });
  const [pinOffset, setPinOffset] = useState({ x: 50, y: 50 });
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'success'>('idle');

  useEffect(() => {
    if (profile) {
      if (!customerName && profile.displayName) setCustomerName(profile.displayName);
      if (!phoneNumber && profile.phone) setPhoneNumber(profile.phone);
      if (profile.defaultAddress && addressInput === (currentAddress || 'Chowk Marley, Punjab, Pakistan')) {
        setAddressInput(profile.defaultAddress);
      }
      if (!nearbyLandmark && profile.nearbyLandmark) setNearbyLandmark(profile.nearbyLandmark);
    }
  }, [profile]);

  if (!isOpen) return null;

  const subtotal = items.reduce((acc, it) => acc + it.totalPrice, 0);
  const deliveryFee =
    orderType === 'pickup'
      ? 0
      : appliedVoucher?.freeDelivery || subtotal >= RESTAURANT_INFO.freeDeliveryThreshold
      ? 0
      : items.length > 0
      ? RESTAURANT_INFO.deliveryFee
      : 0;
  const discountAmount =
    appliedVoucher && appliedVoucher.discountPercent > 0
      ? Math.round((subtotal * appliedVoucher.discountPercent) / 100)
      : 0;
  const grandTotal = Math.max(0, subtotal + deliveryFee - discountAmount);

  const isSampleWhatsApp = customWhatsAppPhone.replace(/[^0-9]/g, '') === '923001234567';

  const handleDetectLiveLocation = () => {
    setGpsStatus('locating');
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = Number(position.coords.latitude.toFixed(5));
          const lng = Number(position.coords.longitude.toFixed(5));
          setPinCoords({ lat, lng });
          setGpsStatus('success');
          setAddressInput(`Chowk Marley (Pin: ${lat}, ${lng})`);
          setPinOffset({ x: 48, y: 46 });
        },
        () => {
          setGpsStatus('success');
          setAddressInput('Chowk Marley Main Sector (Manual Pin)');
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setGpsStatus('success');
      setAddressInput('Chowk Marley Main Sector (Manual Pin)');
    }
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    setPinOffset({ x, y });
    const newLat = Number((31.4826 + (y - 50) * -0.0001).toFixed(5));
    const newLng = Number((74.3032 + (x - 50) * 0.0001).toFixed(5));
    setPinCoords({ lat: newLat, lng: newLng });
    setGpsStatus('success');
  };

  const applyPromo = async () => {
    setVoucherError('');
    setVoucherLoading(true);
    try {
      const res = await validatePromoWithServer(voucherCode, subtotal);
      if (res.valid && res.code) {
        setAppliedVoucher({
          code: res.code,
          discountPercent: res.discountPercent,
          freeDelivery: res.freeDelivery,
          discountAmount: res.discountAmount,
          description: res.description,
        });
      } else {
        setAppliedVoucher(null);
        setVoucherError(res.reason || 'Invalid promo code. Try SLICE20 or FREEDEL.');
      }
    } catch {
      setVoucherError('Could not validate promo code with server right now.');
    } finally {
      setVoucherLoading(false);
    }
  };

  const buildWhatsAppUrl = (order: Order) => {
    const itemsText = order.items
      .map((it) => {
        const custom = it.customizationSummary ? ` (${it.customizationSummary})` : '';
        return `• ${it.quantity}x ${it.menuItem.name}${custom} - ${formatPrice(it.totalPrice)}`;
      })
      .join('\n');

    const msg = [
      `*Hello ${RESTAURANT_INFO.name}!*`,
      `Order Reference: *#${order.orderNumber}*`,
      `*Customer:* ${order.customerName}`,
      `*Phone:* ${order.contactNumber}`,
      `*Order Type:* ${order.orderType === 'delivery' ? 'Home Delivery' : 'Self Pickup'}`,
      order.orderType === 'delivery' && order.nearbyLandmark ? `*Landmark:* ${order.nearbyLandmark}` : null,
      order.additionalInstructions ? `*Instructions:* ${order.additionalInstructions}` : null,
      `\n*Items Ordered:*`,
      itemsText,
      `\n*Subtotal:* ${formatPrice(order.subtotal)}`,
      order.orderType === 'delivery' ? `*Delivery Fee:* ${formatPrice(order.deliveryFee)}` : null,
      order.discount > 0 ? `*Discount (${order.voucherCode || 'PROMO'}):* -${formatPrice(order.discount)}` : null,
      `*Server-Verified Total:* ${formatPrice(order.total)}`,
      order.orderType === 'delivery' ? `\n*Delivery Address:*\n${order.deliveryAddress}` : null,
      `*Payment Method:* ${order.orderType === 'delivery' ? 'Cash on Delivery (COD)' : 'Cash on Pickup'}`,
    ]
      .filter(Boolean)
      .join('\n');

    const cleanPhone = customWhatsAppPhone.replace(/[^0-9]/g, '');
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleConfirmOrder = async () => {
    if (items.length === 0) return;

    if (!user) {
      openSignInModal(
        isUr
          ? 'آرڈر کی تصدیق کے لیے براہِ کرم پہلے Google سے سائن ان کریں۔ آپ کا کارٹ محفوظ رہے گا۔'
          : 'Please sign in with Google before confirming your order. Your cart stays safely saved.'
      );
      return;
    }

    if (!customerName.trim() || customerName.trim().length < 2) {
      setFormError(isUr ? 'براہِ کرم اپنا پورا نام درج کریں' : 'Please enter your full name.');
      return;
    }
    if (!phoneNumber.trim()) {
      setFormError(isUr ? 'براہِ کرم رابطہ فون نمبر درج کریں' : 'Please enter your phone or WhatsApp number.');
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const idToken = await getIdToken();
      const validated = await validateOrderWithServer(idToken, {
        items,
        orderType,
        customerName: customerName.trim(),
        contactNumber: phoneNumber.trim(),
        deliveryAddress: orderType === 'delivery' ? addressInput : 'Chowk Marley (Self Pickup)',
        voucherCode: appliedVoucher?.code,
      });

      const persisted = await createPersistedOrder({
        validated,
        customerUid: user.uid,
        customerEmail: user.email || undefined,
        customerName: customerName.trim(),
        contactNumber: phoneNumber.trim(),
        nearbyLandmark,
        additionalInstructions,
        liveCoordinates: {
          lat: pinCoords.lat,
          lng: pinCoords.lng,
          isGpsLive: gpsStatus === 'success',
        },
      });

      // Best-effort save delivery defaults to customer's private profile
      void updateProfileDefaults({
        phone: phoneNumber.trim(),
        defaultAddress: orderType === 'delivery' ? addressInput.trim() : profile?.defaultAddress,
        nearbyLandmark: nearbyLandmark.trim(),
      }).catch(() => undefined);

      const uiOrder = toUiOrder(persisted);
      const whatsappUrl = buildWhatsAppUrl(uiOrder);

      setConfirmedOrder({ order: uiOrder, whatsappUrl });
      onClearCart();
      onPlaceOrder(uiOrder);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to place order right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white h-full shadow-2xl flex flex-col overflow-hidden border-l border-amber-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-amber-100 flex items-center justify-between bg-[#FFF9F2]">
          <div>
            <h2 className="text-lg font-bold text-stone-900 font-serif flex items-center gap-2">
              <span className="text-xl">🍕</span>
              <span>{isUr ? 'آپ کا آرڈر کارٹ' : 'Your Order Cart'}</span>
            </h2>
            <p className="text-xs text-stone-500 font-sans mt-0.5">
              {items.length} {items.length === 1 ? 'item' : 'items'} · {RESTAURANT_INFO.name}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPhoneConfigOpen(!isPhoneConfigOpen)}
              className="p-2 rounded-xl text-stone-500 hover:bg-stone-200/60 transition-colors"
              title="Configure WhatsApp Business Number"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                onClose();
              }}
              className="w-9 h-9 rounded-full bg-stone-200/70 hover:bg-stone-300 text-stone-700 flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* WhatsApp Business Number Config Panel */}
        {isPhoneConfigOpen && (
          <div className="p-3.5 bg-amber-50 border-b border-amber-200 text-xs">
            <label className="block font-bold text-stone-800 mb-1">
              WhatsApp Business Number (Configurable):
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customWhatsAppPhone}
                onChange={(e) => setCustomWhatsAppPhone(e.target.value)}
                placeholder="e.g. 923001234567"
                className="flex-1 px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setIsPhoneConfigOpen(false)}
                className="px-3 py-1.5 bg-red-700 text-white font-bold rounded-lg text-xs"
              >
                Save
              </button>
            </div>
            {isSampleWhatsApp && (
              <p className="text-[10px] text-amber-900 mt-1">
                Currently using the sample demonstration phone number. Enter the restaurant&apos;s real WhatsApp number before live ordering.
              </p>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {confirmedOrder ? (
            <div className="py-10 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-serif font-bold text-stone-900">
                  Order #{confirmedOrder.order.orderNumber} Confirmed
                </h3>
                <p className="text-xs text-stone-600 max-w-sm mx-auto leading-relaxed">
                  Verified by our Express server and saved to your order history for{' '}
                  <strong className="font-mono text-red-700">{formatPrice(confirmedOrder.order.total)}</strong>.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#FFF9F2] border border-amber-200 text-xs text-left space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-stone-500">Subtotal</span>
                  <span className="font-mono font-bold">{formatPrice(confirmedOrder.order.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Delivery</span>
                  <span className="font-mono font-bold">
                    {confirmedOrder.order.deliveryFee === 0 ? 'FREE' : formatPrice(confirmedOrder.order.deliveryFee)}
                  </span>
                </div>
                {confirmedOrder.order.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Discount ({confirmedOrder.order.voucherCode})</span>
                    <span className="font-mono">-{formatPrice(confirmedOrder.order.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-amber-200 text-sm font-black text-red-700">
                  <span>Payable ({confirmedOrder.order.paymentMethod === 'cod' ? 'COD' : 'Pickup'})</span>
                  <span className="font-mono">{formatPrice(confirmedOrder.order.total)}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <a
                  href={confirmedOrder.whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-2xl shadow-md flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>{isUr ? 'واٹس ایپ پر پیغام بھیجیں' : 'Send Order Copy via WhatsApp'}</span>
                </a>
                {isSampleWhatsApp && (
                  <p className="text-[11px] text-amber-800">
                    Note: WhatsApp link uses a sample demonstration number unless updated in settings above.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold"
                >
                  View Demo Order Tracker
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-20 text-center">
              <div className="w-20 h-20 mx-auto mb-3 rounded-3xl bg-amber-100 text-red-700 flex items-center justify-center text-4xl shadow-sm">
                🍕
              </div>
              <h3 className="text-base font-bold text-stone-800 font-serif">
                {isUr ? 'آپ کا کارٹ خالی ہے' : 'Your Cart is Hungry'}
              </h3>
              <p className="text-xs text-stone-500 max-w-xs mx-auto mt-1 leading-relaxed">
                {isUr
                  ? 'زم زم پیزا سلائس کے مینیو سے لذیذ پیزا، زنگر برگر یا ڈیلز منتخب کریں!'
                  : 'Add freshly baked pizzas, crispy zinger burgers, or combo deals from the menu!'}
              </p>
            </div>
          ) : (
            <>
              {/* Auth Gate Callout when Guest */}
              {!user && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs flex items-center justify-between gap-3">
                  <div className="text-amber-950">
                    <div className="font-bold">Sign in required for checkout</div>
                    <div className="text-[11px] text-amber-900/80">Your cart items are preserved.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openSignInModal('Sign in with Google to verify prices and place your Zam Zam Pizza Slice order.')
                    }
                    className="px-3.5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                </div>
              )}

              {/* Items List */}
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="p-3.5 rounded-2xl border border-stone-200 bg-[#FFF9F2]/60 flex gap-3 text-stone-900"
                  >
                    <img
                      src={item.menuItem.image}
                      alt={item.menuItem.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-stone-100"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <h4 className="text-sm font-bold text-stone-900 truncate font-serif">
                          {isUr ? item.menuItem.urduName || item.menuItem.name : item.menuItem.name}
                        </h4>
                        <span className="text-sm font-black text-red-700 shrink-0 font-mono">
                          {formatPrice(item.totalPrice)}
                        </span>
                      </div>
                      {item.customizationSummary && (
                        <div className="text-[11px] text-amber-900/80 mt-1 font-medium line-clamp-2">
                          {item.customizationSummary}
                        </div>
                      )}
                      <div className="mt-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartItemId)}
                          className="text-stone-400 hover:text-red-600 transition-colors p-1"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-2 bg-white rounded-lg border border-stone-200 px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.cartItemId, item.quantity - 1)}
                            className="text-stone-600 hover:text-stone-900"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold text-stone-800 w-5 text-center tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.cartItemId, item.quantity + 1)}
                            className="text-stone-600 hover:text-stone-900"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Fulfillment */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">
                  {isUr ? 'آرڈر کی قسم' : 'Order Fulfillment'}
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setOrderType('delivery')}
                    className={`p-3 rounded-2xl border text-center font-bold flex items-center justify-center gap-2 transition-all ${
                      orderType === 'delivery'
                        ? 'border-red-700 bg-red-50 text-red-950 ring-1 ring-red-700'
                        : 'border-stone-200 bg-white text-stone-600'
                    }`}
                  >
                    <Bike className="w-4 h-4" />
                    <span>{isUr ? 'ہوم ڈیلیوری' : 'Home Delivery'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType('pickup')}
                    className={`p-3 rounded-2xl border text-center font-bold flex items-center justify-center gap-2 transition-all ${
                      orderType === 'pickup'
                        ? 'border-red-700 bg-red-50 text-red-950 ring-1 ring-red-700'
                        : 'border-stone-200 bg-white text-stone-600'
                    }`}
                  >
                    <Store className="w-4 h-4" />
                    <span>{isUr ? 'خود آ کر لیں' : 'Takeaway / Pickup'}</span>
                  </button>
                </div>
              </div>

              {/* Customer Details */}
              <div className="p-4 bg-[#FFF9F2] rounded-2xl border border-amber-200 space-y-3">
                <h3 className="text-xs font-black text-stone-900 uppercase tracking-wide">
                  {isUr ? 'کسٹمر کی معلومات' : 'Customer & Delivery Information'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      {isUr ? 'آپ کا نام *' : 'Your Full Name *'}
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Ali Ahmed"
                      className="w-full text-xs px-3 py-2 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      {isUr ? 'فون / واٹس ایپ *' : 'Phone / WhatsApp *'}
                    </label>
                    <input
                      type="text"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full text-xs px-3 py-2 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                </div>

                {orderType === 'delivery' && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-stone-700">
                          {isUr ? 'ڈیلیوری ایڈریس (چوک مرلی)' : 'Delivery Address (Chowk Marley)'}
                        </label>
                        <button
                          type="button"
                          onClick={handleDetectLiveLocation}
                          className="flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md hover:bg-emerald-100"
                        >
                          <Crosshair className="w-3 h-3" />
                          <span>{gpsStatus === 'locating' ? 'Locating...' : isUr ? 'لائیو پن سیٹ کریں' : 'Set GPS Pin'}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={addressInput}
                        onChange={(e) => setAddressInput(e.target.value)}
                        placeholder="Street, House #, Sector in Chowk Marley..."
                        className="w-full text-xs px-3 py-2 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        {isUr ? 'قریبی لینڈ مارک' : 'Nearby Landmark'}
                      </label>
                      <input
                        type="text"
                        value={nearbyLandmark}
                        onChange={(e) => setNearbyLandmark(e.target.value)}
                        placeholder="e.g. Near Main Masjid / Commercial Market"
                        className="w-full text-xs px-3 py-2 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>

                    <div
                      onClick={handleMapClick}
                      className="relative h-28 rounded-xl border border-amber-300 bg-amber-50/50 overflow-hidden cursor-crosshair shadow-inner"
                      title="Tap anywhere to adjust delivery pin in Chowk Marley"
                    >
                      <svg className="absolute inset-0 w-full h-full opacity-40">
                        <defs>
                          <pattern id="cartGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#d97706" strokeWidth="1" />
                          </pattern>
                        </defs>
                        <rect width="100%" height="100%" fill="url(#cartGrid)" />
                        <circle cx="50%" cy="50%" r="20" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" />
                        <text x="50%" y="53%" textAnchor="middle" fontSize="7" fill="#78350f" fontWeight="bold">
                          Chowk Marley
                        </text>
                      </svg>
                      <div
                        className="absolute -translate-x-1/2 -translate-y-full transition-all duration-200 flex flex-col items-center pointer-events-none"
                        style={{ left: `${pinOffset.x}%`, top: `${pinOffset.y}%` }}
                      >
                        <div className="w-6 h-6 rounded-full bg-red-700 text-white flex items-center justify-center text-xs font-bold shadow-md border-2 border-white">
                          📍
                        </div>
                      </div>
                      <div className="absolute bottom-1 right-2 text-[9px] text-stone-600 bg-white/85 px-1.5 py-0.5 rounded">
                        Sample pin map ({pinCoords.lat.toFixed(4)}, {pinCoords.lng.toFixed(4)})
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    {isUr ? 'خصوصی ہدایات' : 'Special Instructions'}
                  </label>
                  <input
                    type="text"
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    placeholder="e.g. Call before arrival, extra spicy..."
                    className="w-full text-xs px-3 py-2 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>

              {/* Server-Validated Promo Voucher */}
              <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-800 mb-2">
                  <Tag className="w-3.5 h-3.5 text-red-700" />
                  <span>{isUr ? 'پرومو واؤچر (سرور تصدیق شدہ)' : 'Apply Promo Voucher (Server Verified)'}</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="SLICE20 or FREEDEL"
                    className="flex-1 text-xs px-3 py-2 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-red-700 font-mono uppercase"
                  />
                  <button
                    type="button"
                    disabled={voucherLoading}
                    onClick={applyPromo}
                    className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors disabled:opacity-60"
                  >
                    {voucherLoading ? '...' : isUr ? 'لاگو کریں' : 'Apply'}
                  </button>
                </div>

                {appliedVoucher && (
                  <div className="mt-2 text-[11px] text-emerald-700 flex items-center justify-between font-bold">
                    <span>
                      ✓ {appliedVoucher.code} ({appliedVoucher.freeDelivery ? 'Free delivery' : `${appliedVoucher.discountPercent}% off`} verified)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedVoucher(null)}
                      className="text-stone-400 hover:text-stone-600 text-[10px]"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {voucherError && (
                  <div className="mt-1.5 text-[11px] text-red-600 font-medium">{voucherError}</div>
                )}
              </div>

              {/* Payment Methods (COD / Pickup only) */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-2">
                  {isUr ? 'طریقہ ادائیگی' : 'Payment Method'}
                </label>
                <div className="p-3 rounded-2xl border border-red-700 bg-red-50 text-red-950 font-bold text-xs">
                  <div>{orderType === 'delivery' ? 'Cash on Delivery (COD)' : 'Cash on Pickup'}</div>
                  <div className="text-[11px] text-stone-600 font-normal mt-0.5">
                    Pay in PKR upon receiving your freshly baked order. Online payments are not simulated.
                  </div>
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="pt-3 border-t border-stone-200 text-xs space-y-1.5 text-stone-600">
                <div className="flex justify-between">
                  <span>Subtotal (Sample Prices)</span>
                  <span className="font-bold text-stone-900 font-mono">{formatPrice(subtotal)}</span>
                </div>
                {orderType === 'delivery' && (
                  <div className="flex justify-between">
                    <span>Delivery Fee (Chowk Marley)</span>
                    <span className="font-bold text-stone-900 font-mono">
                      {deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}
                    </span>
                  </div>
                )}
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Discount ({appliedVoucher?.code})</span>
                    <span className="font-mono">-{formatPrice(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-red-700 pt-2 border-t border-stone-200">
                  <span>Estimated Total</span>
                  <span className="font-mono text-lg">{formatPrice(grandTotal)}</span>
                </div>
              </div>

              {formError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-xl text-xs font-bold border border-red-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action */}
        {!confirmedOrder && items.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-amber-100 bg-[#FFF9F2] space-y-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmOrder}
              className="w-full py-3.5 px-4 bg-red-700 hover:bg-red-800 disabled:opacity-60 active:scale-[0.99] text-white font-bold text-sm rounded-2xl shadow-md shadow-red-700/25 flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-2">
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-amber-300" />
                )}
                <span>
                  {submitting
                    ? isUr
                      ? 'تصدیق ہو رہی ہے...'
                      : 'Verifying & Saving...'
                    : user
                    ? isUr
                      ? 'آرڈر کی تصدیق کریں'
                      : 'Confirm & Save Order'
                    : isUr
                    ? 'چیک آؤٹ کے لیے سائن ان کریں'
                    : 'Sign In to Confirm Order'}
                </span>
              </div>
              <span className="font-mono font-black text-amber-200 text-base">{formatPrice(grandTotal)}</span>
            </button>

            <p className="text-[10px] text-stone-500 text-center leading-tight">
              Totals are recomputed on our Express server before saving. A WhatsApp message link is provided right after confirmation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
