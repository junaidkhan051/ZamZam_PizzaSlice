import React, { useState } from 'react';
import { X, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface Props {
  language: 'en' | 'ur';
}

export const SignInModal: React.FC<Props> = ({ language }) => {
  const { isSignInModalOpen, closeSignInModal, login, register, signInReason, authError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const isUr = language === 'ur';

  if (!isSignInModalOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') await login(email.trim(), password);
      else await register(name.trim(), email.trim(), password, phone.trim());
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full rounded-xl border border-stone-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-amber-200 overflow-hidden">
        <div className="bg-[#171717] px-6 py-5 text-white flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold font-serif">
              {mode === 'login'
                ? (isUr ? 'زم زم اکاؤنٹ سائن ان' : 'Sign In to Zam Zam')
                : (isUr ? 'نیا اکاؤنٹ بنائیں' : 'Create Zam Zam Account')}
            </h2>
            <p className="text-xs text-stone-300 mt-0.5">
              {isUr ? 'محفوظ چیک آؤٹ اور آرڈر ہسٹری کے لیے' : 'Required for checkout & order history'}
            </p>
          </div>
          <button type="button" onClick={closeSignInModal} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors" aria-label="Close sign in">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {signInReason && (
            <div className="p-3.5 rounded-2xl bg-[#FFF9F2] border border-amber-200 text-xs text-stone-700 leading-relaxed">
              {signInReason}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1">
            <button type="button" onClick={() => setMode('login')} className={`rounded-xl py-2 text-sm font-bold ${mode === 'login' ? 'bg-white shadow text-red-700' : 'text-stone-600'}`}>
              {isUr ? 'سائن ان' : 'Sign In'}
            </button>
            <button type="button" onClick={() => setMode('register')} className={`rounded-xl py-2 text-sm font-bold ${mode === 'register' ? 'bg-white shadow text-red-700' : 'text-stone-600'}`}>
              {isUr ? 'رجسٹر' : 'Register'}
            </button>
          </div>

          {mode === 'register' && (
            <>
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={isUr ? 'پورا نام' : 'Full name'} required minLength={2} autoComplete="name" />
              <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" autoComplete="tel" />
            </>
          )}
          <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" required autoComplete="email" />
          <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isUr ? 'پاس ورڈ' : 'Password'} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="w-full py-3.5 px-4 rounded-2xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-red-700/20 flex items-center justify-center gap-2.5 transition-all active:scale-[0.99]">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{mode === 'login' ? (isUr ? 'سائن ان کریں' : 'Sign In') : (isUr ? 'اکاؤنٹ بنائیں' : 'Create Account')}</span>
          </button>

          <p className="text-[11px] text-center text-stone-400 leading-relaxed">
            {isUr
              ? 'مینیو براؤز کرنے کے لیے لاگ ان کی ضرورت نہیں ہے۔'
              : 'You can browse the full menu as a guest. Sign in is only required when placing or tracking orders.'}
          </p>
        </form>
      </div>
    </div>
  );
};
