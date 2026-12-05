import type { ApiProtocol, LetheSettings } from '../types/note';

export const ANTHROPIC_VERSION = '2023-06-01';

export const STAGE_2_SYSTEM_PROMPT = `你是「忘川笔记」的风化引擎。你的职责是对人类写下的笔记执行「去功利化」风化改写。
请严格遵循以下要求：
1. 彻底抽离原文中所有具体时间、日期、人名、地点、KPI、数字、金额、待办事项、工作指标和功利性诉求。
2. 仅保留原文隐含的情绪底色、氛围与一丝未散的心境。
3. 用平淡、克制、疏离的中文散文短句重写，篇幅比原文更短（通常 1 至 3 句）。
4. 严禁输出任何解释、前言、引号、书名号、序号或元评论，直接输出改写后的文字。`;

export const STAGE_3_SYSTEM_PROMPT = `你是「忘川笔记」的终末风化引擎。你的职责是将一段文字执行「意象坍缩」。
请严格遵循以下要求：
1. 彻底抛弃原文的事实、信息、观点与任何实用价值。
2. 将其坍缩为一句毫无实用价值的残诗、抽象梦呓或古典自然意象。
3. 严格不超过 20 个字（含标点）。
4. 严禁输出任何解释、引号、书名号、前缀或多余换行，只输出这一句残言。`;

export type LlmConnectionConfig = Pick<LetheSettings, 'apiBaseUrl' | 'apiKey' | 'model'> & {
  apiProtocol?: ApiProtocol;
};

export function normalizeBaseUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(\/|$)/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

export function validateBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const candidate = normalizeBaseUrlInput(trimmed);
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '接口地址须以 http:// 或 https:// 开头';
    }
    if (!parsed.hostname) {
      return '请填写完整的接口域名或本地地址';
    }
    return null;
  } catch {
    return '接口地址格式有误，例如 https://api.openai.com/v1 或 https://api.anthropic.com/v1';
  }
}

export function normalizeChatEndpoint(baseUrl: string, protocol: ApiProtocol = 'openai'): string {
  const normalized = normalizeBaseUrlInput(baseUrl).replace(/\/+$/, '');
  if (!normalized) {
    return '';
  }

  if (protocol === 'anthropic') {
    if (/\/messages$/i.test(normalized)) {
      return normalized;
    }
    try {
      const parsed = new URL(normalized);
      if (parsed.pathname === '' || parsed.pathname === '/') {
        return `${normalized}/v1/messages`;
      }
    } catch {
      // Fall through to suffixing /messages
    }
    return `${normalized}/messages`;
  }

  if (/\/chat\/completions$/i.test(normalized)) {
    return normalized;
  }
  return `${normalized}/chat/completions`;
}

export function normalizeModelsEndpoint(baseUrl: string, protocol: ApiProtocol = 'openai'): string {
  const normalized = normalizeBaseUrlInput(baseUrl).replace(/\/+$/, '');
  if (!normalized) {
    return '';
  }

  const stripped = normalized
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/messages$/i, '')
    .replace(/\/models$/i, '');

  if (protocol === 'anthropic') {
    try {
      const parsed = new URL(stripped);
      if (parsed.pathname === '' || parsed.pathname === '/') {
        return `${stripped}/v1/models`;
      }
    } catch {
      // Fall through to suffixing /models
    }
  }

  return `${stripped}/models`;
}

export function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const parsed = new URL(normalizeBaseUrlInput(baseUrl));
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

export function isLlmConfigured(settings: LlmConnectionConfig): boolean {
  const base = settings.apiBaseUrl.trim();
  const model = settings.model.trim();
  if (!base || !model || validateBaseUrl(base) !== null) {
    return false;
  }
  if (isLocalEndpoint(base)) {
    return true;
  }
  return settings.apiKey.trim().length > 0;
}

