import { describe, expect, it } from 'vitest';
import { degradeToStage2Local, degradeToStage3Local } from '../fallback';

describe('local poetic entropy fallback', () => {
  it('strips dates, numbers, currency units, URLs, and utilitarian jargon in Stage 2', () => {
    const raw =
      '1. [ ] 2026-12-06 15:00 前提交 Q4 KPI 汇报给老板，预算控制在 50000 元以内 https://example.com，真的好累好焦虑。';
    const result = degradeToStage2Local(raw);

    expect(result.length).toBeGreaterThan(0);
    expect(result).not.toMatch(/2026|15:00|KPI|50000|https?:\/\//i);
    expect(result).not.toContain('老板');
    expect(result).not.toContain('汇报');

    const rawAmount = '2026-12-06 15:00 提交 Q4 KPI 汇报 50000 元，真的好累';
    const resultAmount = degradeToStage2Local(rawAmount);
    expect(resultAmount.startsWith('元')).toBe(false);
    expect(resultAmount).not.toContain('50000');
  });

  it('produces a non-empty Stage 3 fragment strictly <= 20 characters', () => {
    const samples = [
      '今天下午要开产品评审会，整理三季度 OKR 指标',
      '窗外下雨了，突然想起很多年前的一段路',
      'TODO: buy milk, call Alice at 9:30am, finish deck',
    ];

    for (const [idx, text] of samples.entries()) {
      const collapsed = degradeToStage3Local(text, (idx + 1) * 0.23);
      expect(collapsed.trim().length).toBeGreaterThan(0);
      expect(Array.from(collapsed).length).toBeLessThanOrEqual(20);
    }
  });
});
