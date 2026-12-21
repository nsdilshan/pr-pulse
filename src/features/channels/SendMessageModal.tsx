import { useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { renderChannelMessage, toChannelPrRef } from '@/lib/channelMessage';
import { tauriApi } from '@/services/tauriApi';
import type { AppSettings, PrItem } from '@/types/pr';

interface SendMessageModalProps {
  prs: PrItem[];
  settings: AppSettings;
  senderLogin?: string | null;
  onClose: () => void;
  onSent: () => void;
}

export function SendMessageModal({
  prs,
  settings,
  senderLogin,
  onClose,
  onSent,
}: SendMessageModalProps) {
  const channelRefs = prs.map(toChannelPrRef);
  const [message, setMessage] = useState(() =>
    renderChannelMessage(settings.channel.messageTemplate, channelRefs, senderLogin),
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const channelLabel =
    settings.channel.channelName.trim() ||
    (settings.channel.provider === 'ms_teams'
      ? 'MS Teams'
      : settings.channel.provider === 'slack'
        ? 'Slack'
        : settings.channel.provider === 'discord'
          ? 'Discord'
          : 'Webhook');

  async function handleSend() {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const result = await tauriApi.sendChannelMessage(message, channelRefs);
      if (!result.ok) {
        setError(result.error || 'Failed to send message.');
        return;
      }
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-message-title"
        className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
          <div>
            <h3 id="send-message-title" className="text-sm font-semibold text-slate-100">
              Send review request
            </h3>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {prs.length} PR{prs.length === 1 ? '' : 's'} → {channelLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 px-3.5 py-3">
          <label className="block text-[11px] text-slate-300" htmlFor="channel-message">
            Message
          </label>
          <textarea
            id="channel-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={8}
            className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none resize-y min-h-[140px]"
          />
          {error && (
            <p className="text-[11px] text-rose-300" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-slate-700/60 px-3.5 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={sending || !message.trim()}
            onClick={() => void handleSend()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
