import type { PrSummary } from '@/types/pr';

interface StatsBarProps {
  summary: PrSummary;
  onSelectTab: (tab: 'overview' | 'my-prs' | 'team') => void;
}

export function StatsBar({ summary, onSelectTab }: StatsBarProps) {
  const cards = [
    {
      label: 'Priority',
      title: 'Needs attention',
      value: summary.needsAttention,
      accent: 'border-t-red-500 text-red-400',
      onClick: () => onSelectTab('overview'),
    },
    {
      label: 'Ready to merge',
      title: 'Ready to merge',
      value: summary.readyToMerge,
      accent: 'border-t-emerald-500 text-emerald-400',
      onClick: () => onSelectTab('my-prs'),
    },
    {
      label: 'Pending',
      title: 'Pending checks or review',
      value: summary.pending,
      accent: 'border-t-amber-500 text-amber-400',
      onClick: () => onSelectTab('my-prs'),
    },
    {
      label: 'Team',
      title: 'Team open PRs',
      value: summary.teamOpen,
      accent: 'border-t-sky-500 text-sky-400',
      onClick: () => onSelectTab('team'),
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-1.5">
      {cards.map((card) => (
        <button
          key={card.label}
          type="button"
          title={card.title}
          onClick={card.onClick}
          className={`min-w-0 rounded-xl border border-slate-700/60 border-t-2 ${card.accent} bg-slate-800/60 hover:bg-slate-800/90 px-1.5 py-2 text-center transition-colors cursor-pointer`}
        >
          <div className="text-lg font-bold leading-none tabular-nums">{card.value}</div>
          <div className="mt-1 truncate text-[10px] font-medium text-slate-400 leading-tight">
            {card.label}
          </div>
        </button>
      ))}
    </div>
  );
}
