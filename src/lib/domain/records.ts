import type { Candidate, CoolingAnalytic, CoolingInputs, CoolingPinn, Geometry, MesResult, ShotRow, Truth } from '@/lib/feed/types';
import type { MachineDef } from './machines';

// Shot 한 줄(ShotRow) → 화면용 기록(ShotRecord). 원본 live.js applyRow · thNorm 을 옮김.
// 화면은 이 기록만 본다: 냉각 PINN 정식판이 들어와도 thp 형식이 같으면 여기만 맞추면 된다.

export const HOLD_KO: Record<string, string> = {
  ambiguous_hidden_pressure: '위치 압력 범위가 넓음(구조 후보마다 다름)',
  ambiguous_front_temperature: '선단 온도 범위가 넓음',
  structurally_ambiguous: '구조 후보를 합친 범위가 넓음',
  structural_conflict: '구조 후보끼리 결과가 어긋남',
  residual_structure_model_mismatch_suspected: '잔차에 규칙성(모델 불일치 의심)',
  verified_assumption_conflict: '확인된 가정과 어긋남',
  observations_not_explained: '관측을 설명하지 못함',
  temperature_observation_conflict: '온도 관측과 어긋남',
};
export const holdKo = (r: string | null | undefined): string =>
  (r || '').split(';').filter(Boolean).map((x) => HOLD_KO[x] || x).join(' · ') || '이유 없음';

/** P1 주의: V/P 충전이 품목 기준보다 이만큼(%p) 낮으면 */
export const FILL_DROP = 1.0;

export type P1Status = 'estimated' | 'hold' | 'pending' | 'none' | (string & {});

export interface P1State {
  status: P1Status;
  code?: string | null;
  reason: string | null;
  fill: number | null;
  front?: number | null;
  frontC?: number | null;
  bandT?: number | null;
  P: Record<string, number | null>;
  bP: Record<string, number | null>;
  ms?: number;
  ver?: string;
  hw?: { hidden_pressure_MPa?: number; front_temperature_C?: number } | null;
  p240?: number | null;
  p480?: number | null;
  p960?: number | null;
}

/** 화면이 쓰는 냉각 상태(냉각 PINN 추정이면 P50, 아니면 해석식 v0) */
export interface CoolState {
  src: 'pinn' | 'analytic';
  ver?: string;
  t_open: number;
  t_eject: number;
  margin: number;
  judge: string;
  need_cool: number;
  cool: number;
  hold: number;
  Tc: number;
  Tavg: number;
  solid: number;
  t_gate: number;
  prof: number[];
  inp: CoolingInputs;
}

export type FlagLevel = 'info' | 'warn' | 'alarm';
export interface Flag {
  level: FlagLevel;
  text: string;
  src?: 'p1' | 'cool';
  warn?: boolean;
}

export interface WeightInfo {
  pred: number | null;
  base: number | null;
  tol: number;
  src: string;
}

export interface RecordEvent {
  at: number;
  where: string;
  note?: string;
}

export interface ShotRecord {
  /** 제품 ID(화면용) P{호기}-{MMDD}-{Shot 카운터 끝 5자리} */
  id: string;
  /** Shot uid(서버) */
  uid: string;
  machine: string;
  no: number;
  shot: number;
  /** 합성 시각 ISO */
  t: string;
  pc: string;
  live: boolean;
  /** 재생 위치 */
  pos?: { k: number; n: number; loop: number };
  receivedAt: number;
  obs: {
    cycle?: number; fillT?: number; vp?: number; sp3?: number; pmax?: number; cushion?: number; nozzle?: number;
    water?: number; melt?: number; surf?: number; hp1?: number; cool?: number;
  };
  set: { vp?: number; sp3?: number };
  p1: P1State;
  ref: number | null;
  geo: Geometry | null;
  mes: MesResult | null;
  truth: Truth | null;
  /** 해석식 v0(비교용) */
  th0: CoolingAnalytic | null;
  /** 냉각 PINN v0 결과 원본 */
  thp: CoolingPinn | null;
  /** 화면용 냉각 상태 */
  th: CoolState | null;
  cands: Candidate[] | null;
  weight: WeightInfo;
  flags: Flag[];
  sig: string;
  events: RecordEvent[];
}

export interface BuildContext {
  live: boolean;
  /** 품목 → 충전 기준 % */
  ref: Record<string, number | null>;
  /** 품목 → 중량 기준 kg */
  wref: Record<string, number | null>;
  products: Record<string, { weight_kg: number }>;
  okBand: number;
  geometry: Geometry | null;
  cands: Candidate[] | null;
}

