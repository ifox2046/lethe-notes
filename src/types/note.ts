export type EntropyStage = 1 | 2 | 3 | 4;

export type VaporizeReason = 'time' | 'obsession' | 'flashback';

export type ApiProtocol = 'openai' | 'anthropic';

export type PaperTheme = 'xuan' | 'ink' | 'bamboo' | 'antique';

export interface NoteRecord {
  id: string;
  /** Note text. Permanently emptied ("") upon reaching Stage 4. No history is ever retained. */
  content: string;
  createdAt: number;
  stage: EntropyStage;
  viewCount: number;
  lastWeatheredAt?: number;
  vaporizedBy?: VaporizeReason;
  /** Deterministic visual seed (0..1) for subtle blank ink-stain proportions in Stage 4. */
  seed: number;
}

export interface LetheSettings {
  theme: PaperTheme;
  autoNightMode: boolean;
  apiProtocol: ApiProtocol;
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  debugMode: boolean;
  /** Virtual time offset in milliseconds, only applied when debugMode is enabled. */
  debugTimeOffsetMs: number;
  /**
   * Wall-clock timestamp when debugMode was enabled.
   */
  debugStartedAt: number | null;
}

export interface WeatheringProgress {
  activeIds: Set<string>;
}