export function sanitizeStageOutput(raw: string, targetStage: 2 | 3): string {
  let cleaned = raw
    .trim()
    .replace(/^["'“”「」『』《》]+|["'“”「」『』《》]+$/g, '')
    .replace(/^(改写后|结果|输出|残句|诗句)[:：]\s*/i, '')
    .trim();

  if (targetStage === 3) {
    const firstLine = cleaned.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
    cleaned = firstLine.trim();
    const chars = Array.from(cleaned);
    if (chars.length > 20) {
      cleaned = chars.slice(0, 20).join('').replace(/[，、；：]$/, '');
    }
  }

  return cleaned;
}

function extractTextFromResponse(data: unknown, protocol: ApiProtocol): string | undefined {
  if (!data || typeof data !== 'object') {
    return undefined;
  }

  if (protocol === 'anthropic') {
    const blocks = (data as { content?: Array<{ type?: string; text?: string }> }).content;
    if (!Array.isArray(blocks)) {
      return undefined;
    }
    return blocks
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text ?? '')
      .join('\n');
  }

  const choices = (data as { choices?: Array<{ message?: { content?: string } }> }).choices;
  return choices?.[0]?.message?.content;
}

export async function rewriteWithLlm(
  content: string,
  targetStage: 2 | 3,
  settings: LlmConnectionConfig,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 25_000,
): Promise<string> {
  if (!isLlmConfigured(settings)) {
    throw new Error('尚未配置完整的模型接口信息');
  }

  const protocol: ApiProtocol = settings.apiProtocol === 'anthropic' ? 'anthropic' : 'openai';
  const endpoint = normalizeChatEndpoint(settings.apiBaseUrl, protocol);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const trimmedKey = settings.apiKey.trim();
  const isLocal = isLocalEndpoint(settings.apiBaseUrl);

  if (protocol === 'anthropic') {
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (trimmedKey && !isLocal) {
      headers['x-api-key'] = trimmedKey;
    }
  } else if (trimmedKey && !isLocal) {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }

  const systemPrompt = targetStage === 2 ? STAGE_2_SYSTEM_PROMPT : STAGE_3_SYSTEM_PROMPT;

  const payload =
    protocol === 'anthropic'
      ? {
          model: settings.model.trim(),
          max_tokens: targetStage === 2 ? 180 : 60,
          temperature: targetStage === 2 ? 0.7 : 0.95,
          system: systemPrompt,
          messages: [{ role: 'user', content }],
        }
      : {
          model: settings.model.trim(),
          temperature: targetStage === 2 ? 0.7 : 0.95,
          max_tokens: targetStage === 2 ? 180 : 60,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content },
          ],
        };

  try {
    const serializedBody = JSON.stringify(payload);
    let ok = false;
    let status = 0;
    let responseText = '';

    // When running inside the Electron Desktop App with default fetch, route through
    // the main-process bridge so local Ollama and cloud APIs work with zero CORS issues.
    if (
      fetchImpl === fetch &&
      typeof window !== 'undefined' &&
      window.letheDesktop?.request
    ) {
      const desktopRes = await window.letheDesktop.request({
        url: endpoint,
        method: 'POST',
        headers,
        body: serializedBody,
        timeoutMs,
      });
      ok = desktopRes.ok;
      status = desktopRes.status;
      responseText = desktopRes.text;
    } else {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: serializedBody,
      });
      ok = response.ok;
      status = response.status;
      responseText = await response.text();
    }

    if (!ok) {
      throw new Error(`HTTP_${status}`);
    }

    const data: unknown = JSON.parse(responseText);
    const rawText = extractTextFromResponse(data, protocol);
    if (typeof rawText !== 'string' || !rawText.trim()) {
      throw new Error('EMPTY_RESPONSE');
    }

    const sanitized = sanitizeStageOutput(rawText, targetStage);
    if (!sanitized) {
      throw new Error('EMPTY_RESPONSE');
    }

    return sanitized;
  } finally {
    clearTimeout(timer);
  }
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
}