const two = (n: number) => String(n).padStart(2, '0');

export function productId(m: MachineDef, row: ShotRow): string {
  const d = new Date(row.t);
  const mmdd = Number.isNaN(d.getTime()) ? '0000' : `${two(d.getMonth() + 1)}${two(d.getDate())}`;
  return `P${m.no}-${mmdd}-${String(row.c % 100000).padStart(5, '0')}`;
}

export const rowSig = (x: ShotRow, hasCands: boolean): string =>
  `${x.p1?.s || '-'}|${x.p1?.fill ?? ''}|${x.mes?.j || '-'}|${x.th?.margin ?? ''}|${x.thp?.s || '-'}|${x.thp?.O3?.margin?.[1] ?? ''}|${hasCands ? 'c' : ''}`;

const nearKey = (P: Record<string, unknown> | undefined, mm: number): string | null => {
  let b: string | null = null;
  for (const k of Object.keys(P || {})) if (b == null || Math.abs(+k - mm) < Math.abs(+b - mm)) b = k;
  return b != null && Math.abs(+b - mm) < 15 ? b : null;
};

/** 냉각 PINN 결과 → 화면용 냉각 상태(P50) */
export function thNorm(p: CoolingPinn, v0: CoolingAnalytic | null): CoolState | null {
  const O3 = p.O3, op = p.open || {};
  if (!O3?.t || !O3.margin) return null;
  return {
    src: 'pinn', ver: p.v, t_open: p.t_open, t_eject: O3.t[1], margin: O3.margin[1], judge: O3.judge || '—',
    need_cool: O3.need_cool?.[1] ?? NaN, cool: p.cool, hold: p.hold,
    Tc: op.Tc?.[1] ?? NaN, Tavg: op.Ta?.[1] ?? NaN, solid: op.solid?.[1] ?? NaN, t_gate: p.O4?.t?.[1] ?? NaN, prof: op.prof || [],
    inp: { ...p.inp, criterion: O3.crit || '단면 평균', alpha: v0?.inp?.alpha },
  };
}

function analyticState(th: CoolingAnalytic): CoolState {
  return {
    src: 'analytic', t_open: th.t_open, t_eject: th.t_eject, margin: th.margin, judge: th.judge, need_cool: th.need_cool,
    cool: th.cool, hold: th.hold, Tc: th.Tc, Tavg: th.Tavg, solid: th.solid, t_gate: th.t_gate, prof: th.prof, inp: th.inp,
  };
}

/** 그래프 · 온도장은 실시간 공급에서 최근 몇 Shot만 실리므로, 다시 받은 줄에 없으면 앞서 받은 값을 지킴 */
function keepGraphs(next: CoolingPinn | null | undefined, prev: CoolingPinn | null): CoolingPinn | null {
  if (!next) return null;
  if (next.t || !prev?.t) return next;
  return { ...next, t: prev.t, t_end: prev.t_end, i_open: prev.i_open, Tc: prev.Tc, Ta: prev.Ta, Z: prev.Z, cmp: { ...prev.cmp, ...next.cmp, v0_Tc: prev.cmp?.v0_Tc, v0_Ta: prev.cmp?.v0_Ta } };
}

