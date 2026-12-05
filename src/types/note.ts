export type EntropyStage = 1 | 2 | 3 | 4;

export type VaporizeReason = 'time' | 'obsession' | 'flashback';

export type ApiProtocol = 'openai' | 'anthropic';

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
  apiProtocol: ApiProtocol;
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  debugMode: boolean;
  /** Virtual time offset in milliseconds, only applied when debugMode is enabled. */
  debugTimeOffsetMs: number;
  /**
   * Wall-clock timestamp when debugMode was enabled.
   * Ensures pre-existing real notes accumulate time before this point at the normal day rate
   * instead of being instantaneously vaporized when toggling Debug Mode on.
   */
  debugStartedAt: number | null;
}

export interface WeatheringProgress {
  activeIds: Set<string>;
}
