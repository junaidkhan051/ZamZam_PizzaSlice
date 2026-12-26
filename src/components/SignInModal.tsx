import React, { useState } from 'react';
import { X, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface Props {
  language: 'en' | 'ur';
}

export const SignInModal: React.FC<Props> = ({ language }) => {
  const { isSignInModalOpen, closeSignInModal, signInWithGoogle, signInReason, authError } = useAuth();
  const [loading, setLoading] = useState(false);
  const isUr = language === 'ur';

  if (!isSignInModalOpen) return null;

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-amber-200 overflow-hidden">
        <div className="bg-[#171717] px-6 py-5 text-white flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold font-serif">
              {isUr ? 'زم زم اکاؤنٹ سائن ان' : 'Sign In to Zam Zam'}
            </h2>
            <p className="text-xs text-stone-300 mt-0.5">
              {isUr ? 'محفوظ چیک آؤٹ اور آرڈر ہسٹری کے لیے لاگ ان کریں' : 'Required for checkout & order history'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeSignInModal}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            aria-label="Close sign in"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {signInReason && (
            <div className="p-3.5 rounded-2xl bg-[#FFF9F2] border border-amber-200 text-xs text-stone-700 leading-relaxed">
              {signInReason}
            </div>
          )}

          <div className="space-y-2.5 text-xs text-stone-600">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                {isUr
                  ? 'آپ کے تمام آرڈر کی قیمتیں اور پرومو کوڈز سرور پر تصدیق کیے جاتے ہیں۔'
                  : 'Every order total and promo discount is verified securely by our server before confirmation.'}
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {isUr
                  ? 'اپنے پچھلے آرڈرز اور لائیو اسٹیٹس کسی بھی ڈیوائس پر دیکھیں۔'
                  : 'Track live kitchen progress and return to your past Chowk Marley orders anytime.'}
              </span>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full py-3.5 px-4 rounded-2xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-red-700/20 flex items-center justify-center gap-2.5 transition-all active:scale-[0.99]"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isUr ? 'سائن ان ہو رہا ہے...' : 'Signing in...'}</span>
              </>
            ) : (
              <span>{isUr ? 'Google کے ساتھ جاری رکھیں' : 'Continue with Google'}</span>
            )}
          </button>

          <p className="text-[11px] text-center text-stone-400 leading-relaxed">
            {isUr
              ? 'مینیو براؤز کرنے کے لیے لاگ ان کی ضرورت نہیں ہے۔'
              : 'You can browse the full menu as a guest. Sign in is only required when placing or tracking orders.'}
          </p>
        </div>
      </div>
    </div>
  );
};
