import type { ApiProtocol, LetheSettings, PaperTheme } from '../types/note';
import { isValidPaperTheme } from './theme';

const STORAGE_KEY = 'lethe-notes-settings-v1';

export const DEFAULT_SETTINGS: LetheSettings = {
  theme: 'xuan',
  autoNightMode: false,
  apiProtocol: 'openai',
  apiBaseUrl: '',
  apiKey: '',
  model: '',
  debugMode: false,
  debugTimeOffsetMs: 0,
  debugStartedAt: null,
};

export type PresetGroup = 'global' | 'cn';

export interface ProviderPreset {
  id: string;
  label: string;
  group: PresetGroup;
  apiProtocol: ApiProtocol;
  apiBaseUrl: string;
  model: string;
  requiresKey: boolean;
  hint: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'ollama',
    label: 'Ollama 本地',
    group: 'global',
    apiProtocol: 'openai',
    apiBaseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    requiresKey: false,
    hint: '本地运行无需密钥；若浏览器跨域拦截，请在启动前设置 OLLAMA_ORIGINS=*',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    group: 'global',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    requiresKey: true,
    hint: 'OpenAI 兼容协议，填入个人 API Key 后由浏览器直连',
  },
  {
    id: 'anthropic',
    label: 'Claude',
    group: 'global',
    apiProtocol: 'anthropic',
    apiBaseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-haiku-4-5',
    requiresKey: true,
    hint: 'Anthropic Messages 协议，自动附带官方浏览器直连头，支持官方或兼容中转地址',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    group: 'cn',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    requiresKey: true,
    hint: 'OpenAI 兼容协议，中文文学语境表现自然克制',
  },
  {
    id: 'qwen',
    label: '通义千问',
    group: 'cn',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    requiresKey: true,
    hint: '阿里云百炼 OpenAI 兼容端点，可选 qwen-plus / qwen-turbo / qwen-max',
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    group: 'cn',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    requiresKey: true,
    hint: '智谱开放平台，glm-4-flash 轻快免费，适合作为日常风化模型',
  },
  {
    id: 'kimi',
    label: 'Kimi',
    group: 'cn',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    requiresKey: true,
    hint: '月之暗面 Moonshot 开放平台，中文散文与意象提炼细腻',
  },
  {
    id: 'doubao',
    label: '豆包',
    group: 'cn',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-1-5-lite-32k-250115',
    requiresKey: true,
    hint: '火山方舟兼容接口，模型名可填官方模型 ID 或你的推理接入点（ep-...）',
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    group: 'cn',
    apiProtocol: 'openai',
    apiBaseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    requiresKey: true,
    hint: '聚合多款开源模型（如 Qwen2.5-7B、DeepSeek-V3），部分轻量模型免付费',
  },
];

export function loadSettings(): LetheSettings {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<LetheSettings>;
    const apiProtocol: ApiProtocol =
      parsed.apiProtocol === 'anthropic' ? 'anthropic' : 'openai';
    const theme: PaperTheme = isValidPaperTheme(parsed.theme) ? parsed.theme : 'xuan';

    return {
      theme,
      autoNightMode: Boolean(parsed.autoNightMode),
      apiProtocol,
      apiBaseUrl: typeof parsed.apiBaseUrl === 'string' ? parsed.apiBaseUrl : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
      debugMode: false,
      debugTimeOffsetMs: 0,
      debugStartedAt: null,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: LetheSettings): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
