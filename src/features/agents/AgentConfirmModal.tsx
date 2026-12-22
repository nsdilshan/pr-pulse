import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Terminal, X } from 'lucide-react';
import { tauriApi } from '@/services/tauriApi';
import type { AgentActionKind, AgentPreflightResult, AgentRunResult, PrItem } from '@/types/pr';

const ACTION_LABELS: Record<AgentActionKind, string> = {
  fix_ci: 'Fix CI',
  address_comments: 'Address comments',
  fix_ci_and_address_comments: 'Fix CI + address comments',
};

interface AgentConfirmModalProps {
  pr: PrItem;
  action: AgentActionKind;
  onClose: () => void;
  onLaunched: (result: AgentRunResult) => void;
}

export function AgentConfirmModal({ pr, action, onClose, onLaunched }: AgentConfirmModalProps) {
  const [preflight, setPreflight] = useState<AgentPreflightResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void tauriApi
      .agentPreflight(pr.id)
      .then((res) => {
        if (active) setPreflight(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pr.id]);

  async function handleContinue() {
    if (running) return;
    setRunning(true);
    setError(null);
    try {
      const result = await tauriApi.runAgent(pr.id, action);
      if (result.state === 'failed') {
        setError(result.message);
      } else {
        onLaunched(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  const actionLabel = ACTION_LABELS[action];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3"
      onClick={(e) => {
        e.stopPropagation();
        if (!running) onClose();
      }}
    >
      <div
        className="w-full max-w-[360px] rounded-xl border border-slate-700 bg-slate-900 p-3.5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
            <Terminal className="h-3.5 w-3.5 text-sky-400" />
            <span>
              {actionLabel} · #{pr.number}
            </span>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="mt-1 text-[11px] text-slate-400 truncate">{pr.repoFullName}</p>

        <div className="mt-3 space-y-2 text-[11px]">
          {loading ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-800/50 px-2.5 py-2 text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
              Checking repository and merge status...
            </div>
          ) : preflight ? (
            <>
              <div className="rounded-lg border border-slate-700/70 bg-slate-800/60 px-2.5 py-2 text-slate-200 leading-relaxed">
                {preflight.summary}
              </div>

              {preflight.blockingReason && (
                <div className="flex items-start gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-2 text-rose-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-400" />
                  <span>{preflight.blockingReason}</span>
                </div>
              )}

              {preflight.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-amber-200"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}

              {preflight.canProceed && !preflight.blockingReason && (
                <div className="flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Preflight checks passed.</span>
                </div>
              )}
            </>
          ) : null}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-2 text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="mt-3.5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || running || !preflight?.canProceed}
            onClick={() => void handleContinue()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-1.5 text-[11px] font-semibold text-slate-950 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {running && <Loader2 className="h-3 w-3 animate-spin" />}
            {running ? 'Syncing & launching...' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
