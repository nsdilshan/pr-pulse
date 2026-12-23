import { Send, X } from 'lucide-react';
import type { AppSettings } from '@/types/pr';

interface SelectionActionBarProps {
  count: number;
  settings: AppSettings;
  channelConfigured: boolean;
  onClear: () => void;
  onSend: () => void;
  onConfigure: () => void;
}

function channelLabel(settings: AppSettings): string {
  if (settings.channel.channelName.trim()) return settings.channel.channelName.trim();
  switch (settings.channel.provider) {
    case 'ms_teams':
      return 'MS Teams';
    case 'slack':
      return 'Slack';
    case 'discord':
      return 'Discord';
    default:
      return 'Channel';
  }
}

export function SelectionActionBar({
  count,
  settings,
  channelConfigured,
  onClear,
  onSend,
  onConfigure,
}: SelectionActionBarProps) {
  if (count < 1) return null;

  const ready = channelConfigured && settings.channel.enabled;

  const destination = channelLabel(settings);

  return (
    <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 text-[11px] font-medium text-sky-200">
          {count} selected
        </span>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 cursor-pointer"
        >
          <X className="h-3 w-3" />
          Clear
        </button>
      </div>

      {ready ? (
        <button
          type="button"
          title={`Send to ${destination}`}
          onClick={onSend}
          className="ml-auto inline-flex max-w-full min-w-0 items-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 cursor-pointer"
        >
          <Send className="h-3 w-3 shrink-0" />
          <span className="truncate">Send to {destination}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onConfigure}
          className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-medium text-amber-200 cursor-pointer"
        >
          Configure channel
        </button>
      )}
    </div>
  );
}
