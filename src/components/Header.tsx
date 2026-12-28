import React from 'react';
import { ShoppingBag, Phone, Clock, User, Shield, ClipboardList, Award } from 'lucide-react';
import type { RestaurantInfo } from '../types/pizza';
import { formatPrice } from '../utils/currency';
import { useAuth } from '../contexts/AuthContext';
import { NotificationBell } from './NotificationBell';

interface Props {
  restaurantInfo: RestaurantInfo;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  language: 'en' | 'ur';
  onToggleLanguage: () => void;
  activeOrderCount: number;
  onOpenActiveOrder: () => void;
  onOpenOrderHistory: () => void;
  onOpenAdmin: () => void;
  onOpenRewards: () => void;
  activeSection: string;
  onNavigate: (sectionId: string) => void;
}

export const Header: React.FC<Props> = ({
  restaurantInfo,
  cartCount,
  cartTotal,
  onOpenCart,
  language,
  onToggleLanguage,
  activeOrderCount,
  onOpenActiveOrder,
  onOpenOrderHistory,
  onOpenAdmin,
  onOpenRewards,
  activeSection,
  onNavigate,
}) => {
  const isUr = language === 'ur';
  const { user, isAdmin, openSignInModal } = useAuth();

  const navLinks = [
    { id: 'hero', label: 'Home', urduLabel: 'ہوم' },
    { id: 'menu', label: 'Menu', urduLabel: 'مینیو' },
    { id: 'deals', label: 'Deals', urduLabel: 'ڈیلز' },
    { id: 'location', label: 'Location', urduLabel: 'مقام' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-amber-100 shadow-xs">
      {/* Top micro-announcement bar */}
      <div className="bg-[#171717] text-stone-200 text-[11px] py-1.5 px-4 font-medium">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 truncate">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              <strong className="text-amber-400">{restaurantInfo.name}</strong> · {restaurantInfo.location}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-4 shrink-0 text-stone-300">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-400" />
              <span>{restaurantInfo.openingHours}</span>
            </span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Phone className="w-3 h-3 text-emerald-400" />
              <span>{restaurantInfo.phone || '+923019522245'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Navigation Bar (Clean 3-zone single row) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Identity */}
        <button
          type="button"
          onClick={() => onNavigate('hero')}
          className="flex items-center gap-2.5 text-left select-none group shrink-0"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-red-600 to-red-800 text-white flex items-center justify-center text-xl shadow-md shadow-red-700/25 border border-amber-300/40 group-hover:scale-105 transition-transform">
            🍕
          </div>
          <div>
            <div className="text-base sm:text-xl font-black tracking-tight text-[#171717] font-serif leading-none whitespace-nowrap">
              ZAM ZAM <span className="text-red-700">PIZZA SLICE</span>
            </div>
            <div className="text-[11px] text-amber-900/80 font-medium font-sans mt-0.5 hidden sm:block">
              {isUr ? 'تازہ دم پیزا اور فاسٹ فوڈ' : restaurantInfo.tagline}
            </div>
          </div>
        </button>

        {/* Zone 2: Center Navigation Links */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-semibold text-stone-700">
          {navLinks.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                className={`transition-colors py-1 relative whitespace-nowrap ${
                  isActive ? 'text-red-700 font-bold' : 'text-stone-600 hover:text-red-700'
                }`}
              >
                {isUr ? link.urduLabel : link.label}
                {isActive && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-red-700 rounded-full" />}
              </button>
            );
          })}

          <NotificationBell />

          <button
            type="button"
            onClick={() => {
              if (!user) {
                openSignInModal('Sign in to view your saved orders and delivery profile.');
              } else {
                onOpenOrderHistory();
              }
            }}
            className="text-stone-600 hover:text-red-700 transition-colors py-1 flex items-center gap-1 whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{isUr ? 'آرڈرز' : 'Orders'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenRewards}
            className="text-stone-600 hover:text-red-700 transition-colors py-1 flex items-center gap-1 whitespace-nowrap"
          >
            <Award className="w-3.5 h-3.5 text-amber-600" />
            <span>{isUr ? 'ریوارڈز' : 'Rewards'}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-stone-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-red-700" />
              <span>Admin</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Account, Language & Cart Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {activeOrderCount > 0 && (
            <button
              type="button"
              onClick={onOpenActiveOrder}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold hover:bg-emerald-100 transition-colors"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{isUr ? 'ٹریکر' : 'Tracker'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRewards}
            className="text-stone-600 hover:text-red-700 transition-colors py-1 flex items-center gap-1 whitespace-nowrap"
          >
            <Award className="w-3.5 h-3.5 text-amber-600" />
            <span>{isUr ? 'ریوارڈز' : 'Rewards'}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="lg:hidden p-2 rounded-xl bg-amber-100 text-red-700 border border-amber-300"
              aria-label="Open admin dashboard"
              title="Admin Dashboard"
            >
              <Shield className="w-4 h-4" />
            </button>
          )}

          <NotificationBell />

          <button
            type="button"
            onClick={() => {
              if (!user) {
                openSignInModal('Sign in to place orders, apply promos, and save order history.');
              } else {
                onOpenOrderHistory();
              }
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-stone-200 text-stone-800 hover:bg-stone-100 text-xs font-bold transition-colors"
            title={user ? user.email || 'Account' : 'Sign In'}
          >
            <User className="w-3.5 h-3.5 text-red-700" />
            <span className="hidden sm:inline max-w-[96px] truncate">
              {user ? (user.displayName?.split(' ')[0] || 'Account') : isUr ? 'سائن ان' : 'Sign In'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 text-stone-800 hover:bg-stone-100 text-xs font-bold transition-colors whitespace-nowrap"
          >
            {language === 'en' ? 'اردو' : 'EN'}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-red-700 hover:bg-red-800 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-md shadow-red-700/25 transition-all"
          >
            <ShoppingBag className="w-4 h-4 text-white" />
            <span className="hidden sm:inline">{isUr ? 'کارٹ' : 'Cart'}</span>
            {cartCount > 0 && (
              <span className="bg-amber-400 text-stone-950 text-[11px] font-black px-1.5 rounded-full tabular-nums">
                {cartCount}
              </span>
            )}
            {cartTotal > 0 && (
              <span className="hidden sm:inline font-mono font-bold border-l border-red-500/80 pl-2 tabular-nums">
                {formatPrice(cartTotal)}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
