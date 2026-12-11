// control-feed 응답 타입 — GET /api/pinn/synth/control-feed?last=30 (03_코드/pilam-platform api/synth_api.py)
// 형식은 서버가 정한 그대로 옮긴다(이름을 바꾸지 않음). 화면은 이 타입에만 기대고, 화면용 정리는 src/lib/domain/records.ts 에서 한다.
// 실제 값: 05_API표본/control-feed_표본_20261126.json · 재생 자료: 01_화면/replay_l0.js (rows[] 와 같은 Shot 한 줄 형식)

/** 설비 키. 지금은 10호기·7호기 두 대, 늘어나면 문자열 그대로 들어온다. */
export type MachineKey = 'SSD-MC10' | 'SSD-MC07' | (string & {});

/** 신뢰 범위 [P5, P50, P95] */
export type Triple = [number, number, number];

export interface FeedMeta {
  spec_version?: string;
  engine?: string;
  note?: string;
  source?: string;
  exported_at?: string;
}

export interface ProductSpec {
  weight_kg: number;
  mold_no: number;
}

export interface Geometry {
  /** 유로 길이 mm */
  L: number;
  /** 캐비티 압력 센서 위치 mm */
  sensors: Array<number | null>;
}

/** Shot 관측 요약(사출기·추가 센서) */
export interface Observation {
  cycle?: number;
  fill?: number;
  vp?: number;
  sp3?: number;
  pmax?: number;
  cushion?: number;
  nozzle?: number;
  water?: number;
  melt?: number;
  surf?: number;
  hp1?: number;
  ht1?: number;
  pw?: number;
  cool?: number;
}

/** 이전 충전 모델 P1 결과 */
export interface P1Result {
  /** estimated | hold | … */
  s: string;
  r: string | null;
  fill: number | null;
  front?: number | null;
  T?: number | null;
  heat?: unknown;
  /** 위치(mm) → V/P 시점 압력 MPa */
  P?: Record<string, number | null>;
  bP?: Record<string, number | null>;
  bT?: number | null;
  hw?: { hidden_pressure_MPa?: number; front_temperature_C?: number } | null;
  ms?: number;
  v?: string;
  q?: { short?: number; flash?: number; defect?: number };
}

/** MES 검사(중량·비전·종합) */
export interface MesResult {
  w?: number | null;
  wj?: string;
  vj?: string;
  j?: string;
  code?: string;
  code_ko?: string;
}

/** 합성 세계 정답(현장에서는 알 수 없음) */
export interface Truth {
  fill?: number;
  final?: number;
  T?: number;
  P?: Record<string, number>;
  w?: number;
  short?: boolean;
  melt?: number;
  wall?: number;
  gf?: number;
}

export interface CoolingInputs {
  Ti: number;
  Tw: number;
  h: number;
  alpha?: number;
  T_eject: number;
  T_noflow: number;
  criterion?: string;
}

/** 냉각 해석 계산 v0 (synth/cooling.py, 비교용) */
export interface CoolingAnalytic {
  model: string;
  t_open: number;
  Tc: number;
  Tavg: number;
  prof: number[];
  t_eject: number;
  margin: number;
  /** 여유 | 빠듯 | 부족 */
  judge: string;
  t_gate: number;
  hold: number;
  cool: number;
  solid: number;
  need_cool: number;
  inp: CoolingInputs;
}

export interface PinnOutputBase {
  /** estimated | unsupported | hold */
  s: string;
  r?: string;
  what?: string;
}

/** O3 취출 가능 시각 */
export interface PinnO3 extends PinnOutputBase {
  t?: Triple;
  t_center?: Triple;
  margin?: Triple;
  judge?: string;
  crit?: string;
  T_eject?: number;
  need_cool?: Triple;
}

/** O4 게이트 고화 시각 */
export interface PinnO4 extends PinnOutputBase {
  t?: Triple;
  crit?: string;
  t_avg?: Triple;
  T_noflow?: number;
  gate_frac?: number;
}

/** 냉각 PINN v0 세부6 시험판 (synth/cooling_pinn.py) */
export interface CoolingPinn {
  model: string;
  label: string;
  v: string;
  sha?: string;
  /** estimated | hold */
  s: string;
  r?: string;
  /** prior = 미보정 */
  calib?: string;
  n?: number;
  t_open: number;
  hold: number;
  cool: number;
  /** 시간축(그래프는 설비별 최근 몇 Shot만 실림) */
  t?: number[];
  t_end?: number;
  i_open?: number;
  /** [P5[], P50[], P95[]] 중심 온도 */
  Tc?: [number[], number[], number[]];
  /** [P5[], P50[], P95[]] 단면 평균 온도 */
  Ta?: [number[], number[], number[]];
  /** 시간 × 두께 온도장(중앙 표본) */
  Z?: number[][];
  open?: { Tc?: Triple; Ta?: Triple; solid?: Triple; prof?: number[] };
  O1?: PinnOutputBase;
  O2?: PinnOutputBase;
  O3?: PinnO3;
  O4?: PinnO4;
  O5?: PinnOutputBase;
  O6?: PinnOutputBase;
  O7?: PinnOutputBase;
  coef?: Record<string, Triple>;
  inp: CoolingInputs;
  cmp?: { dTc?: number; dTa?: number; dt_eject?: number; dt_gate?: number; v0_Tc?: number[]; v0_Ta?: number[] };
  ms?: number;
}

