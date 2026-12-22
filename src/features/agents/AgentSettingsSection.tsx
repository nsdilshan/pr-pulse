import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  KeyRound,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { tauriApi } from '@/services/tauriApi';
import type {
  AgentCliCheckResult,
  AgentInstructionFile,
  AgentProviderKind,
  AgentRepoMapping,
  AgentSettings,
} from '@/types/pr';

interface AgentSettingsSectionProps {
  agent: AgentSettings;
  onChange: (next: AgentSettings) => void;
}

const PROVIDERS: { id: AgentProviderKind; label: string; defaultCmd: string }[] = [
  { id: 'cursor', label: 'Cursor', defaultCmd: 'agent' },
  { id: 'claude_code', label: 'Claude Code', defaultCmd: 'claude' },
  { id: 'codex', label: 'Codex', defaultCmd: 'codex' },
  { id: 'custom', label: 'Custom CLI', defaultCmd: '' },
];

const INSTRUCTION_TABS: { id: AgentInstructionFile; label: string }[] = [
  { id: 'common', label: 'common.md' },
  { id: 'fix_ci', label: 'fix-ci.md' },
  { id: 'address_comments', label: 'address-comments.md' },
];

export function AgentSettingsSection({ agent, onChange }: AgentSettingsSectionProps) {
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<AgentCliCheckResult | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);

  const [newRepo, setNewRepo] = useState('');
  const [newLocalPath, setNewLocalPath] = useState('');
  const [newExtraPath, setNewExtraPath] = useState('');

  const [activeInstruction, setActiveInstruction] = useState<AgentInstructionFile>('common');
  const [instructionText, setInstructionText] = useState('');
  const [instructionStatus, setInstructionStatus] = useState<string | null>(null);

  useEffect(() => {
    void tauriApi.hasAgentApiKey(agent.provider).then(setHasApiKey);
  }, [agent.provider]);

  useEffect(() => {
    setInstructionStatus(null);
    void tauriApi.getAgentInstructions(activeInstruction).then(setInstructionText);
  }, [activeInstruction]);

  async function handleCheckCli() {
    setChecking(true);
    try {
      const res = await tauriApi.checkAgentCli(agent);
      setCheckResult(res);
    } finally {
      setChecking(false);
    }
  }

  async function handleSaveApiKey() {
    setSavingKey(true);
    try {
      const saved = await tauriApi.saveAgentApiKey(agent.provider, apiKeyInput);
      setHasApiKey(saved);
      setApiKeyInput('');
    } finally {
      setSavingKey(false);
    }
  }

  async function handlePickRepoDir() {
    const dir = await tauriApi.pickDirectory('Select Local Repository Folder');
    if (dir) setNewLocalPath(dir);
  }

  async function handlePickExtraFile() {
    const file = await tauriApi.pickFile('Select Optional Rules/Skills File');
    if (file) setNewExtraPath(file);
  }

  function handleAddMapping() {
    const repo = newRepo.trim();
    const localPath = newLocalPath.trim();
    if (!repo || !localPath) return;
    const next: AgentRepoMapping = {
      repoFullName: repo,
      localPath,
      extraInstructionsPath: newExtraPath.trim() || null,
    };
    const filtered = agent.repoMappings.filter(
      (m) => m.repoFullName.toLowerCase() !== repo.toLowerCase(),
    );
    onChange({ ...agent, repoMappings: [...filtered, next] });
    setNewRepo('');
    setNewLocalPath('');
    setNewExtraPath('');
  }

  function handleRemoveMapping(repoFullName: string) {
    onChange({
      ...agent,
      repoMappings: agent.repoMappings.filter((m) => m.repoFullName !== repoFullName),
    });
  }

  async function handleSaveInstruction() {
    await tauriApi.saveAgentInstructions(activeInstruction, instructionText);
    setInstructionStatus('Saved');
  }

  async function handleResetInstruction() {
    const defaults = await tauriApi.resetAgentInstructions(activeInstruction);
    setInstructionText(defaults);
    setInstructionStatus('Reset to default');
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Terminal className="h-3.5 w-3.5 text-sky-400" />
          <h3 className="text-xs font-semibold text-slate-100">AI Agent Actions</h3>
        </div>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={agent.enabled}
            onChange={(e) => onChange({ ...agent, enabled: e.target.checked })}
            className="accent-sky-500"
          />
          Enabled
        </label>
      </div>

      <p className="text-[11px] text-slate-400">
        Launch a local coding agent in a separate git worktree for your own PRs. Opens in a
        terminal so you can review and approve changes.
      </p>

      {/* Provider & executable */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] font-medium uppercase text-slate-400 mb-1">
            Provider
          </label>
          <select
            value={agent.provider}
            onChange={(e) =>
              onChange({ ...agent, provider: e.target.value as AgentProviderKind })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100"
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-medium uppercase text-slate-400 mb-1">
            Executable override
          </label>
          <input
            type="text"
            value={agent.executablePath ?? ''}
            onChange={(e) =>
              onChange({ ...agent, executablePath: e.target.value.trim() || null })
            }
            placeholder={
              PROVIDERS.find((p) => p.id === agent.provider)?.defaultCmd || 'e.g. my-agent'
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>
      </div>

      {agent.provider === 'custom' && (
        <div>
          <label className="block text-[10px] font-medium uppercase text-slate-400 mb-1">
            Custom arguments (one per line, supports {'{{prompt_file}}'} / {'{{prompt}}'})
          </label>
          <textarea
            rows={2}
            value={agent.customArgs.join('\n')}
            onChange={(e) =>
              onChange({
                ...agent,
                customArgs: e.target.value
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean),
              })
            }
            placeholder="--prompt-file&#10;{{prompt_file}}"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-mono text-slate-100"
          />
        </div>
      )}

      {/* CLI check */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void handleCheckCli()}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 cursor-pointer"
        >
          {checking && <Loader2 className="h-3 w-3 animate-spin" />}
          Check CLI, git &amp; gh
        </button>

        {checkResult && (
          <div className="flex items-center gap-2 text-[10px]">
            <span className={checkResult.ok ? 'text-emerald-400' : 'text-rose-400'}>
              {checkResult.ok ? (
                <CheckCircle2 className="inline h-3 w-3 mr-0.5" />
              ) : (
                <XCircle className="inline h-3 w-3 mr-0.5" />
              )}
              CLI
            </span>
            <span className={checkResult.gitOk ? 'text-emerald-400' : 'text-rose-400'}>git</span>
            <span className={checkResult.ghOk ? 'text-emerald-400' : 'text-amber-400'}>gh</span>
          </div>
        )}
      </div>
      {checkResult?.error && (
        <p className="text-[10px] text-rose-300">{checkResult.error}</p>
      )}

      {/* Optional API Key */}
      {agent.provider !== 'custom' && (
        <div className="space-y-1">
          <label className="flex items-center justify-between text-[10px] font-medium uppercase text-slate-400">
            <span className="inline-flex items-center gap-1">
              <KeyRound className="h-3 w-3" />
              Optional API Key (uses CLI login by default)
            </span>
            {hasApiKey && <span className="text-emerald-400 normal-case">Saved in keychain</span>}
          </label>
          <div className="flex gap-1.5">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={hasApiKey ? 'Enter new key or leave blank to clear' : 'Optional API key'}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="button"
              disabled={savingKey}
              onClick={() => void handleSaveApiKey()}
              className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 cursor-pointer"
            >
              {apiKeyInput.trim() ? 'Save' : hasApiKey ? 'Clear' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Repo mappings */}
      <div className="space-y-1.5 pt-1 border-t border-slate-700/60">
        <span className="block text-[10px] font-semibold uppercase text-slate-400">
          Repository Mappings
        </span>
        {agent.repoMappings.map((m) => (
          <div
            key={m.repoFullName}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-slate-900/60 px-2 py-1.5 text-[11px]"
          >
            <div className="min-w-0">
              <p className="font-medium text-slate-200 truncate">{m.repoFullName}</p>
              <p className="text-[10px] text-slate-400 truncate">{m.localPath}</p>
              {m.extraInstructionsPath && (
                <p className="text-[10px] text-sky-400/90 truncate">
                  Rules: {m.extraInstructionsPath}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleRemoveMapping(m.repoFullName)}
              className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
              title="Remove mapping"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        <div className="space-y-1.5 rounded-lg border border-slate-700/50 bg-slate-900/40 p-2">
          <input
            type="text"
            value={newRepo}
            onChange={(e) => setNewRepo(e.target.value)}
            placeholder="owner/repo"
            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500"
          />
          <div className="flex gap-1">
            <input
              type="text"
              value={newLocalPath}
              onChange={(e) => setNewLocalPath(e.target.value)}
              placeholder="Local repository folder"
              className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="button"
              onClick={() => void handlePickRepoDir()}
              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-300 hover:text-white cursor-pointer"
              title="Browse folder"
            >
              <FolderOpen className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-1">
            <input
              type="text"
              value={newExtraPath}
              onChange={(e) => setNewExtraPath(e.target.value)}
              placeholder="Optional extra rules/skills file"
              className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="button"
              onClick={() => void handlePickExtraFile()}
              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-300 hover:text-white cursor-pointer"
              title="Browse file"
            >
              <FolderOpen className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleAddMapping}
            disabled={!newRepo.trim() || !newLocalPath.trim()}
            className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 px-2.5 py-1 text-[11px] font-medium text-sky-200 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Add Mapping
          </button>
        </div>
      </div>

      {/* Editable instructions */}
      <div className="space-y-1.5 pt-1 border-t border-slate-700/60">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase text-slate-400">
            Editable Instructions
          </span>
          {instructionStatus && (
            <span className="text-[10px] text-emerald-400">{instructionStatus}</span>
          )}
        </div>
        <div className="flex gap-1">
          {INSTRUCTION_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveInstruction(t.id)}
              className={`rounded-md px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                activeInstruction === t.id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-700/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <textarea
          rows={5}
          value={instructionText}
          onChange={(e) => setInstructionText(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-[11px] font-mono text-slate-200"
        />
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => void handleResetInstruction()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[10px] text-slate-300 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset to default
          </button>
          <button
            type="button"
            onClick={() => void handleSaveInstruction()}
            className="inline-flex items-center gap-1 rounded-md bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-[10px] font-semibold text-slate-950 cursor-pointer"
          >
            <Save className="h-3 w-3" />
            Save instructions
          </button>
        </div>
      </div>
    </div>
  );
}
