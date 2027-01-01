import {
  DEFAULT_SEEDS,
  MAX_STEPS,
  buildObs,
  createInitialState,
  stepSim,
} from './environments';
import type { EpisodeResult, Obstacle, SimEvalResult, TracePoint } from './types';

const FORBIDDEN = [
  'fetch',
  'XMLHttpRequest',
  'importScripts',
  'WebSocket',
  'Worker',
  'Function',
  'eval',
  'globalThis',
  'self',
  'window',
  'document',
  'process',
  'require',
];

function validatePolicySource(code: string): string | null {
  if (typeof code !== 'string' || !code.includes('function policy')) {
    return 'Policy must define `function policy(obs, step, mem) { ... }`.';
  }
  for (const tok of FORBIDDEN) {
    const re = new RegExp(`\\b${tok}\\b`);
    if (re.test(code)) {
      return `Forbidden identifier "${tok}" inside sandboxed policy.`;
    }
  }
  return null;
}

type PolicyFn = (
  obs: Record<string, unknown>,
  step: number,
  mem: Record<string, unknown>
) => Record<string, unknown>;

function compilePolicy(code: string): PolicyFn {
  const factory = new Function(
    'obs',
    'step',
    'mem',
    `"use strict";\n${code}\nreturn policy(obs, step, mem);`
  );
  return (obs, step, mem) => factory(obs, step, mem);
}

function runEpisodes(
  policyFn: PolicyFn,
  runSeeds: number[],
  obstacles: Obstacle[],
  windEnabled: boolean,
  recordTrace: boolean
): { passCount: number; avgScore: number; episodes: EpisodeResult[]; failureCounts: Record<string, number> } {
  const episodes: EpisodeResult[] = [];
  const failureCounts: Record<string, number> = {};
  let passCount = 0;
  let scoreSum = 0;

  for (const seed of runSeeds) {
    const state = createInitialState(seed, obstacles, windEnabled);
    const mem: Record<string, unknown> = {};
    const trace: TracePoint[] = [];

    for (let step = 0; step < MAX_STEPS && !state.done; step++) {
      const obs = buildObs(state);
      const action = policyFn(obs, step, mem);
      stepSim(state, action);
      if (recordTrace) {
        trace.push({
          step: state.step,
          x: state.x,
          y: state.y,
          vx: state.vx,
          vy: state.vy,
          angle: state.angle,
          fuel: state.fuel,
          cargoX: state.cargoX,
          cargoY: state.cargoY,
          cargoVx: state.cargoVx,
          cargoVy: state.cargoVy,
          ropeAngle: state.ropeAngle,
          ropeOmega: state.ropeOmega,
          windX: state.windX,
          rays: state.rays.slice(),
          gateYs: state.gateSnapshots.map((g) => g.gapY),
          fx: state.lastFx,
          fy: state.lastFy,
        });
      }
    }

    if (state.passed) passCount++;
    else failureCounts[state.reason] = (failureCounts[state.reason] || 0) + 1;
    scoreSum += state.score;

    episodes.push({
      seed,
      passed: state.passed,
      score: state.score,
      steps: state.step,
      reason: state.reason,
      trace,
      finalState: state,
    });
  }

  return {
    passCount,
    avgScore: Number((scoreSum / runSeeds.length).toFixed(1)),
    episodes,
    failureCounts,
  };
}

interface ParsedParamBlock {
  start: number;
  end: number;
  rawBody: string;
  entries: Array<{ key: string; value: number }>;
}

function parseParamBlock(code: string): ParsedParamBlock | null {
  const m = /const\s+P\s*=\s*\{([\s\S]*?)\}\s*;/.exec(code);
  if (!m || m.index === undefined) return null;
  const rawBody = m[1];
  const entries: Array<{ key: string; value: number }> = [];
  const kvRe = /([a-zA-Z_$][\w$]*)\s*:\s*(-?\d+(?:\.\d+)?)/g;
  let kv: RegExpExecArray | null;
  while ((kv = kvRe.exec(rawBody)) !== null && entries.length < 12) {
    const val = Number(kv[2]);
    if (Number.isFinite(val)) {
      entries.push({ key: kv[1], value: val });
    }
  }
  if (entries.length === 0) return null;
  return {
    start: m.index,
    end: m.index + m[0].length,
    rawBody,
    entries,
  };
}