/** Shot 한 줄 */
export interface ShotRow {
  /** Shot uid */
  id: string;
  /** 합성 시각 ISO(초까지) */
  t: string;
  /** Shot 카운터 */
  c: number;
  /** 품목 코드 */
  pc: string;
  idle: boolean;
  o: Observation;
  p1: P1Result | null;
  mes?: MesResult | null;
  tr?: Truth | null;
  th?: CoolingAnalytic | null;
  thp?: CoolingPinn | null;
}

/** 다음 Shot 조건 후보(플랫폼, 이전 충전 모델 기준) */
export interface Candidate {
  id: string;
  uid: string;
  title: string;
  label: string;
  unit: string;
  d?: number;
  from: number;
  to: number;
  lo?: number;
  hi?: number;
  inRange: boolean;
  effect?: string;
  basis?: string;
  unc?: string;
  /** proposed | applied | approved | pending_approval | rejected | held | site_check | stopped */
  status: string;
  has_dummy?: boolean;
  eval_status?: string;
  adoptable: boolean;
  target_after_shot?: string;
  guard_result?: string;
  p1_candidate?: {
    candidate_uid?: string;
    status?: string;
    hidden_states?: { fill_fraction_vp?: number; t_vp_s?: number; [k: string]: unknown };
    [k: string]: unknown;
  };
}

/** 서버 승인 요청 기록 */
export interface FlowRequest {
  id: string;
  approval_id: string;
  candidate_uid: string;
  machine: string;
  cand: string;
  title: string;
  label: string;
  from: number;
  to: number;
  unit: string;
  d?: number;
  lo: number;
  hi: number;
  effect?: string;
  basis?: string;
  unc?: string;
  memo?: string;
  reason?: string | null;
  /** HH:MM */
  t: string;
  decidedAt?: string;
  day?: string;
  shot?: string;
  /** requested | site | approved | rejected | held | applied */
  status: string;
}

/** 서버 조치 기록 */
export interface FlowLog {
  t: string;
  kind: string;
  text: string;
  shot?: string;
  day?: string;
  machine?: string;
  source?: string;
  op_origin?: string;
}

export interface FlowState {
  requests: FlowRequest[];
  logs: FlowLog[];
  /** 후보 키(`${shot uid}:${후보 id}`) → 처리 상태 */
  cand?: Record<string, { st: string; t: string; reason: string | null }>;
}

export interface MachineFeed {
  geometry: Geometry | null;
  /** 품목 → 기준(충전 %, 중량 kg) */
  refs: Record<string, { fill?: number; w?: number }>;
  /** 오래된 것 → 최신 순 */
  rows: ShotRow[];
  weighing: boolean;
  /** Shot uid → 후보 목록 */
  cands: Record<string, Candidate[]>;
  flow: FlowState | null;
}

export interface ControlFeed {
  available: boolean;
  now: string;
  env_label: string;
  meta: FeedMeta;
  products: Record<string, ProductSpec>;
  ok_band_kg: number;
  machines: Partial<Record<MachineKey, MachineFeed>>;
}

/** 재생 자료 window.__PILAM_REPLAY (01_화면/replay_l0.js) */
export interface ReplayMachine {
  geometry: Geometry | null;
  weighing: boolean;
  n: number;
  n_p1?: number;
  shots: ShotRow[];
}

export interface ReplayData {
  meta: FeedMeta;
  products: Record<string, ProductSpec>;
  ok_band_kg: number;
  machines: Partial<Record<MachineKey, ReplayMachine>>;
}

/** 이 Next 서버의 /api/status 응답 */
export interface ServiceStatus {
  feed: 'up' | 'down' | 'not-synth';
  agent: 'up' | 'down';
  agentModel?: string;
  apiBase: string;
  agentBase: string;
  replay: boolean;
}

/** POST /api/pinn/candidates/{uid}/request 응답(쓰는 값만) */
export interface RequestResponse {
  approval_id?: string;
  [k: string]: unknown;
}

/** POST /api/pinn/candidates/{uid}/adopt 응답(쓰는 값만) */
export interface AdoptResponse {
  command_id?: string;
  [k: string]: unknown;
}

/** 에이전트 연결 서버 POST /ask 응답 */
export interface AgentAnswer {
  answer?: string;
  model?: string;
  ms?: number;
  notes?: string[];
  n_facts?: number;
  guard?: string;
  error?: string;
}
