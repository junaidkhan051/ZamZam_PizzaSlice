import React, { useEffect, useState } from 'react';
import { X, Award, Star, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchMyLoyalty,
  fetchReviews,
  submitReview,
  type LoyaltyTransactionRecord,
  type ReviewRecord,
} from '../services/api';
import type { MenuItem } from '../types/pizza';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  catalog: MenuItem[];
}

export const LoyaltyAndReviewsModal: React.FC<Props> = ({ isOpen, onClose, catalog }) => {
  const { user, openSignInModal } = useAuth();
  const [tab, setTab] = useState<'loyalty' | 'reviews'>('loyalty');
  const [loading, setLoading] = useState(false);

  const [points, setPoints] = useState(0);
  const [earnRule, setEarnRule] = useState('');
  const [transactions, setTransactions] = useState<LoyaltyTransactionRecord[]>([]);

  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (!selectedItemId && catalog.length > 0) setSelectedItemId(catalog[0].id);

    const load = async () => {
      setLoading(true);
      try {
        const rev = await fetchReviews();
        setReviews(rev);
        if (user) {
          const loy = await fetchMyLoyalty();
          setPoints(loy.points);
          setEarnRule(loy.earnRule);
          setTransactions(loy.transactions);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [isOpen, user?.id, catalog.length]);

  if (!isOpen) return null;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openSignInModal('Sign in to submit a food review.');
      return;
    }
    try {
      await submitReview({ menuItemId: selectedItemId, rating, comment });
      setComment('');
      setBanner({ type: 'ok', msg: 'Thank you! Your review has been published.' });
      const rev = await fetchReviews();
      setReviews(rev);
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Could not submit review.' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-[#FFFDF9] rounded-3xl shadow-2xl border border-amber-200 overflow-hidden flex flex-col max-h-[88vh]">
        <div className="bg-[#171717] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-serif font-bold text-lg">Rewards &amp; Customer Reviews</h2>
            <p className="text-xs text-stone-300">Earn points on delivered orders &amp; rate your favorite dishes</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            aria-label="Close rewards modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-white border-b border-stone-200 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('loyalty')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              tab === 'loyalty' ? 'bg-red-700 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Loyalty Points</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('reviews')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              tab === 'reviews' ? 'bg-red-700 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Reviews ({reviews.length})</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {banner && (
            <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
              banner.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'
            }`}>
              {banner.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{banner.msg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex justify-center text-stone-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : tab === 'loyalty' ? (
            !user ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3">
                <Award className="w-10 h-10 text-amber-500 mx-auto" />
                <p className="text-sm font-bold text-stone-800">Sign in to view your Loyalty Points</p>
                <button
                  type="button"
                  onClick={() => openSignInModal('Sign in to view and redeem loyalty points.')}
                  className="px-5 py-2 rounded-xl bg-red-700 text-white text-xs font-bold"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-[#171717] text-white rounded-2xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-amber-300 uppercase font-bold">Available Balance</div>
                    <div className="text-3xl font-black mt-1">{points} pts</div>
                    <div className="text-[11px] text-stone-400 mt-1">{earnRule || '1 point = Rs. 1 value'}</div>
                  </div>
                  <Award className="w-12 h-12 text-amber-400" />
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase text-stone-500">Recent Points Activity</h3>
                  {transactions.length === 0 ? (
                    <div className="bg-white rounded-xl border border-stone-200 p-6 text-center text-xs text-stone-400">
                      No loyalty transactions yet. Complete a delivered order to earn points!
                    </div>
                  ) : (
                    transactions.map((t) => (
                      <div key={t._id} className="bg-white rounded-xl border border-stone-200 px-4 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-stone-900">{t.description}</div>
                          <div className="text-[11px] text-stone-400">{new Date(t.createdAt).toLocaleString()}</div>
                        </div>
                        <span className={`font-black ${t.type === 'earn' ? 'text-emerald-700' : 'text-red-700'}`}>
                          {t.type === 'earn' ? `+${t.points}` : `-${t.points}`} pts
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleReviewSubmit} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
                <h3 className="text-xs font-bold text-stone-900">Write a Review</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold"
                  >
                    {catalog.map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>{r} Star{r > 1 ? 's' : ''}</option>
                    ))}
                  </select>
                </div>
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your feedback about the taste and quality..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold">
                  Submit Review
                </button>
              </form>

              <div className="space-y-2">
                {reviews.length === 0 ? (
                  <div className="bg-white rounded-xl border border-stone-200 p-6 text-center text-xs text-stone-400">
                    No customer reviews yet. Be the first to review!
                  </div>
                ) : (
                  reviews.map((r) => {
                    const itemName = catalog.find((c) => c.id === r.menuItemId)?.name || r.menuItemId;
                    return (
                      <div key={r._id} className="bg-white rounded-xl border border-stone-200 p-4 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-stone-900">{r.userName} · <span className="text-red-700">{itemName}</span></span>
                          <span className="font-bold text-amber-600">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                        </div>
                        {r.comment && <p className="text-xs text-stone-600">{r.comment}</p>}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