export function buildRecord(m: MachineDef, x: ShotRow, ctx: BuildContext, prev?: ShotRecord): ShotRecord {
  const o = x.o || {};
  const p = x.p1;
  let p1: P1State;
  if (!p) {
    p1 = ctx.live
      ? { status: 'pending', reason: 'P1 계산 대기 · Edge 워커는 가장 최근 Shot부터 계산(중간 Shot은 건너뛸 수 있음)', fill: null, P: {}, bP: {} }
      : { status: 'none', reason: 'P1 계산 안 함(재생 자료에 P1 결과 없음)', fill: null, P: {}, bP: {} };
  } else {
    const P = (p.P || {}) as Record<string, number | null>;
    const k2 = nearKey(P, 240), k4 = nearKey(P, 480), k9 = nearKey(P, 960);
    p1 = {
      status: p.s, code: p.r, reason: p.s === 'estimated' ? null : holdKo(p.r),
      fill: p.s === 'estimated' && p.fill != null ? p.fill * 100 : null,
      front: p.front, frontC: p.T, bandT: p.bT, P, bP: (p.bP || {}) as Record<string, number | null>, ms: p.ms, ver: p.v, hw: p.hw,
      p240: k2 ? P[k2] : null, p480: k4 ? P[k4] : null, p960: k9 ? P[k9] : null,
    };
  }
  const ref = ctx.ref[x.pc] ?? null;
  const th0 = x.th || null;
  const thp = keepGraphs(x.thp, prev?.thp ?? null);
  const th = thp?.s === 'estimated' && thp.O3?.t ? thNorm(thp, th0) : th0 ? analyticState(th0) : null;

  const spec = ctx.products[x.pc]?.weight_kg;
  const pw = ctx.wref[x.pc] ?? spec ?? null;
  const wv = x.mes?.w ?? o.pw ?? null;
  const weight: WeightInfo = {
    pred: wv, base: pw ?? wv, tol: ctx.okBand ?? 0.15,
    src: `${x.mes?.w != null ? 'MES 저울' : '사출기 계량(MES 저울 없음)'} · 기준 = 품목 중앙값${spec != null ? `(품목 기준값 ${spec})` : ''}`,
  };

  const flags: Flag[] = [];
  if (p1.status === 'pending') flags.push({ level: 'info', text: 'P1 계산 대기' });
  else if (p1.status !== 'estimated') flags.push({ level: 'info', text: `P1 ${p1.status === 'hold' ? '보류' : '없음'} · ${p1.reason} · 추천 멈춤` });
  else if (ref != null && p1.fill != null && p1.fill < ref - FILL_DROP)
    flags.push({ level: 'info', src: 'p1', warn: true, text: `(이전 충전 모델) P1 V/P 충전 ${p1.fill.toFixed(1)}% · 품목 기준 ${ref.toFixed(1)}%보다 ${(ref - p1.fill).toFixed(1)}%p 낮음` });
  if (th && th.judge && th.judge !== '여유')
    flags.push({
      level: 'warn', src: 'cool',
      text: `냉각 여유 ${th.margin >= 0 ? '+' : ''}${th.margin.toFixed(1)} s(${th.judge}) · 취출 가능 ${th.t_eject.toFixed(1)} s / 형개 ${th.t_open.toFixed(1)} s → 냉각 타이머 확인(${th.src === 'pinn' ? '냉각 PINN v0 시험판' : '냉각 대체 계산 v0'} · 참고)`,
    });
  if (x.mes && x.mes.j && x.mes.j !== 'OK')
    flags.push({ level: 'alarm', text: `MES 검사 불합격 · ${x.mes.code_ko || x.mes.code || x.mes.j}${x.mes.w != null ? ` · 중량 ${x.mes.w.toFixed(2)} kg` : ''}` });
  else if (wv != null && pw != null && Math.abs(wv - pw) > weight.tol)
    flags.push({ level: 'alarm', text: `중량 ${wv.toFixed(2)} kg · 기준 ${pw.toFixed(2)}±${weight.tol} 벗어남(${weight.src})` });

  return {
    id: prev?.id ?? productId(m, x),
    uid: x.id, machine: m.id, no: m.no, shot: x.c, t: x.t, pc: x.pc, live: ctx.live, pos: prev?.pos,
    receivedAt: prev?.receivedAt ?? Date.now(),
    obs: { cycle: o.cycle, fillT: o.fill, vp: o.vp, sp3: o.sp3, pmax: o.pmax, cushion: o.cushion, nozzle: o.nozzle, water: o.water, melt: o.melt, surf: o.surf, hp1: o.hp1, cool: o.cool },
    set: { vp: o.vp, sp3: o.sp3 },
    p1, ref, geo: ctx.geometry, mes: x.mes || null, truth: x.tr || null, th0, thp, th,
    cands: ctx.cands, weight, flags, sig: rowSig(x, !!ctx.cands?.length), events: prev?.events ?? [],
  };
}

/** 기록의 P1 수준(이전 충전 모델 판정) */
export function p1Level(rec: ShotRecord | undefined): 'ok' | 'warn' | 'hold' | 'wait' | 'off' {
  if (!rec) return 'off';
  if (rec.p1.status === 'pending') return 'wait';
  if (rec.p1.status !== 'estimated') return 'hold';
  return rec.flags.some((f) => f.src === 'p1' && f.warn) ? 'warn' : 'ok';
}

/** 냉각 기준 판정: 여유 → ok, 빠듯·부족 → warn, 값 없음 → hold */
export function coolLevel(rec: ShotRecord | undefined): 'ok' | 'warn' | 'hold' {
  const th = rec?.th;
  if (!th) return 'hold';
  return th.judge === '여유' ? 'ok' : th.judge ? 'warn' : 'hold';
}

/** 판단할 수 있는 Shot(냉각 값이 있거나 P1 결과가 나옴) */
export const isReady = (r: ShotRecord | undefined): boolean => !!r && (!!r.th || !!r.thp || (r.p1.status !== 'pending'));
