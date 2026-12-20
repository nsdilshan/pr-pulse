import type { PrSummary } from '@/types/pr';

interface StatsBarProps {
  summary: PrSummary;
  onSelectTab: (tab: 'overview' | 'my-prs' | 'team') => void;
}

export function StatsBar({ summary, onSelectTab }: StatsBarProps) {
  const cards = [
    {
      label: 'Needs Attention',
      value: summary.needsAttention,
      accent: 'border-t-red-500 text-red-400',
      onClick: () => onSelectTab('overview'),
    },
    {
      label: 'Ready to Merge',
      value: summary.readyToMerge,
      accent: 'border-t-emerald-500 text-emerald-400',
      onClick: () => onSelectTab('my-prs'),
    },
    {
      label: 'Waiting Review',
      value: summary.pending,
      accent: 'border-t-amber-500 text-amber-400',
      onClick: () => onSelectTab('my-prs'),
    },
    {
      label: 'Team Open',
      value: summary.teamOpen,
      accent: 'border-t-sky-500 text-sky-400',
      onClick: () => onSelectTab('team'),
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-2">
      {cards.map((card) => (
        <button
          key={card.label}
          type="button"
          onClick={card.onClick}
          className={`rounded-xl border border-slate-700/60 border-t-2 ${card.accent} bg-slate-800/60 hover:bg-slate-800/90 px-2 py-2 text-center transition-colors cursor-pointer`}
        >
          <div className="text-lg font-bold leading-none">{card.value}</div>
          <div className="mt-1 text-[10px] font-medium text-slate-400 leading-tight">
            {card.label}
          </div>
        </button>
      ))}
    </div>
  );
}
