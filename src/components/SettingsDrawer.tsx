import { useEffect, useMemo, useRef, useState } from 'react';
import type { ApiProtocol, LetheSettings, PaperTheme } from '../types/note';
import { PROVIDER_PRESETS } from '../lib/settings';
import { PAPER_THEMES } from '../lib/theme';
import {
  fetchAvailableModels,
  isLlmConfigured,
  normalizeBaseUrlInput,
  testLlmConnection,
  validateBaseUrl,
  type ConnectionTestResult,
  type FetchModelsResult,
} from '../lib/llm';
import { useDialogFocus } from '../lib/useDialogFocus';

interface SettingsDrawerProps {
  open: boolean;
  settings: LetheSettings;
  effectiveTheme: PaperTheme;
  onThemeChange: (theme: PaperTheme) => void;
  onAutoNightModeChange: (enabled: boolean) => void;
  onSave: (next: LetheSettings) => void;
  onClose: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  effectiveTheme,
  onThemeChange,
  onAutoNightModeChange,
  onSave,
  onClose,
}: SettingsDrawerProps) {
  const [draft, setDraft] = useState<LetheSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [modelsFeedback, setModelsFeedback] = useState<Pick<FetchModelsResult, 'ok' | 'message'> | null>(null);
  const [activeHint, setActiveHint] = useState<string>('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(panelRef, open);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
      setAvailableModels([]);
      setModelsFeedback(null);
      setActiveHint('');
      setUrlError(null);
      setConfirmDiscard(false);
    }
    // Reset model draft only when drawer opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep draft.theme synced when instant paper swatch is toggled
  useEffect(() => {
    setDraft((prev) => (prev.theme === settings.theme ? prev : { ...prev, theme: settings.theme }));
  }, [settings.theme]);

  const isDirty = useMemo(() => {
    return (
      draft.apiProtocol !== settings.apiProtocol ||
      draft.apiBaseUrl.trim() !== settings.apiBaseUrl.trim() ||
      draft.apiKey.trim() !== settings.apiKey.trim() ||
      draft.model.trim() !== settings.model.trim()
    );
  }, [draft, settings]);

  const activePresetId = useMemo(() => {
    const normalized = normalizeBaseUrlInput(draft.apiBaseUrl).replace(/\/+$/, '');
    const match = PROVIDER_PRESETS.find(
      (p) => p.apiBaseUrl === normalized && p.apiProtocol === draft.apiProtocol,
    );
    return match?.id ?? null;
  }, [draft.apiBaseUrl, draft.apiProtocol]);

  function requestClose() {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isDirty && !confirmDiscard) {
          setConfirmDiscard(true);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isDirty, confirmDiscard, onClose]);

  if (!open) {
    return null;
  }

  function applyPreset(presetId: string) {
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      return;
    }
    setDraft((prev) => ({
      ...prev,
      apiProtocol: preset.apiProtocol,
      apiBaseUrl: preset.apiBaseUrl,
      model: preset.model,
      apiKey: preset.requiresKey ? prev.apiKey : '',
    }));
    setActiveHint(preset.hint);
    setUrlError(null);
    setTestResult(null);
    setAvailableModels([]);
    setModelsFeedback(null);
    setConfirmDiscard(false);
  }

  function handleProtocolChange(protocol: ApiProtocol) {
    setDraft((prev) => ({
      ...prev,
      apiProtocol: protocol,
    }));
    setTestResult(null);
    setAvailableModels([]);
    setModelsFeedback(null);
    setConfirmDiscard(false);
  }

  function clearProviderConfig() {
    setDraft((prev) => ({
      ...prev,
      apiProtocol: 'openai',
      apiBaseUrl: '',
      apiKey: '',
      model: '',
    }));
    setActiveHint('已切回本地诗意消融算法，无需外部模型亦可正常风化。');
    setUrlError(null);
    setTestResult(null);
    setAvailableModels([]);
    setModelsFeedback(null);
    setConfirmDiscard(false);
  }

  async function handleLoadModels() {
    const err = validateBaseUrl(draft.apiBaseUrl);
    if (err) {
      setUrlError(err);
      return;
    }
    setUrlError(null);
    setLoadingModels(true);
    setModelsFeedback(null);
    try {
      const result = await fetchAvailableModels({
        apiProtocol: draft.apiProtocol,
        apiBaseUrl: normalizeBaseUrlInput(draft.apiBaseUrl),
        apiKey: draft.apiKey.trim(),
      });
      setAvailableModels(result.models);
      setModelsFeedback({ ok: result.ok, message: result.message });
      if (result.ok && result.models.length > 0 && !draft.model.trim()) {
        setDraft((prev) => ({ ...prev, model: result.models[0] ?? prev.model }));
      }
    } finally {
      setLoadingModels(false);
    }
  }

  async function handleTest() {
    const err = validateBaseUrl(draft.apiBaseUrl);
    if (err) {
      setUrlError(err);
      return;
    }
    setUrlError(null);
    setTesting(true);
    setTestResult(null);
    try {
      const normalizedDraft = {
        ...draft,
        apiBaseUrl: normalizeBaseUrlInput(draft.apiBaseUrl),
      };
      const result = await testLlmConnection(normalizedDraft);
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  }

  function commitSave(): boolean {
    const err = validateBaseUrl(draft.apiBaseUrl);
    if (err) {
      setUrlError(err);
      return false;
    }

    onSave({
      ...draft,
      theme: settings.theme,
      autoNightMode: settings.autoNightMode,
      apiBaseUrl: normalizeBaseUrlInput(draft.apiBaseUrl),
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim(),
      debugMode: false,
      debugTimeOffsetMs: 0,
      debugStartedAt: null,
    });
    onClose();
    return true;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    commitSave();
  }

  const configured = isLlmConfigured(draft);
  const hasAnyProviderInput = Boolean(
    draft.apiBaseUrl.trim() || draft.apiKey.trim() || draft.model.trim(),
  );
  const isAnthropic = draft.apiProtocol === 'anthropic';
  const selectedModelInList = availableModels.includes(draft.model.trim()) ? draft.model.trim() : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="砚台与模型设置"
      className="fixed inset-0 z-30 flex justify-end bg-[var(--backdrop-drawer)]"
      onClick={requestClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[var(--paper-edge)] bg-[var(--paper-surface)] px-7 py-8 outline-none sm:px-9 sm:py-10"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-8">
          <div className="flex items-center justify-between border-b border-[var(--paper-edge)] pb-3">
            <h2 className="text-base font-normal tracking-[0.26em] text-[var(--ink)]">设 置</h2>
            <button
              type="button"
              onClick={requestClose}
              className="-mr-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center px-2 text-xs tracking-[0.2em] text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink)]"
            >
              关闭
            </button>
          </div>

          {confirmDiscard && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 border border-[var(--status-err-border)] bg-[var(--status-err-bg)] px-3.5 py-3 text-xs text-[var(--ink)]"
            >
              <span>尚有未落定的改动，是否保存？</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    commitSave();
                  }}
                  className="cursor-pointer border border-[var(--seal)] bg-[var(--seal)] px-2.5 py-1 text-xs tracking-[0.12em] text-[var(--seal-on)]"
                >
                  保存离开
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer px-1.5 py-1 text-xs text-[var(--ink-secondary)] underline underline-offset-4 hover:text-[var(--ink)]"
                >
                  放弃改动
                </button>
              </div>
            </div>
          )}

          {/* Paper Theme Selector (纸境) — instant live switching */}
          <section className="space-y-3 border-b border-[var(--paper-edge)] pb-7">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-normal tracking-[0.18em] text-[var(--ink)]">纸 境</h3>
              <span className="text-xs text-[var(--ink-muted)]">点击即时生效</span>
            </div>

            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="选择纸境皮肤">
              {PAPER_THEMES.map((item) => {
                const selected = effectiveTheme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onThemeChange(item.id)}
                    className={[
                      'flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1.5 border px-2 py-2.5 transition-colors',
                      selected
                        ? 'border-[var(--seal)] bg-[var(--paper-tint)]'
                        : 'border-[var(--paper-edge)] bg-[var(--paper)] hover:border-[var(--paper-edge-strong)]',
                    ].join(' ')}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 items-center justify-center rounded-xs border text-[10px]"
                      style={{
                        backgroundColor: item.paperColor,
                        borderColor: item.sealColor,
                        color: item.sealColor,
                      }}
                    >
                      忘
                    </span>
                    <span className="text-xs tracking-[0.14em] text-[var(--ink)]">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <div className="space-y-0.5">
                <p id="auto-night-label" className="text-xs tracking-[0.14em] text-[var(--ink)]">
                  跟随系统自动入夜
                </p>
                <p id="auto-night-desc" className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
                  系统开启深色模式时自动切为夜宣，日间回归所选纸境
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoNightMode}
                aria-labelledby="auto-night-label"
                aria-describedby="auto-night-desc"
                onClick={() => onAutoNightModeChange(!settings.autoNightMode)}
                className="relative inline-flex h-11 w-12 shrink-0 cursor-pointer items-center justify-end"
              >
                <span
                  className={[
                    'inline-flex h-6 w-11 items-center border p-0.5 transition-colors duration-200',
                    settings.autoNightMode
                      ? 'border-[var(--seal)] bg-[var(--paper-tint)]'
                      : 'border-[var(--paper-edge-strong)] bg-[var(--paper)]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'h-4 w-4 transition-transform duration-200',
                      settings.autoNightMode
                        ? 'translate-x-5 bg-[var(--seal)]'
                        : 'translate-x-0 bg-[var(--ink-muted)]',
                    ].join(' ')}
                  />
                </span>
              </button>
            </div>
          </section>

          {/* BYOK Section */}
          <section className="space-y-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-normal tracking-[0.18em] text-[var(--ink)]">风化模型</h3>
              {hasAnyProviderInput && (
                <button
                  type="button"
                  onClick={clearProviderConfig}
                  className="cursor-pointer text-xs tracking-[0.08em] text-[var(--ink-muted)] underline decoration-[var(--paper-edge-strong)] underline-offset-4 transition-colors hover:text-[var(--ink)]"
                >
                  恢复本地风化
                </button>
              )}
            </div>

            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
              支持 OpenAI 兼容协议与 Claude (Anthropic) 协议；留空时自动以内置 96 句庄子山水残言代墨。
            </p>

            {/* Provider presets grouped cleanly into Local/Global & China providers */}
            <div className="space-y-3" role="group" aria-label="常用模型预设">
              <div className="space-y-1.5">
                <span className="block text-[11px] tracking-[0.14em] text-[var(--ink-muted)]">
                  本地与国际
                </span>
                <div className="flex flex-wrap gap-2">
                  {PROVIDER_PRESETS.filter((p) => p.group === 'global').map((preset) => {
                    const selected = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => applyPreset(preset.id)}
                        className={[
                          'min-h-9 cursor-pointer border px-3 py-1 text-xs tracking-[0.08em] transition-colors',
                          selected
                            ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper-surface)]'
                            : 'border-[var(--paper-edge)] bg-[var(--paper)] text-[var(--ink-secondary)] hover:border-[var(--paper-edge-strong)] hover:text-[var(--ink)]',
                        ].join(' ')}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] tracking-[0.14em] text-[var(--ink-muted)]">
                  国内常见厂商
                </span>
                <div className="flex flex-wrap gap-2">
                  {PROVIDER_PRESETS.filter((p) => p.group === 'cn').map((preset) => {
                    const selected = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => applyPreset(preset.id)}
                        className={[
                          'min-h-9 cursor-pointer border px-3 py-1 text-xs tracking-[0.08em] transition-colors',
                          selected
                            ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper-surface)]'
                            : 'border-[var(--paper-edge)] bg-[var(--paper)] text-[var(--ink-secondary)] hover:border-[var(--paper-edge-strong)] hover:text-[var(--ink)]',
                        ].join(' ')}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {activeHint && (
              <p className="bg-[var(--paper-tint)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {activeHint}
              </p>
            )}

            {/* Protocol selector */}
            <div>
              <span className="flex items-baseline justify-between text-xs text-[var(--ink)]">
                <span className="tracking-[0.12em]">接口协议</span>
                <span className="font-mono-meta text-[11px] text-[var(--ink-muted)]">Protocol</span>
              </span>
              <div
                className="mt-1.5 grid grid-cols-2 border border-[var(--paper-edge-strong)] bg-[var(--paper)]"
                role="group"
                aria-label="接口协议"
              >
                <button
                  type="button"
                  aria-pressed={draft.apiProtocol === 'openai'}
                  onClick={() => handleProtocolChange('openai')}
                  className={[
                    'min-h-9 cursor-pointer px-3 py-1.5 text-xs tracking-[0.08em] transition-colors',
                    draft.apiProtocol === 'openai'
                      ? 'bg-[var(--ink)] text-[var(--paper-surface)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]',
                  ].join(' ')}
                >
                  OpenAI 兼容
                </button>
                <button
                  type="button"
                  aria-pressed={draft.apiProtocol === 'anthropic'}
                  onClick={() => handleProtocolChange('anthropic')}
                  className={[
                    'min-h-9 cursor-pointer border-l border-[var(--paper-edge-strong)] px-3 py-1.5 text-xs tracking-[0.08em] transition-colors',
                    draft.apiProtocol === 'anthropic'
                      ? 'bg-[var(--ink)] text-[var(--paper-surface)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]',
                  ].join(' ')}
                >
                  Claude (Anthropic)
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="flex items-baseline justify-between text-xs text-[var(--ink)]">
                  <span className="tracking-[0.12em]">接口地址</span>
                  <span className="font-mono-meta text-[11px] text-[var(--ink-muted)]">Base URL</span>
                </span>
                <input
                  type="text"
                  inputMode="url"
                  value={draft.apiBaseUrl}
                  onChange={(e) => {
                    setDraft({ ...draft, apiBaseUrl: e.target.value });
                    setUrlError(null);
                    setAvailableModels([]);
                    setModelsFeedback(null);
                    setConfirmDiscard(false);
                  }}
                  placeholder={
                    isAnthropic ? 'https://api.anthropic.com/v1' : 'http://localhost:11434/v1'
                  }
                  className="font-mono-meta mt-1.5 w-full border border-[var(--paper-edge-strong)] bg-[var(--paper)] px-3 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink)]"
                />
                {urlError && (
                  <span role="alert" className="mt-1.5 block text-xs text-[var(--status-err-text)]">
                    {urlError}
                  </span>
                )}
              </label>

              <label className="block">
                <span className="flex items-baseline justify-between text-xs text-[var(--ink)]">
                  <span className="tracking-[0.12em]">访问密钥</span>
                  <span className="font-mono-meta text-[11px] text-[var(--ink-muted)]">
                    API Key · 本地可留空
                  </span>
                </span>
                <input
                  type="password"
                  value={draft.apiKey}
                  onChange={(e) => {
                    setDraft({ ...draft, apiKey: e.target.value });
                    setConfirmDiscard(false);
                  }}
                  placeholder={isAnthropic ? 'sk-ant-...' : 'sk-...'}
                  autoComplete="off"
                  className="font-mono-meta mt-1.5 w-full border border-[var(--paper-edge-strong)] bg-[var(--paper)] px-3 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink)]"
                />
              </label>

              {/* Model input + Load & Select Models */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs text-[var(--ink)]">
                  <label htmlFor="lethe-model-input" className="tracking-[0.12em]">
                    模型名称
                  </label>
                  <span className="font-mono-meta text-[11px] text-[var(--ink-muted)]">Model</span>
                </div>

                <div className="flex items-stretch gap-2">
                  <input
                    id="lethe-model-input"
                    type="text"
                    value={draft.model}
                    onChange={(e) => {
                      setDraft({ ...draft, model: e.target.value });
                      setConfirmDiscard(false);
                    }}
                    placeholder={isAnthropic ? 'claude-haiku-4-5' : 'qwen2.5:7b 或 gpt-4o-mini'}
                    className="font-mono-meta min-w-0 flex-1 border border-[var(--paper-edge-strong)] bg-[var(--paper)] px-3 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLoadModels()}
                    disabled={loadingModels}
                    className="min-h-10 shrink-0 cursor-pointer border border-[var(--paper-edge-strong)] bg-[var(--paper)] px-3 py-2 text-xs tracking-[0.1em] text-[var(--ink)] transition-colors hover:bg-[var(--paper-tint)] disabled:opacity-45"
                  >
                    {loadingModels ? '加载中…' : '加载模型'}
                  </button>
                </div>

                {availableModels.length > 0 && (
                  <label className="block pt-0.5">
                    <span className="sr-only">选择已加载的模型</span>
                    <select
                      aria-label="选择已加载的模型"
                      value={selectedModelInList}
                      onChange={(e) => {
                        if (e.target.value) {
                          setDraft((prev) => ({ ...prev, model: e.target.value }));
                          setConfirmDiscard(false);
                        }
                      }}
                      className="font-mono-meta w-full cursor-pointer border border-[var(--paper-edge-strong)] bg-[var(--paper)] px-3 py-2.5 text-xs text-[var(--ink)] focus:border-[var(--ink)]"
                    >
                      {!selectedModelInList && (
                        <option value="">— 从已加载的 {availableModels.length} 个模型中选择 —</option>
                      )}
                      {availableModels.map((modelId) => (
                        <option key={modelId} value={modelId}>
                          {modelId}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {modelsFeedback && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={[
                      'text-xs leading-relaxed',
                      modelsFeedback.ok
                        ? 'text-[var(--status-ok-text)]'
                        : 'text-[var(--status-err-text)]',
                    ].join(' ')}
                  >
                    {modelsFeedback.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[var(--ink-muted)]">
                {configured
                  ? `状态：优先调用 ${isAnthropic ? 'Claude' : 'OpenAI 兼容'} 模型`
                  : '状态：本地诗意算法代墨'}
              </span>
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={testing}
                className="min-h-10 shrink-0 cursor-pointer border border-[var(--paper-edge-strong)] px-3.5 py-1.5 text-xs tracking-[0.16em] text-[var(--ink)] transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper-surface)] disabled:opacity-45"
              >
                {testing ? '试墨中…' : '试墨测通'}
              </button>
            </div>

            {testResult && (
              <div
                role="status"
                aria-live="polite"
                className={[
                  'border px-3.5 py-2.5 text-xs leading-relaxed',
                  testResult.ok
                    ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
                    : 'border-[var(--status-err-border)] bg-[var(--status-err-bg)] text-[var(--status-err-text)]',
                ].join(' ')}
              >
                <p>{testResult.message}</p>
                {testResult.ok && isDirty && (
                  <p className="mt-1 text-[var(--ink-secondary)]">
                    配置尚未落定，请点击下方「落定保存」生效。
                  </p>
                )}
              </div>
            )}
          </section>

          <div className="flex items-center justify-end gap-4 border-t border-[var(--paper-edge)] pt-5">
            {isDirty && (
              <span className="text-xs tracking-[0.1em] text-[var(--seal)]">有未保存改动</span>
            )}
            <button
              type="submit"
              className="min-h-10 cursor-pointer border border-[var(--seal)] bg-[var(--seal)] px-5 py-2 text-xs tracking-[0.24em] text-[var(--seal-on)] transition-colors hover:bg-[var(--seal-hover)] active:scale-[0.98]"
            >
              落定保存
            </button>
          </div>
        </form>

        <footer className="mt-10 border-t border-[var(--paper-edge)] pt-5 text-xs leading-relaxed text-[var(--ink-muted)]">
          所有文字与密钥仅存放于当前浏览器的本地存储中。不设云端服务器，不保留历史版本；换设备或清理浏览器缓存即不可逆消失。
        </footer>
      </div>
    </div>
  );
}
