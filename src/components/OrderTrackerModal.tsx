import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { X, MapPin, AlertCircle, Ban } from 'lucide-react';
import { db } from '../firebase';
import { Order, OrderStatus } from '../types/pizza';
import { RESTAURANT_INFO } from '../data/menuData';
import { formatPrice } from '../utils/currency';

interface Props {
  order: Order | null;
  onClose: () => void;
  language: 'en' | 'ur';
}

export const OrderTrackerModal: React.FC<Props> = ({ order, onClose, language }) => {
  const isUr = language === 'ur';
  const [liveStatus, setLiveStatus] = useState<OrderStatus>(order?.status || 'confirmed');
  const [progressPercent, setProgressPercent] = useState<number>(order?.progressPercent || 20);
  const [remainingMinutes, setRemainingMinutes] = useState<number>(order?.estimatedDeliveryMinutes || 25);

  useEffect(() => {
    if (!order) return;
    setLiveStatus(order.status);
    setProgressPercent(order.progressPercent || 20);
    setRemainingMinutes(order.estimatedDeliveryMinutes || 25);

    // Sync live with Firestore order status updated by Admin Dashboard
    if (order.id && !order.id.startsWith('ord_')) {
      const unsub = onSnapshot(
        doc(db, 'orders', order.id),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            if (data.status) setLiveStatus(data.status as OrderStatus);
            if (typeof data.progressPercent === 'number') setProgressPercent(data.progressPercent);
            if (typeof data.estimatedDeliveryMinutes === 'number') {
              setRemainingMinutes(data.estimatedDeliveryMinutes);
            }
          }
        },
        (err) => {
          console.warn('Live order tracker listener error:', err);
        }
      );
      return () => unsub();
    }
  }, [order]);

  if (!order) return null;

  const steps = [
    { key: 'confirmed', label: isUr ? 'آرڈر موصول ہوا' : 'Confirmed', desc: isUr ? 'آرڈر کچن کو مل گیا ہے' : 'Saved & verified by server' },
    { key: 'preparing', label: isUr ? 'تیاری شروع' : 'Preparing', desc: isUr ? 'تازہ آٹا اور مصالحہ جات' : 'Dough & toppings prepped' },
    { key: 'baking', label: isUr ? 'اوون میں تیار' : 'Baking', desc: isUr ? 'گرما گرم بیکنگ جاری' : 'Freshly baked in oven' },
    { key: 'on_the_way', label: isUr ? 'راستے میں' : 'On the Way', desc: isUr ? 'چوک مرلی ڈیلیوری جاری' : 'Demo route progress' },
    { key: 'delivered', label: isUr ? 'پہنچ گیا' : 'Delivered', desc: isUr ? 'خوشگوار کھانے کا لطف!' : 'Order completed' },
  ];

  const ranks: Record<string, number> = {
    confirmed: 1,
    preparing: 2,
    baking: 3,
    on_the_way: 4,
    delivered: 5,
  };
  const currentRank = ranks[liveStatus] || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-amber-200">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between bg-[#171717] text-white">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold font-serif">
                {isUr ? 'آرڈر اسٹیٹس ٹریکر' : 'Order Status & Demo Tracker'}
              </h2>
              <span className="text-[10px] bg-amber-400 text-stone-950 font-bold px-2 py-0.5 rounded-full">
                DEMO MAP
              </span>
            </div>
            <p className="text-xs text-stone-300 font-sans mt-0.5">
              Order #{order.orderNumber} · {RESTAURANT_INFO.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            aria-label="Close tracker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-[11px] text-amber-900 flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span>
            Status syncs live with the Admin Dashboard in Firestore. The map below is a demo visualization, not live GPS telemetry.
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {liveStatus === 'cancelled' ? (
            <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3">
              <Ban className="w-8 h-8 shrink-0" />
              <div>
                <div className="font-bold text-sm">Order Cancelled</div>
                <div className="text-xs text-red-700/80">
                  This order was cancelled and will not be prepared or dispatched.
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="p-4 rounded-2xl bg-gradient-to-r from-red-700 to-red-800 text-white flex items-center justify-between shadow-md">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-red-200">
                    {isUr ? 'موجودہ حالت' : 'Current Order Stage'}
                  </span>
                  <div className="text-2xl sm:text-3xl font-black mt-0.5 font-serif capitalize">
                    {liveStatus.replace('_', ' ')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-red-200">Est. Time</div>
                  <div className="text-xl font-mono font-bold">
                    {liveStatus === 'delivered' ? 'Done' : `${remainingMinutes} min`}
                  </div>
                </div>
              </div>

              {/* Stylized Demo Map */}
              <div className="relative h-44 rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center">
                <svg className="absolute inset-0 w-full h-full opacity-40" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <pattern id="trackGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#cbd5e1" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#trackGrid)" />
                  <path
                    d="M 60 130 Q 180 110 280 75 T 480 55"
                    fill="none"
                    stroke="#c62828"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray="8 6"
                  />
                </svg>

                <div className="absolute left-6 bottom-5 flex flex-col items-center">
                  <div className="w-9 h-9 rounded-full bg-red-700 text-white flex items-center justify-center shadow-lg border-2 border-white text-base">
                    🍕
                  </div>
                  <span className="text-[10px] font-bold text-stone-800 bg-white/95 px-2 py-0.5 rounded shadow mt-1">
                    Zam Zam Branch
                  </span>
                </div>

                <div
                  className="absolute transition-all duration-700 ease-out z-10 flex flex-col items-center"
                  style={{
                    left: `${Math.min(82, Math.max(16, progressPercent * 0.8 + 10))}%`,
                    top: `${Math.max(22, 68 - progressPercent * 0.42)}%`,
                  }}
                >
                  <div className="w-9 h-9 rounded-full bg-amber-400 text-stone-950 flex items-center justify-center shadow-xl border-2 border-white text-base">
                    🛵
                  </div>
                  <span className="text-[10px] font-bold text-stone-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full shadow mt-1 whitespace-nowrap">
                    {progressPercent}% Progress
                  </span>
                </div>

                <div className="absolute right-6 top-5 flex flex-col items-center">
                  <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg border-2 border-white">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="text-[10px] font-bold text-stone-900 bg-white/95 border border-emerald-300 px-2 py-0.5 rounded-full shadow mt-1 whitespace-nowrap">
                    {order.customerName}
                  </div>
                </div>
              </div>

              {/* Stages */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {steps.map((st) => {
                  const targetRank = ranks[st.key];
                  const state = currentRank > targetRank ? 'completed' : currentRank === targetRank ? 'current' : 'upcoming';
                  return (
                    <div
                      key={st.key}
                      className={`p-2.5 rounded-2xl border transition-all ${
                        state === 'completed'
                          ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                          : state === 'current'
                          ? 'bg-red-50 border-red-500 text-red-950 ring-1 ring-red-500/30'
                          : 'bg-stone-50 border-stone-200 text-stone-400'
                      }`}
                    >
                      <div className="text-[11px] font-bold">
                        {state === 'completed' ? '✓ ' : ''}
                        {st.label}
                      </div>
                      <p className="text-[10px] leading-tight opacity-80 mt-0.5">{st.desc}</p>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Customer & Order Summary */}
          <div className="p-4 rounded-2xl bg-[#FFF9F2] border border-amber-200 text-xs space-y-1.5">
            <div className="font-bold text-stone-900 flex justify-between gap-2">
              <span>{order.customerName}</span>
              <span className="text-stone-500 font-mono">{order.contactNumber}</span>
            </div>
            <div className="text-stone-600">
              <strong>Address:</strong> {order.deliveryAddress}
            </div>
            {order.nearbyLandmark && (
              <div className="text-stone-500 text-[11px]">
                <strong>Landmark:</strong> {order.nearbyLandmark}
              </div>
            )}
          </div>

          <div className="border-t border-stone-100 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
              {isUr ? 'آرڈر کا خلاصہ' : 'Order Summary'}
            </h4>
            <div className="space-y-1.5">
              {order.items.map((it) => (
                <div key={it.cartItemId} className="flex items-center justify-between text-xs py-1 text-stone-700 gap-2">
                  <div className="truncate">
                    <span className="font-bold text-stone-900 mr-1.5">{it.quantity}x</span>
                    <span>{it.menuItem.name}</span>
                  </div>
                  <span className="font-bold font-mono shrink-0">{formatPrice(it.totalPrice)}</span>
                </div>
              ))}
              <div className="border-t border-stone-200 pt-2 flex justify-between text-sm font-black text-red-700">
                <span>{isUr ? 'کل رقم (PKR)' : 'Total Payable (PKR)'}</span>
                <span className="font-mono text-base">{formatPrice(order.total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-stone-100 bg-[#FFF9F2] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 transition-colors"
          >
            {isUr ? 'بند کریں' : 'Close Tracker'}
          </button>
        </div>
      </div>
    </div>
  );
};
