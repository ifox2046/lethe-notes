import { describe, expect, it } from 'vitest';
import {
  ANTHROPIC_VERSION,
  fetchAvailableModels,
  isLlmConfigured,
  isLocalEndpoint,
  normalizeChatEndpoint,
  normalizeModelsEndpoint,
  rewriteWithLlm,
  sanitizeStageOutput,
  validateBaseUrl,
} from '../llm';

describe('BYOK OpenAI & Anthropic/Claude client', () => {
  it('normalizes OpenAI and Anthropic endpoints cleanly', () => {
    expect(normalizeChatEndpoint('http://localhost:11434/v1', 'openai')).toBe(
      'http://localhost:11434/v1/chat/completions',
    );
    expect(normalizeChatEndpoint('localhost:11434/v1', 'openai')).toBe(
      'http://localhost:11434/v1/chat/completions',
    );
    expect(normalizeChatEndpoint('https://api.openai.com/v1/', 'openai')).toBe(
      'https://api.openai.com/v1/chat/completions',
    );
    expect(normalizeChatEndpoint('https://custom.ai/v1/chat/completions', 'openai')).toBe(
      'https://custom.ai/v1/chat/completions',
    );

    expect(normalizeChatEndpoint('https://api.anthropic.com', 'anthropic')).toBe(
      'https://api.anthropic.com/v1/messages',
    );
    expect(normalizeChatEndpoint('https://api.anthropic.com/v1/', 'anthropic')).toBe(
      'https://api.anthropic.com/v1/messages',
    );
    expect(normalizeChatEndpoint('https://relay.example.com/v1/messages', 'anthropic')).toBe(
      'https://relay.example.com/v1/messages',
    );

    expect(validateBaseUrl('http://localhost:11434/v1')).toBeNull();
    expect(validateBaseUrl('not a valid url with spaces')).not.toBeNull();
  });

  it('allows empty API key for local endpoints but requires it for remote APIs', () => {
    expect(isLocalEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(
      isLlmConfigured({
        apiProtocol: 'openai',
        apiBaseUrl: 'http://localhost:11434/v1',
        apiKey: '',
        model: 'qwen2.5:7b',
      }),
    ).toBe(true);

    expect(
      isLlmConfigured({
        apiProtocol: 'anthropic',
        apiBaseUrl: 'https://api.anthropic.com/v1',
        apiKey: '',
        model: 'claude-haiku-4-5',
      }),
    ).toBe(false);

    expect(
      isLlmConfigured({
        apiProtocol: 'anthropic',
        apiBaseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'sk-ant-test',
        model: 'claude-haiku-4-5',
      }),
    ).toBe(true);
  });

  it('strictly caps Stage 3 output at 20 characters and removes wrapper quotes', () => {
    const raw = '「秋风吹落了庭院里一整夜未曾停歇的细碎雨水与孤灯残影」';
    const cleaned = sanitizeStageOutput(raw, 3);
    expect(Array.from(cleaned).length).toBeLessThanOrEqual(20);
    expect(cleaned.startsWith('「')).toBe(false);
  });

  it('sends OpenAI-compatible chat request and omits Authorization header for localhost', async () => {
    let capturedUrl = '';
    let capturedAuth: string | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      const headers = init?.headers as Record<string, string>;
      capturedAuth = headers?.Authorization;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '「孤舟泊寒水」' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const output = await rewriteWithLlm(
      '明天九点开会讨论季度指标',
      3,
      {
        apiProtocol: 'openai',
        apiBaseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-secret',
        model: 'gpt-4o-mini',
      },
      mockFetch,
    );

    expect(capturedUrl).toBe('https://api.openai.com/v1/chat/completions');
    expect(capturedAuth).toBe('Bearer sk-secret');
    expect(output).toBe('孤舟泊寒水');

    // Local Ollama must not receive cloud Bearer keys
    await rewriteWithLlm(
      '测试本地接口',
      3,
      {
        apiProtocol: 'openai',
        apiBaseUrl: 'http://localhost:11434/v1',
        apiKey: 'sk-should-not-leak',
        model: 'qwen2.5:7b',
      },
      mockFetch,
    );
    expect(capturedAuth).toBeUndefined();
  });

  it('sends Anthropic Messages request with browser direct-access headers and parses text blocks', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: '「松风过旧阶」' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const output = await rewriteWithLlm(
      '周五前必须完成季度复盘',
      3,
      {
        apiProtocol: 'anthropic',
        apiBaseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'sk-ant-123',
        model: 'claude-haiku-4-5',
      },
      mockFetch,
    );

    expect(capturedUrl).toBe('https://api.anthropic.com/v1/messages');
    expect(capturedHeaders['x-api-key']).toBe('sk-ant-123');
    expect(capturedHeaders['anthropic-version']).toBe(ANTHROPIC_VERSION);
    expect(capturedHeaders['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(typeof capturedBody.system).toBe('string');
    expect(output).toBe('松风过旧阶');
  });

  it('normalizes /models endpoints and fetches deduplicated sorted model lists for OpenAI and Anthropic', async () => {
    expect(normalizeModelsEndpoint('https://api.openai.com/v1/chat/completions', 'openai')).toBe(
      'https://api.openai.com/v1/models',
    );
    expect(normalizeModelsEndpoint('https://api.anthropic.com', 'anthropic')).toBe(
      'https://api.anthropic.com/v1/models',
    );
    expect(normalizeModelsEndpoint('http://localhost:11434/v1/', 'openai')).toBe(
      'http://localhost:11434/v1/models',
    );

    let lastMethod = '';
    let lastUrl = '';
    let lastHeaders: Record<string, string> = {};

    const mockFetch: typeof fetch = async (input, init) => {
      lastUrl = String(input);
      lastMethod = init?.method ?? '';
      lastHeaders = (init?.headers as Record<string, string>) ?? {};
      return new Response(
        JSON.stringify({
          data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4.1' }, { id: 'gpt-4o-mini' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const openaiResult = await fetchAvailableModels(
      {
        apiProtocol: 'openai',
        apiBaseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-test',
      },
      mockFetch,
    );
    expect(lastMethod).toBe('GET');
    expect(lastUrl).toBe('https://api.openai.com/v1/models');
    expect(lastHeaders.Authorization).toBe('Bearer sk-test');
    expect(openaiResult.ok).toBe(true);
    expect(openaiResult.models).toEqual(['gpt-4.1', 'gpt-4o-mini']);

    const anthropicResult = await fetchAvailableModels(
      {
        apiProtocol: 'anthropic',
        apiBaseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'sk-ant-test',
      },
      mockFetch,
    );
    expect(lastUrl).toBe('https://api.anthropic.com/v1/models');
    expect(lastHeaders['x-api-key']).toBe('sk-ant-test');
    expect(lastHeaders['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(anthropicResult.ok).toBe(true);
  });
});