function rewriteParamBlock(code: string, block: ParsedParamBlock, values: Record<string, number>): string {
  const formatted = block.entries
    .map(({ key }) => {
      const v = values[key];
      const str = Math.abs(v) < 0.01 && v !== 0 ? v.toFixed(4) : Number(v.toFixed(3)).toString();
      return `    ${key}: ${str}`;
    })
    .join(',\n');
  return `${code.slice(0, block.start)}const P = {\n${formatted}\n  };${code.slice(block.end)}`;
}

function isBetter(
  candPass: number,
  candAvg: number,
  bestPass: number,
  bestAvg: number
): boolean {
  return candPass > bestPass || (candPass === bestPass && candAvg > bestAvg + 0.05);
}

/**
 * 0-token 2-phase evolutionary parameter optimization inside the Web Worker.
 * Phase 1: fast 2-seed sweep across EVERY key (damping/gain keys first) to fix sign/scale errors.
 * Phase 2: joint 8-seed (1+1) ES perturbations across all 8 seeds to push to 8/8.
 */
function tunePolicyParameters(
  code: string,
  basePass: number,
  baseAvg: number,
  runSeeds: number[],
  obstacles: Obstacle[],
  windEnabled: boolean
): { code: string; localEvals: number } {
  const block = parseParamBlock(code);
  if (!block) return { code, localEvals: 1 };

  const bestValues: Record<string, number> = {};
  const initValues: Record<string, number> = {};
  for (const e of block.entries) {
    bestValues[e.key] = e.value;
    initValues[e.key] = e.value;
  }
  const clampParam = (key: string, val: number): number => {
    const baseMag = Math.abs(initValues[key]);
    if (baseMag === 0) return val;
    const minMag = baseMag * 0.15;
    const maxMag = baseMag * 6.0;
    const mag = Math.max(minMag, Math.min(maxMag, Math.abs(val)));
    return val < 0 ? -mag : mag;
  };
  let localEvals = 1;
  const tStart = performance.now();

  const proxySeeds = runSeeds.length >= 4 ? [runSeeds[0], runSeeds[3]] : [runSeeds[0]];
  const priorityRe = /damp|ang|om|omega|kd|kp|maxVx|wind/i;
  const signSensitiveRe = /damp|ang|om|omega|wind|lead/i;
  const orderedEntries = block.entries.slice().sort((a, b) => {
    const pa = priorityRe.test(a.key) ? 0 : 1;
    const pb = priorityRe.test(b.key) ? 0 : 1;
    return pa - pb;
  });

  // Phase 1: fast 2-seed sweep across ALL keys (budget 280 ms)
  const p1Values = { ...bestValues };
  let p1Pass = 0;
  let p1Avg = -1;
  try {
    const initProxy = runEpisodes(compilePolicy(code), proxySeeds, obstacles, windEnabled, false);
    p1Pass = initProxy.passCount;
    p1Avg = initProxy.avgScore;
    localEvals++;
  } catch {
    return { code, localEvals };
  }

  const p1Mults = [0.3, 0.6, 1.6, 3.2];
  for (let i = 0; i < orderedEntries.length; i++) {
    if (performance.now() - tStart > 280) break;
    const { key } = orderedEntries[i];
    const orig = p1Values[key];
    if (orig === 0) continue;

    const trials: number[] = p1Mults.map((m) => clampParam(key, orig * m));
    if (signSensitiveRe.test(key)) {
      trials.push(clampParam(key, -orig), clampParam(key, -orig * 3.0));
    }

    for (const nextVal of trials) {
      if (performance.now() - tStart > 280) break;
      const candValues = { ...p1Values, [key]: nextVal };
      const candCode = rewriteParamBlock(code, block, candValues);
      try {
        const ev = runEpisodes(compilePolicy(candCode), proxySeeds, obstacles, windEnabled, false);
        localEvals++;
        if (isBetter(ev.passCount, ev.avgScore, p1Pass, p1Avg)) {
          p1Pass = ev.passCount;
          p1Avg = ev.avgScore;
          p1Values[key] = nextVal;
        }
      } catch {
        localEvals++;
      }
    }
  }

  // Phase 2: joint 8-seed (1+1) ES refinement (total budget 700 ms, up to 36 full 8-seed evals)
  let bestPass = basePass;
  let bestAvg = baseAvg;
  const p1Code = rewriteParamBlock(code, block, p1Values);
  if (p1Code !== code && performance.now() - tStart < 700) {
    try {
      const ev = runEpisodes(compilePolicy(p1Code), runSeeds, obstacles, windEnabled, false);
      localEvals++;
      if (isBetter(ev.passCount, ev.avgScore, bestPass, bestAvg)) {
        bestPass = ev.passCount;
        bestAvg = ev.avgScore;
        Object.assign(bestValues, p1Values);
      }
    } catch {
      localEvals++;
    }
  }

  // Deterministic LCG PRNG for reproducible joint mutations
  let rngState = (1337 + block.entries.length * 97 + Math.round(baseAvg * 10)) >>> 0;
  const rand = () => {
    rngState = (Math.imul(1664525, rngState) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  let p2Evals = 0;
  while (p2Evals < 36 && bestPass < runSeeds.length && performance.now() - tStart < 700) {
    const candValues = { ...bestValues };
    const kCount = 1 + Math.floor(rand() * Math.min(3, orderedEntries.length));
    for (let j = 0; j < kCount; j++) {
      const pick = orderedEntries[Math.floor(rand() * orderedEntries.length)];
      const cur = candValues[pick.key];
      if (cur === 0) continue;
      const factor = 0.65 + rand() * 0.9; // 0.65..1.55
      candValues[pick.key] = clampParam(pick.key, cur * factor);
    }
    const candCode = rewriteParamBlock(code, block, candValues);
    p2Evals++;
    localEvals++;
    try {
      const ev = runEpisodes(compilePolicy(candCode), runSeeds, obstacles, windEnabled, false);
      if (isBetter(ev.passCount, ev.avgScore, bestPass, bestAvg)) {
        bestPass = ev.passCount;
        bestAvg = ev.avgScore;
        Object.assign(bestValues, candValues);
      }
    } catch {
      // ignore invalid mutation
    }
  }

  return {
    code: rewriteParamBlock(code, block, bestValues),
    localEvals,
  };
}

self.onmessage = (ev: MessageEvent) => {
  const { id, code, obstacles, windEnabled, seeds, tune } = ev.data as {
    id: number;
    code: string;
    obstacles: Obstacle[];
    windEnabled: boolean;
    seeds?: number[];
    tune?: boolean;
  };

  const runSeeds = seeds && seeds.length > 0 ? seeds : DEFAULT_SEEDS;
  const invalid = validatePolicySource(code);
  if (invalid) {
    const res: SimEvalResult = {
      ok: false,
      error: invalid,
      passCount: 0,
      totalSeeds: runSeeds.length,
      passRate: 0,
      avgScore: 0,
      evalMs: 0,
      policyBytes: code.length,
      failureCounts: { invalid_policy: runSeeds.length },
      localEvals: 0,
      bestEpisode: null as unknown as EpisodeResult,
      worstEpisode: null as unknown as EpisodeResult,
      traceSummary: invalid,
    };
    self.postMessage({ id, result: res });
    return;
  }

  let policyFn: PolicyFn;
  try {
    policyFn = compilePolicy(code);
  } catch (err) {
    self.postMessage({
      id,
      result: {
        ok: false,
        error: `Syntax error: ${err instanceof Error ? err.message : String(err)}`,
        passCount: 0,
        totalSeeds: runSeeds.length,
        passRate: 0,
        avgScore: 0,
        evalMs: 0,
        policyBytes: code.length,
        failureCounts: { syntax_error: runSeeds.length },
        localEvals: 0,
        traceSummary: 'Compilation syntax error',
      },
    });
    return;
  }

  const t0 = performance.now();
  let finalCode = code;
  let localEvals = 1;
  let runRes: ReturnType<typeof runEpisodes>;

  try {
    const baseRes = runEpisodes(policyFn, runSeeds, obstacles, windEnabled, true);
    if (tune && baseRes.passCount < runSeeds.length) {
      const tuned = tunePolicyParameters(
        code,
        baseRes.passCount,
        baseRes.avgScore,
        runSeeds,
        obstacles,
        windEnabled
      );
      localEvals = tuned.localEvals;
      if (tuned.code !== code) {
        finalCode = tuned.code;
        runRes = runEpisodes(compilePolicy(finalCode), runSeeds, obstacles, windEnabled, true);
      } else {
        runRes = baseRes;
      }
    } else {
      runRes = baseRes;
    }
  } catch (err) {
    self.postMessage({
      id,
      result: {
        ok: false,
        error: `Runtime error: ${err instanceof Error ? err.message : String(err)}`,
        passCount: 0,
        totalSeeds: runSeeds.length,
        passRate: 0,
        avgScore: 0,
        evalMs: Number((performance.now() - t0).toFixed(2)),
        policyBytes: code.length,
        failureCounts: { runtime_error: runSeeds.length },
        localEvals,
        traceSummary: 'Policy threw runtime exception',
      },
    });
    return;
  }

  const evalMs = Number((performance.now() - t0).toFixed(2));
  const { passCount, avgScore, episodes, failureCounts } = runRes;
  const sorted = episodes.slice().sort((a, b) => b.score - a.score);
  const bestEpisode = sorted[0];
  const worstEpisode = sorted[sorted.length - 1];

  const failureStr =
    Object.keys(failureCounts).length === 0
      ? 'none'
      : Object.entries(failureCounts)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `${k}=${v}`)
          .join(', ');

  const sampled = worstEpisode.trace.filter((_t, i, arr) => i % 45 === 0 || i === arr.length - 1);
  const traceLines = sampled.map((pt) => {
    const g0 = pt.gateYs[0] !== undefined ? Math.round(pt.gateYs[0]) : 0;
    const g1 = pt.gateYs[1] !== undefined ? Math.round(pt.gateYs[1]) : 0;
    return `s${pt.step}: d(${Math.round(pt.x)},${Math.round(pt.y)}) c(${Math.round(
      pt.cargoX
    )},${Math.round(pt.cargoY)}) ang=${pt.ropeAngle.toFixed(2)} g=[${g0},${g1}]`;
  });

  let maxVx = 0;
  let maxSwingDeg = 0;
  for (let i = 0; i < worstEpisode.trace.length; i++) {
    const pt = worstEpisode.trace[i];
    const avx = Math.abs(pt.vx);
    const sw = (Math.abs(pt.ropeAngle) * 180) / Math.PI;
    if (avx > maxVx) maxVx = avx;
    if (sw > maxSwingDeg) maxSwingDeg = sw;
  }
  const maxX = worstEpisode.finalState.maxXReached;
  const reason = worstEpisode.reason;
  const findings: string[] = [];
  if (maxVx > 3.8 || maxSwingDeg > 42) {
    findings.push(
      `EXCESSIVE SPEED/WHIP (peak |vx|=${maxVx.toFixed(1)} px/step, swing=${Math.round(
        maxSwingDeg
      )}°): controller lacks horizontal velocity capping (clamp desired vx to ±maxVx) or sufficient ropeOmega/ropeAngle damping.`
    );
  }
  if (maxX < 250 && (reason === 'drone_wall_hit' || reason === 'cargo_wall_whip')) {
    findings.push(
      `EARLY BAFFLE COLLISION (maxX=${Math.round(
        maxX
      )}): hold horizontal position left of the obstacle until drone y clears obstacle top by ropeLen + margin, then hold altitude across its full width.`
    );
  }
  if (reason === 'drone_gate_hit' || reason === 'cargo_gate_clip') {
    findings.push(
      `GATE TIMING MISS: wait left of the gate aligned to gapY - ropeLen*0.5 until both drone and hanging cargo fit inside the moving gap with calm swing.`
    );
  }
  if (reason === 'hard_delivery') {
    findings.push(
      `HARD TOUCHDOWN: hover above padX to damp vx, ropeAngle, and ropeOmega near zero before descending.`
    );
  }
  if (reason === 'timeout') {
    findings.push(
      `STALLED/TIMEOUT (maxX=${Math.round(
        maxX
      )}): drone stuck holding or oscillating instead of advancing once vertically clear.`
    );
  }
  const telemetryStr = findings.length > 0 ? `TELEMETRY FINDINGS: ${findings.join(' ')}` : '';

  const crashInfo = worstEpisode.finalState.crashDetail
    ? `CRASH FORENSICS: ${worstEpisode.finalState.crashDetail}.`
    : '';

  const traceSummary = `Pass ${passCount}/${runSeeds.length} | Avg ${avgScore}/100 | Failures: ${failureStr} | ${crashInfo} ${telemetryStr} Worst seed ${worstEpisode.seed} (score ${worstEpisode.score}/100, padY=${Math.round(
    worstEpisode.finalState.padY
  )}). Samples: ${traceLines.join(' | ')}`;

  const result: SimEvalResult = {
    ok: true,
    passCount,
    totalSeeds: runSeeds.length,
    passRate: Number((passCount / runSeeds.length).toFixed(3)),
    avgScore,
    evalMs,
    policyBytes: new TextEncoder().encode(finalCode).length,
    failureCounts,
    tunedCode: finalCode,
    localEvals,
    bestEpisode,
    worstEpisode,
    traceSummary,
  };

  self.postMessage({ id, result });
};
