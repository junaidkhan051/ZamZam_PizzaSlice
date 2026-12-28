import React, { useState } from 'react';
import { Sparkles, X, Send, Loader2, Plus } from 'lucide-react';
import { askCustomerAiAssistant } from '../services/api';
import type { MenuItem } from '../types/pizza';
import { formatPrice } from '../utils/currency';

interface Props {
  language: 'en' | 'ur';
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  items?: MenuItem[];
  provider?: string;
}

export const AiAssistantWidget: React.FC<Props> = ({ language, onQuickAdd, onCustomize }) => {
  const isUr = language === 'ur';
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: isUr
        ? 'السلام علیکم! میں زم زم AI فوڈ اسسٹنٹ ہوں۔ بجٹ، تیز مصالحہ یا ڈیلز کے بارے میں پوچھیں!'
        : 'Hi! I am the Zam Zam AI Food Assistant. Ask me for pizza/burger picks, budget ideas (e.g. "under 1200"), or active promo codes!',
    },
  ]);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = { id: `${Date.now()}-u`, sender: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await askCustomerAiAssistant(trimmed, language);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          sender: 'ai',
          text: res.reply,
          items: res.recommendedItems,
          provider: res.provider,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          sender: 'ai',
          text: err instanceof Error ? err.message : 'Could not reach AI assistant right now.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = isUr
    ? ['بہترین پیزا تجویز کریں', '1200 سے کم ڈیلز', 'پرومو کوڈز بتائیں']
    : ['Best spicy pizza', 'Deals under Rs. 1500', 'Active promo codes'];

  return (
    <div className="fixed bottom-5 left-5 z-40">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 px-4 py-3 rounded-full bg-[#171717] hover:bg-stone-800 text-amber-300 border border-amber-400/40 shadow-2xl text-xs font-bold transition-transform hover:scale-105"
        >
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{isUr ? 'AI مینیو اسسٹنٹ' : 'AI Food Assistant'}</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2.5rem)] sm:w-96 bg-white rounded-3xl shadow-2xl border border-amber-200 overflow-hidden flex flex-col max-h-[78vh]">
          <div className="bg-[#171717] text-white px-4 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-400 text-stone-950 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold font-serif">Zam Zam AI Assistant</div>
                <div className="text-[10px] text-stone-300">Live MongoDB Menu & Promo Concierge</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              aria-label="Close AI assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FFFDF9]">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs whitespace-pre-line leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-red-700 text-white rounded-br-sm'
                      : 'bg-white border border-stone-200 text-stone-800 rounded-bl-sm shadow-xs'
                  }`}
                >
                  {m.text}
                </div>
                {m.items && m.items.length > 0 && (
                  <div className="mt-2 w-full space-y-1.5">
                    {m.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-stone-900 truncate">{item.name}</div>
                          <div className="text-[11px] text-red-700 font-bold">{formatPrice(item.price)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (item.customizable) onCustomize(item);
                            else onQuickAdd(item);
                          }}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold text-[11px] flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{item.customizable ? 'Select' : 'Add'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Thinking...</span>
              </div>
            )}
          </div>

          <div className="px-3 py-2 bg-stone-50 border-t border-stone-100 flex gap-1.5 overflow-x-auto scrollbar-none">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void sendPrompt(qp)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-stone-200 hover:border-red-300 text-[11px] font-semibold text-stone-700"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
            }}
            className="p-3 bg-white border-t border-stone-200 flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isUr ? 'اپنا سوال لکھیں...' : 'Ask for food picks or deals...'}
              className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-red-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

