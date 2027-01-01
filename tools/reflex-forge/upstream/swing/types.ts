export type EnvId = 'tethered-cargo';

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  userAdded?: boolean;
  isGate?: boolean;
}

export interface MovingGateSpec {
  id: string;
  x: number;
  w: number;
  baseY: number;
  amp: number;
  freq: number;
  phase: number;
  gapH: number;
}

export interface GateSnapshot {
  id: string;
  x: number;
  w: number;
  gapY: number;
  gapH: number;
  gapVy: number;
}

export interface SimState {
  envId: EnvId;
  step: number;
  width: number;
  height: number;
  done: boolean;
  passed: boolean;
  score: number;
  reason: string;
  crashDetail: string;
  maxXReached: number;
  swingSum: number;
  // Drone body
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  fuel: number;
  lastFx: number;
  lastFy: number;
  // Tethered cargo pendulum
  ropeAngle: number;
  ropeOmega: number;
  ropeLen: number;
  cargoX: number;
  cargoY: number;
  cargoVx: number;
  cargoVy: number;
  // Environment
  padX: number;
  padY: number;
  padW: number;
  windBase: number;
  windPhase: number;
  windX: number;
  gravity: number;
  // Sensors & geometry
  rays: number[];
  cargoRays: number[];
  staticObstacles: Obstacle[];
  gates: MovingGateSpec[];
  gateSnapshots: GateSnapshot[];
  obstacles: Obstacle[];
}

export interface TracePoint {
  step: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  fuel: number;
  cargoX: number;
  cargoY: number;
  cargoVx: number;
  cargoVy: number;
  ropeAngle: number;
  ropeOmega: number;
  windX: number;
  rays: number[];
  gateYs: number[];
  fx: number;
  fy: number;
}

export interface EpisodeResult {
  seed: number;
  passed: boolean;
  score: number;
  steps: number;
  reason: string;
  trace: TracePoint[];
  finalState: SimState;
}

export interface SimEvalResult {
  ok: boolean;
  error?: string;
  passCount: number;
  totalSeeds: number;
  passRate: number;
  avgScore: number;
  evalMs: number;
  policyBytes: number;
  failureCounts: Record<string, number>;
  tunedCode?: string;
  localEvals?: number;
  bestEpisode: EpisodeResult;
  worstEpisode: EpisodeResult;
  traceSummary: string;
}

export interface SpatialDiagnosis {
  failurePoint: [number, number];
  safeWaypoint: [number, number];
  diagnosis: string;
  isFallback?: boolean;
}

export interface DecisionRubric {
  reachedGoalProb: number;
  safeClearanceProb: number;
  primaryFailure: string;
  primaryFailureConfidence: number;
  controlQualityScore: number;
  controlQualityConfidence: number;
}

export interface DiagnosisResult {
  spatial: SpatialDiagnosis;
  decision: DecisionRubric;
  spatialLatencyMs: number;
  decisionLatencyMs: number;
  decisionInputTokens?: number;
  outputTokens: number;
}

export interface CacheMatch {
  id: string;
  label: string;
  similarity: number;
  score: number;
  code: string;
}

export interface GenerationRecord {
  generation: number;
  label: string;
  strategy: string;
  reasoning: string;
  code: string;
  evalResult: SimEvalResult;
  diagnosis?: DiagnosisResult;
  cacheMatch?: CacheMatch | null;
  compilerModel?: string;
  kept: boolean;
}

export interface RivalOneShotResult {
  model: string;
  thinkingLevel: string;
  quotaFallback?: boolean;
  code: string;
  reasoning: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  evalResult: SimEvalResult;
}

export interface EnvSpec {
  id: EnvId;
  name: string;
  shortDesc: string;
  supportsWalls: boolean;
  supportsWind: boolean;
  obsSchema: string;
  actionSchema: string;
  physicsNotes: string;
  defaultObstacles: Obstacle[];
  naiveCode: string;
}

export interface LlmCompareState {
  active: boolean;
  running: boolean;
  reflexSteps: number;
  reflexDone: boolean;
  reflexPassed: boolean;
  reflexState: SimState | null;
  reflexTrace: TracePoint[];
  llmSteps: number;
  llmDone: boolean;
  llmPassed: boolean;
  llmState: SimState | null;
  llmModel: string;
  llmLatencyMs: number;
  llmTotalTokens: number;
  llmHistory: Array<{ x: number; y: number; cargoX: number; cargoY: number }>;
  reflexHistory: Array<{ x: number; y: number; cargoX: number; cargoY: number }>;
}
