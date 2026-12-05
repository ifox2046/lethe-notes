import { useEffect, useMemo, useRef, useState } from 'react';
import type { ApiProtocol, LetheSettings } from '../types/note';
import { PROVIDER_PRESETS } from '../lib/settings';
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
  onSave: (next: LetheSettings) => void;
  onClose: () => void;
}

export function SettingsDrawer({ open, settings, onSave, onClose }: SettingsDrawerProps) {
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
  }, [open, settings]);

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
      // Clear any previously entered cloud API key when switching to local Ollama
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
      className="fixed inset-0 z-30 flex justify-end bg-[#2b2926]/18"
      onClick={requestClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[#2b2926]/12 bg-[#faf7f0] px-7 py-8 outline-none sm:px-9 sm:py-10"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-8">
          <div className="flex items-center justify-between border-b border-[#2b2926]/10 pb-3">
            <h2 className="text-base font-normal tracking-[0.26em] text-[#2b2926]">设 置</h2>
            <button
              type="button"
              onClick={requestClose}
              className="-mr-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center px-2 text-xs tracking-[0.2em] text-[#575148] transition-colors hover:text-[#2b2926]"
            >
              关闭
            </button>
          </div>

          {confirmDiscard && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 border border-[#94342b]/30 bg-[#fdebeb]/75 px-3.5 py-3 text-xs text-[#2b2926]"
            >
              <span>尚有未落定的改动，是否保存？</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    commitSave();
                  }}
                  className="cursor-pointer border border-[#94342b] bg-[#94342b] px-2.5 py-1 text-xs tracking-[0.12em] text-[#faf7f0]"
                >
                  保存离开
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer px-1.5 py-1 text-xs text-[#575148] underline underline-offset-4 hover:text-[#2b2926]"
                >
                  放弃改动
                </button>
              </div>
            </div>
          )}

          {/* BYOK Section */}
          <section className="space-y-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-normal tracking-[0.18em] text-[#2b2926]">风化模型</h3>
              {hasAnyProviderInput && (
                <button
                  type="button"
                  onClick={clearProviderConfig}
                  className="cursor-pointer text-xs tracking-[0.08em] text-[#6b6459] underline decoration-[#6b6459]/40 underline-offset-4 transition-colors hover:text-[#2b2926]"
                >
                  恢复本地风化
                </button>
              )}
            </div>

            <p className="text-xs leading-relaxed text-[#6b6459]">
              支持 OpenAI 兼容协议与 Claude (Anthropic) 协议；留空时自动以内置诗意算法代墨。
            </p>

            {/* Provider presets grouped cleanly into Local/Global & China providers */}
            <div className="space-y-3" role="group" aria-label="常用模型预设">
              <div className="space-y-1.5">
                <span className="block text-[11px] tracking-[0.14em] text-[#6b6459]">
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
                            ? 'border-[#2b2926] bg-[#2b2926] text-[#faf7f0]'
                            : 'border-[#2b2926]/16 bg-[#f6f2e9] text-[#575148] hover:border-[#2b2926]/45 hover:text-[#2b2926]',
                        ].join(' ')}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] tracking-[0.14em] text-[#6b6459]">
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
                            ? 'border-[#2b2926] bg-[#2b2926] text-[#faf7f0]'
                            : 'border-[#2b2926]/16 bg-[#f6f2e9] text-[#575148] hover:border-[#2b2926]/45 hover:text-[#2b2926]',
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
              <p className="bg-[#eee8da]/75 px-3.5 py-2.5 text-xs leading-relaxed text-[#575148]">
                {activeHint}
              </p>
            )}

            {/* Protocol selector */}
            <div>
              <span className="flex items-baseline justify-between text-xs text-[#2b2926]">
                <span className="tracking-[0.12em]">接口协议</span>
                <span className="font-mono-meta text-[11px] text-[#6b6459]">Protocol</span>
              </span>
              <div
                className="mt-1.5 grid grid-cols-2 border border-[#2b2926]/18 bg-[#f6f2e9]/80"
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
                      ? 'bg-[#2b2926] text-[#faf7f0]'
                      : 'text-[#575148] hover:text-[#2b2926]',
                  ].join(' ')}
                >
                  OpenAI 兼容
                </button>
                <button
                  type="button"
                  aria-pressed={draft.apiProtocol === 'anthropic'}
                  onClick={() => handleProtocolChange('anthropic')}
                  className={[
                    'min-h-9 cursor-pointer border-l border-[#2b2926]/18 px-3 py-1.5 text-xs tracking-[0.08em] transition-colors',
                    draft.apiProtocol === 'anthropic'
                      ? 'bg-[#2b2926] text-[#faf7f0]'
                      : 'text-[#575148] hover:text-[#2b2926]',
                  ].join(' ')}
                >
                  Claude (Anthropic)
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="flex items-baseline justify-between text-xs text-[#2b2926]">
                  <span className="tracking-[0.12em]">接口地址</span>
                  <span className="font-mono-meta text-[11px] text-[#6b6459]">Base URL</span>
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
                  className="font-mono-meta mt-1.5 w-full border border-[#2b2926]/18 bg-[#f6f2e9]/80 px-3 py-2.5 text-xs text-[#2b2926] placeholder:text-[#6b6459] focus:border-[#2b2926]/55"
                />
                {urlError && (
                  <span role="alert" className="mt-1.5 block text-xs text-[#94342b]">
                    {urlError}
                  </span>
                )}
              </label>

              <label className="block">
                <span className="flex items-baseline justify-between text-xs text-[#2b2926]">
                  <span className="tracking-[0.12em]">访问密钥</span>
                  <span className="font-mono-meta text-[11px] text-[#6b6459]">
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
                  className="font-mono-meta mt-1.5 w-full border border-[#2b2926]/18 bg-[#f6f2e9]/80 px-3 py-2.5 text-xs text-[#2b2926] placeholder:text-[#6b6459] focus:border-[#2b2926]/55"
                />
              </label>

              {/* Model input + Load & Select Models */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs text-[#2b2926]">
                  <label htmlFor="lethe-model-input" className="tracking-[0.12em]">
                    模型名称
                  </label>
                  <span className="font-mono-meta text-[11px] text-[#6b6459]">Model</span>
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
                    className="font-mono-meta min-w-0 flex-1 border border-[#2b2926]/18 bg-[#f6f2e9]/80 px-3 py-2.5 text-xs text-[#2b2926] placeholder:text-[#6b6459] focus:border-[#2b2926]/55"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLoadModels()}
                    disabled={loadingModels}
                    className="min-h-10 shrink-0 cursor-pointer border border-[#2b2926]/24 bg-[#f6f2e9] px-3 py-2 text-xs tracking-[0.1em] text-[#2b2926] transition-colors hover:border-[#2b2926]/55 hover:bg-[#eee8da] disabled:opacity-45"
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
                      className="font-mono-meta w-full cursor-pointer border border-[#2b2926]/22 bg-[#f6f2e9] px-3 py-2.5 text-xs text-[#2b2926] focus:border-[#2b2926]/55"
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
                      modelsFeedback.ok ? 'text-[#264d2a]' : 'text-[#94342b]',
                    ].join(' ')}
                  >
                    {modelsFeedback.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[#6b6459]">
                {configured
                  ? `状态：优先调用 ${isAnthropic ? 'Claude' : 'OpenAI 兼容'} 模型`
                  : '状态：本地诗意算法代墨'}
              </span>
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={testing}
                className="min-h-10 shrink-0 cursor-pointer border border-[#2b2926]/28 px-3.5 py-1.5 text-xs tracking-[0.16em] text-[#2b2926] transition-colors hover:bg-[#2b2926] hover:text-[#faf7f0] disabled:opacity-45"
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
                    ? 'border-[#2e5b32]/30 bg-[#edf3ec]/80 text-[#264d2a]'
                    : 'border-[#94342b]/30 bg-[#fdebeb]/80 text-[#94342b]',
                ].join(' ')}
              >
                <p>{testResult.message}</p>
                {testResult.ok && isDirty && (
                  <p className="mt-1 text-[#575148]">配置尚未落定，请点击下方「落定保存」生效。</p>
                )}
              </div>
            )}
          </section>

          <div className="flex items-center justify-end gap-4 border-t border-[#2b2926]/10 pt-5">
            {isDirty && (
              <span className="text-xs tracking-[0.1em] text-[#94342b]">有未保存改动</span>
            )}
            <button
              type="submit"
              className="min-h-10 cursor-pointer border border-[#94342b] bg-[#94342b] px-5 py-2 text-xs tracking-[0.24em] text-[#faf7f0] transition-colors hover:bg-[#7b2921] active:scale-[0.98]"
            >
              落定保存
            </button>
          </div>
        </form>

        <footer className="mt-10 border-t border-[#2b2926]/10 pt-5 text-xs leading-relaxed text-[#6b6459]">
          所有文字与密钥仅存放于当前浏览器的本地存储中。不设云端服务器，不保留历史版本；换设备或清理浏览器缓存即不可逆消失。
        </footer>
      </div>
    </div>
  );
}
