import { describe, expect, it } from 'vitest';
import {
  ALL_STAGE_3_FRAGMENTS,
  degradeToStage2Local,
  degradeToStage3Local,
  inferFragmentMood,
  STAGE_3_FRAGMENT_POOLS,
} from '../fallback';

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

  it('has 96 unique Zhuangzi & shanshui fragments strictly <= 20 characters', () => {
    expect(ALL_STAGE_3_FRAGMENTS.length).toBe(96);
    expect(new Set(ALL_STAGE_3_FRAGMENTS).size).toBe(96);

    for (const line of ALL_STAGE_3_FRAGMENTS) {
      expect(line.trim().length).toBeGreaterThan(0);
      expect(Array.from(line).length).toBeLessThanOrEqual(20);
    }
  });

  it('infers emotional mood pools and avoids recently used Stage 3 fragments', () => {
    expect(inferFragmentMood('加班到深夜真的好累好冷')).toBe('rain');
    expect(inferFragmentMood('明天截止交季度 KPI 汇报，压力很大')).toBe('wind');
    expect(inferFragmentMood('读庄子忽然想到人生的意义与执念')).toBe('zhuangzi');
    expect(inferFragmentMood('午后喝了一杯清茶，看窗外云卷云舒')).toBe('mountain');

    const first = degradeToStage3Local('加班好累', 0.42);
    expect(STAGE_3_FRAGMENT_POOLS.rain).toContain(first);

    const avoid = new Set([first]);
    const second = degradeToStage3Local('加班好累', 0.42, avoid);
    expect(second).not.toBe(first);
    expect(Array.from(second).length).toBeLessThanOrEqual(20);
  });
});
