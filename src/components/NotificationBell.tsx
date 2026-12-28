import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '../services/api';

interface Props {
  dark?: boolean;
}

export const NotificationBell: React.FC<Props> = ({ dark = false }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationRecord[]>([]);

  const load = async () => {
    if (!user) return;
    try {
      const data = await fetchNotifications();
      setUnreadCount(data.unreadCount);
      setItems(data.notifications);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    if (!user) return;
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [user?.id]);

  if (!user) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          void load();
        }}
        className={`relative p-2 rounded-xl border transition-colors ${
          dark
            ? 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
            : 'bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700'
        }`}
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white text-stone-900 rounded-2xl shadow-2xl border border-stone-200 z-50 overflow-hidden">
          <div className="px-4 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
            <span className="text-xs font-bold">Notifications ({unreadCount} unread)</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await markAllNotificationsRead();
                  await load();
                }}
                className="text-[11px] font-bold text-red-700 hover:underline flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-stone-100">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-400">No notifications yet.</div>
            ) : (
              items.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={async () => {
                    if (!n.isRead) {
                      await markNotificationRead(n._id);
                      await load();
                    }
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-stone-50 transition-colors ${
                    n.isRead ? 'opacity-70' : 'bg-amber-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-900">{n.title}</span>
                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-stone-600 mt-0.5">{n.message}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

