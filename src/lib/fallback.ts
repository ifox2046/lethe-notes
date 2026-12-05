import { sanitizeStageOutput } from './llm';

const UTILITARIAN_WORDS = [
  'KPI',
  'OKR',
  'DDL',
  'TODO',
  'FIXME',
  'PM',
  'PRD',
  'ROI',
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  '截止',
  '汇报',
  '复盘',
  '进度',
  '目标',
  '待办',
  '任务',
  '安排',
  '对齐',
  '排期',
  '会议',
  '开会',
  '周报',
  '月报',
  '日报',
  '指标',
  '交付',
  '上线',
  '审批',
  '预算',
  '客户',
  '老板',
  '领导',
  '同事',
  '甲方',
  '乙方',
  '提交',
  '完成',
  '跟进',
  '提醒',
  '记住',
  '计划',
  '清单',
  '需求',
  '评审',
];

const MOOD_RULES: Array<{ pattern: RegExp; prose: string }> = [
  { pattern: /累|疲惫|倦|困|熬夜|加班|撑不住|耗尽/, prose: '身体沉入暮色，倦意比言语更早落下。' },
  { pattern: /焦虑|担心|紧张|怕|慌|压力|来不及|急/, prose: '风在窗棂外催促，心绪一时悬而未落。' },
  { pattern: /烦|生气|愤怒|讨厌|崩溃|郁闷|委屈/, prose: '胸口有微薄的燥热，过一会儿便像雾气散去。' },
  { pattern: /难过|伤心|失落|孤单|空虚|想哭|遗憾/, prose: '屋里静了片刻，似有旧雨轻轻沾湿衣角。' },
  { pattern: /开心|高兴|欣喜|轻松|满足|温柔|喜欢|期待/, prose: '日色在案前停了一会儿，微暖而不必留名。' },
  { pattern: /思考|想法|灵感|觉得|也许|或许|沉默/, prose: '几个念头浮出水面，很快又归于平缓的涟漪。' },
];

const STAGE_3_FRAGMENTS = [
  '旧雨落空阶，未问归期',
  '纸上尘微，一阵松风散',
  '水月本无痕，何处惹秋声',
  '暮色沉竹影，鱼相忘于江',
  '檐角滴微凉，半窗云已远',
  '墨淡不成字，清溪自东流',
  '霜叶浮寒水，孤舟泊无名',
  '一念随烟去，山空鸟不鸣',
  '灯影摇虚室，残茶冷未收',
  '晚风过苇岸，白露沾青石',
  '蝶梦犹未醒，苔痕上阶绿',
  '疏钟沉远雾，万物各自闲',
  '浮萍逐流水，不记旧时春',
  '松间生薄霭，案头灰已凉',
  '微澜消岸曲，天色淡如纸',
  '孤云出岫去，忘却来时路',
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Local Stage 2 fallback: removes numbers, dates, tasks, URLs, and utilitarian jargon,
 * preserving only a calm, detached emotional trace.
 */
export function degradeToStage2Local(content: string): string {
  const original = content.trim();
  if (!original) {
    return '曾有一丝未名之念，如今只余淡影。';
  }

  // Detect emotional undertone before stripping
  const matchedMoods = MOOD_RULES.filter((rule) => rule.pattern.test(original)).map((r) => r.prose);

  let stripped = original
    // Remove URLs & emails
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b[\w.-]+@[\w.-]+\.\w+\b/g, '')
    // Remove task checkboxes & numbered list prefixes
    .replace(/^\s*(?:[-*•]|\d+[.)、])\s*(?:\[[ xX]\]\s*)?/gm, '')
    // Remove dates, clock times, durations, weekdays
    .replace(/\d{2,4}[-/.年]\d{1,2}(?:[-/.月]\d{1,2}日?)?/g, '')
    .replace(/\d{1,2}:\d{2}(?::\d{2})?/g, '')
    .replace(/(?:今天|明天|后天|昨天|本周|下周|月底|年底|周一|周二|周三|周四|周五|周六|周日|星期[一二三四五六日天]|上午|下午|晚上|凌晨)\S{0,2}/g, '')
    // Remove remaining numbers, percentages, currencies and attached measurement units
    .replace(
      /[¥$€£]?\s*\d+(?:[.,]\d+)?\s*(?:%|万元|亿元|元|块|角|分|万|亿|美元|美金|欧元|港币|人民币|小时|分钟|秒|天|周|个月|月|年|个|次|份|项|条|人|页|字)?/g,
      '',
    )
    // Remove Latin tokens & utilitarian Chinese buzzwords
    .replace(new RegExp(UTILITARIAN_WORDS.join('|'), 'gi'), '')
    .replace(/[A-Za-z0-9_@#]+/g, '');

  // Clean punctuation noise and extract short lingering clauses
  const clauses = stripped
    .split(/[。！？!?\n；;]+/)
    .map((part) =>
      part
        .replace(/^[\s，、,：:「」“”"()（）\-元块万亿的了]+|[\s，、,：:「」“”"()（）-]+$/g, '')
        .trim(),
    )
    .filter((part) => Array.from(part).length >= 3);

  const softenedClauses: string[] = [];
  if (clauses.length > 0) {
    // Take at most 2 short atmospheric fragments, subtly erasing concrete edges
    for (const clause of clauses.slice(0, 2)) {
      const chars = Array.from(clause);
      const compact = chars.length > 18 ? `${chars.slice(0, 14).join('')}……` : clause;
      softenedClauses.push(compact);
    }
  }

  if (matchedMoods.length > 0 && softenedClauses.length > 0) {
    return `${softenedClauses[0]}。${matchedMoods[0]}`;
  }
  if (matchedMoods.length > 0) {
    return matchedMoods.slice(0, 2).join('');
  }
  if (softenedClauses.length > 0) {
    return `${softenedClauses.join('，')}，其余细节已随风淡去。`;
  }

  return '原先记下的事已辨不清眉目，只余纸上一缕平淡余温。';
}

/**
 * Local Stage 3 fallback: discards original meaning entirely and collapses
 * into an abstract poetic fragment strictly <= 20 characters.
 */
export function degradeToStage3Local(content: string, seed = 0.5): string {
  const index = (hashString(content) + Math.floor(seed * 1000)) % STAGE_3_FRAGMENTS.length;
  const fragment = STAGE_3_FRAGMENTS[index] ?? STAGE_3_FRAGMENTS[0];
  return sanitizeStageOutput(fragment, 3);
}