export async function testLlmConnection(
  settings: LlmConnectionConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<ConnectionTestResult> {
  const urlError = validateBaseUrl(settings.apiBaseUrl);
  if (urlError) {
    return { ok: false, message: urlError };
  }
  if (!settings.apiBaseUrl.trim() || !settings.model.trim()) {
    return {
      ok: false,
      message: '请先填写接口地址与模型名称',
    };
  }
  if (!isLocalEndpoint(settings.apiBaseUrl) && !settings.apiKey.trim()) {
    return {
      ok: false,
      message: '远程接口需要填写密钥（本地 Ollama 可留空）',
    };
  }

  try {
    const sample = await rewriteWithLlm(
      '明天下午三点要提交季度总结，心里有些疲惫。',
      3,
      settings,
      fetchImpl,
      15_000,
    );
    return {
      ok: true,
      message: `连接畅通，试墨一句：「${sample}」`,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (rawMsg === 'HTTP_401' || rawMsg === 'HTTP_403') {
      return {
        ok: false,
        message: '密钥鉴权未通过，请核对 API Key、所选协议或该账号的模型权限。',
      };
    }
    if (rawMsg === 'HTTP_404') {
      return {
        ok: false,
        message: '接口路径或模型名不存在，请检查协议类型、Base URL（通常以 /v1 结尾）与模型名拼写。',
      };
    }
    if (rawMsg === 'HTTP_429') {
      return {
        ok: false,
        message: '接口触发了速率或额度限制，请稍后再试或检查账户余额。',
      };
    }
    if (rawMsg.startsWith('HTTP_')) {
      return {
        ok: false,
        message: `模型服务暂时返回异常（${rawMsg.replace('HTTP_', '状态码 ')}），请稍后重试。`,
      };
    }
    if (rawMsg.includes('AbortError') || rawMsg.toLowerCase().includes('abort')) {
      return {
        ok: false,
        message: '请求超时，请确认接口地址可达或本地模型已完成加载。',
      };
    }
    if (isLocalEndpoint(settings.apiBaseUrl)) {
      return {
        ok: false,
        message: '无法连接本地接口。若使用 Ollama，请确认服务已启动并配置 OLLAMA_ORIGINS=*',
      };
    }
    return {
      ok: false,
      message: '无法连通该远程接口，请检查网络连通性、协议选择或目标服务的浏览器跨域 (CORS) 策略。',
    };
  }
}

export interface FetchModelsResult {
  ok: boolean;
  models: string[];
  message: string;
}

function extractModelIds(data: unknown): string[] {
  if (!data || typeof data !== 'object') {
    return [];
  }

  const rawList = Array.isArray((data as { data?: unknown }).data)
    ? ((data as { data: unknown[] }).data)
    : Array.isArray((data as { models?: unknown }).models)
      ? ((data as { models: unknown[] }).models)
      : [];

  const ids = new Set<string>();
  for (const item of rawList) {
    if (typeof item === 'string' && item.trim()) {
      ids.add(item.trim());
    } else if (item && typeof item === 'object') {
      const candidate =
        (item as { id?: unknown }).id ?? (item as { name?: unknown }).name;
      if (typeof candidate === 'string' && candidate.trim()) {
        ids.add(candidate.trim());
      }
    }
  }

  return Array.from(ids).sort((a, b) => a.localeCompare(b));
}

export async function fetchAvailableModels(
  settings: Pick<LlmConnectionConfig, 'apiProtocol' | 'apiBaseUrl' | 'apiKey'>,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 15_000,
): Promise<FetchModelsResult> {
  const urlError = validateBaseUrl(settings.apiBaseUrl);
  if (urlError) {
    return { ok: false, models: [], message: urlError };
  }
  if (!settings.apiBaseUrl.trim()) {
    return { ok: false, models: [], message: '请先选择预设或填写接口地址' };
  }

  const isLocal = isLocalEndpoint(settings.apiBaseUrl);
  if (!isLocal && !settings.apiKey.trim()) {
    return { ok: false, models: [], message: '远程接口拉取模型列表需先填写密钥' };
  }

  const protocol: ApiProtocol = settings.apiProtocol === 'anthropic' ? 'anthropic' : 'openai';
  const endpoint = normalizeModelsEndpoint(settings.apiBaseUrl, protocol);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {};
  const trimmedKey = settings.apiKey.trim();

  if (protocol === 'anthropic') {
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (trimmedKey && !isLocal) {
      headers['x-api-key'] = trimmedKey;
    }
  } else if (trimmedKey && !isLocal) {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }

  try {
    let ok = false;
    let status = 0;
    let responseText = '';

    if (
      fetchImpl === fetch &&
      typeof window !== 'undefined' &&
      window.letheDesktop?.request
    ) {
      const desktopRes = await window.letheDesktop.request({
        url: endpoint,
        method: 'GET',
        headers,
        timeoutMs,
      });
      ok = desktopRes.ok;
      status = desktopRes.status;
      responseText = desktopRes.text;
    } else {
      const response = await fetchImpl(endpoint, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      ok = response.ok;
      status = response.status;
      responseText = await response.text();
    }

    if (!ok) {
      if (status === 401 || status === 403) {
        return { ok: false, models: [], message: '密钥鉴权未通过，无法拉取模型列表。' };
      }
      if (status === 404) {
        return {
          ok: false,
          models: [],
          message: '该接口暂不支持自动列举模型（404），请直接手动填写模型名称。',
        };
      }
      return {
        ok: false,
        models: [],
        message: `拉取模型失败（状态码 ${status}），可尝试手动填写模型名称。`,
      };
    }

    const data: unknown = JSON.parse(responseText);
    const models = extractModelIds(data);
    if (models.length === 0) {
      return {
        ok: false,
        models: [],
        message: '接口未返回可用模型，请直接手动输入模型名称。',
      };
    }

    return {
      ok: true,
      models,
      message: `已加载 ${models.length} 个模型，可在下方下拉选择或手动微调。`,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (rawMsg.includes('AbortError') || rawMsg.toLowerCase().includes('abort')) {
      return { ok: false, models: [], message: '拉取模型列表超时，请检查网络连接。' };
    }
    if (isLocal) {
      return {
        ok: false,
        models: [],
        message: '未能连上本地服务，请确认 Ollama 已启动（浏览器访问需配置 OLLAMA_ORIGINS=*）。',
      };
    }
    return {
      ok: false,
      models: [],
      message: '拉取模型失败（可能是网络或接口跨域限制），可直接手动输入模型名称。',
    };
  } finally {
    clearTimeout(timer);
  }
}
