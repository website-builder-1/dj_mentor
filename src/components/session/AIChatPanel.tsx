import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChatMessage } from '@/lib/aiProviderService';

interface SessionChatMessage extends ChatMessage {
  id: string;
  timestamp: number;
}

interface AIChatPanelProps {
  isOpen: boolean;
  isSending: boolean;
  hasUnread: boolean;
  messages: SessionChatMessage[];
  onToggle: () => void;
  onSend: (message: string) => Promise<void> | void;
}

export const AIChatPanel = ({
  isOpen,
  isSending,
  hasUnread,
  messages,
  onToggle,
  onSend,
}: AIChatPanelProps) => {
  const [draft, setDraft] = useState('');
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const visibleMessages = useMemo(() => messages.slice(-50), [messages]);

  useEffect(() => {
    if (!viewportRef.current) {
      return;
    }
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, [visibleMessages, isOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) {
      return;
    }
    setDraft('');
    await onSend(trimmed);
  };

  return (
    <div className="pointer-events-none fixed right-0 top-12 z-40" style={{ height: 'calc(100vh - 48px)' }}>
      <div className="relative h-full pointer-events-auto" style={{ height: 'calc(100vh - 48px)' }}>
        <button
          type="button"
          onClick={onToggle}
          className="absolute left-0 top-6 -translate-x-full rounded-l-xl border border-r-0 border-white/10 bg-[#0f0f0f] px-3 py-2 text-[11px] font-mono text-white/78 shadow-[-8px_10px_24px_rgba(0,0,0,0.28)] backdrop-blur-sm transition-colors hover:text-white"
        >
          {isOpen ? '✕' : '💬 Ask AI'}
          {!isOpen && hasUnread && (
            <span className="ml-2 inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          )}
        </button>

        <aside
          className={`overflow-hidden border-l border-white/8 bg-[#0a0a0a] shadow-[-18px_0_32px_rgba(0,0,0,0.34)] backdrop-blur-sm transition-[width] duration-300 ease-out ${
            isOpen ? 'w-80' : 'w-0 border-l-transparent shadow-none'
          }`}
          style={{ height: 'calc(100vh - 48px)' }}
        >
          <div className="flex min-w-80 flex-col" style={{ height: 'calc(100vh - 48px)' }}>
            <div className="border-b border-white/8 bg-[#111111] px-4 py-3">
              <div className="text-xs font-semibold text-white/88">DJ Mentor Chat</div>
              <p className="mt-1 text-[11px] text-white/48">Ask about timing, transitions, EQ choices, or what to do next.</p>
            </div>

            <div ref={viewportRef} className="space-y-3 overflow-y-auto px-4 py-4" style={{ flex: 1, minHeight: 0 }}>
              {visibleMessages.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#1a1a1a] px-4 py-4 text-sm text-[#e2e8f0]">
                  Ask your DJ mentor anything...
                </div>
              ) : (
                visibleMessages.map((message) => (
                  <div
                    key={message.id}
                    className={`rounded-lg border px-3 py-2 ${
                      message.role === 'assistant'
                        ? 'border-white/10 bg-[rgba(0,0,0,0.8)] text-[#e2e8f0]'
                        : 'border-emerald-400/15 bg-[#1e3a2e] text-[#86efac]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3 text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                      <span>{message.role === 'assistant' ? '🤖 Mentor' : '👤 You'}</span>
                      <span>{new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{message.content}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSubmit}
              className="border-t border-white/10 px-4 pt-3"
              style={{ flexShrink: 0, paddingBottom: 'max(env(safe-area-inset-bottom, 56px), 56px)' }}
            >
              <div className="flex items-center gap-2">
                <Input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Ask your DJ mentor anything..."
                  className="h-9 border-white/10 bg-black/40 text-sm text-[#e2e8f0]"
                  disabled={isSending}
                />
                <Button variant="hero" size="sm" type="submit" disabled={isSending || draft.trim().length === 0}>
                  {isSending ? '...' : 'Send'}
                </Button>
              </div>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
};
