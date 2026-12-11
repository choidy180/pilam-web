import { getFeed, getReplay, getStatus, postPinn } from '@/lib/feed/client';
import type { AdoptResponse, Candidate, ControlFeed, FeedMeta, FlowState, Geometry, MachineKey, ReplayData, RequestResponse, ServiceStatus, ShotRow } from '@/lib/feed/types';
import { fx, median } from '@/lib/format';
import { decide, activityText, type LamKind } from './flow';
import { FEED_MACHINES, MACHINES, PINN_MACHINE, machineById, type MachineDef } from './machines';
import { ModelsState, type Counts } from './models';
import type { AlertType } from './playbook';
import { buildRecord, isReady, type Flag, type ShotRecord } from './records';
import { AgentChat } from './agent';

// 화면 상태 엔진 — 원본 live.js 에서 3D 공장 시뮬레이션을 뺀 나머지(Shot 기록 · 알림 · 승인 · 조치 이력 · 에이전트 활동)를 옮김.
// 실시간: control-feed 를 3초마다 받아 새 Shot 을 붙이고, 이미 붙인 Shot 은 P1 · MES 가 도착하면 다시 채움.
// 재생: 재생 자료(replay_l0.js)의 Shot 을 차례로 붙임(끝나면 처음부터). 플랫폼 서버가 없으면 이쪽으로 시작.

export type Mode = 'starting' | 'live' | 'replay' | 'error';

export interface ConnState {
  mode: Mode;
  forced: 'live' | 'replay' | null;
  status: ServiceStatus | null;
  feedOk: boolean;
  feedNow?: string;
  failCount: number;
  lastError?: string;
  envLabel: string;
  meta: FeedMeta;
  paused: boolean;
  speed: 1 | 3;
  /** 재생 중인데 실시간 서버가 살아남 */
  liveAvailable: boolean;
}

export interface Alert {
  id: number;
  key: string;
  type: AlertType;
  level: 'warn' | 'alarm';
  title: string;
  text: string;
  target?: string;
  eq: string;
  productOnly?: boolean;
  at: number;
  until: number;
  done: boolean;
  ack?: { who: string; at: number };
  steps: boolean[];
  log: Array<{ at: number; text: string }>;
  closed?: string;
  closedBy?: 'user' | 'auto';
  closedAt?: number;
}

export type RequestStatus = 'requested' | 'field' | 'approved' | 'rejected' | (string & {});

export interface ApprovalRequest {
  id: number;
  approval_id?: string;
  uid?: string;
  cand: string;
  key: string;
  label: string;
  title: string;
  unit: string;
  d: number;
  from: number;
  to: number;
  range: [number, number];
  inside: boolean;
  exp: { fill: number | null; note: string; base?: number | null };
  /** 기준 Shot 제품 ID */
  shot?: string | null;
  memo?: string;
  who: string;
  at: number;
  /** 서버 기록 시각(HH:MM) */
  hm?: string;
  /** 서버 기록 날짜(YYYY-MM-DD) — 서버에서 온 요청만 */
  day?: string;
  status: RequestStatus;
  decided?: { who: string; at: number; reason?: string | null };
  field?: { who: string; at: number; reason?: string };
  demo?: boolean;
}

export interface ActionLog {
  at: number;
  hm?: string;
  who: string;
  text: string;
  machine: string;
  srv?: boolean;
}

export interface Activity {
  at: number;
  mid: string;
  no: number;
  shot: number;
  id: string;
  kind: LamKind;
  text: string;
}

/** 설비 작업 화면이 쓰는 후보(실시간 = 플랫폼 후보, 재생 = 화면 시연 후보) */
export interface UiCandidate {
  id: string;
  uid?: string;
  key: string;
  label: string;
  title: string;
  unit: string;
  d: number;
  from: number;
  to: number;
  range: [number, number];
  inside: boolean;
  adoptable: boolean;
  srv?: string;
  exp: { fill: number | null; note: string };
}

export interface UiContext {
  view: string;
  workMid?: string;
  workShot?: string;
  reqId?: number;
  alertId?: number;
  productId?: string;
}

interface MachineState {
  ref: Record<string, number | null>;
  wref: Record<string, number | null>;
  geometry: Geometry | null;
  cands: Record<string, Candidate[]>;
  weighing: boolean;
  replay?: { shots: ShotRow[]; i: number };
  cap: number;
  loaded: boolean;
}

const MAX_PER_MACHINE = 300;
const PRELOAD = 30;
const ALERT_TTL = 90_000;
const REPLAY_STEP_MS = 6000;
const LIVE_POLL_MS = 3000;
const DEMO_PERIOD = 300_000;

const SRV_ST: Record<string, RequestStatus> = { requested: 'requested', site: 'field', approved: 'approved', rejected: 'rejected', held: 'rejected', applied: 'approved' };

export class PilamEngine {
  version = 0;
  private listeners = new Set<() => void>();
  private token = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private house: ReturnType<typeof setInterval> | null = null;
  private statusAt = 0;
  private nextDemoAt = 0;
  private seenLog = new Set<string>();
  private seenHead: Record<string, string> = {};

  conn: ConnState = this.freshConn(null);
  records: Record<string, ShotRecord> = {};
  byMachine: Record<string, string[]> = {};
  uidMap: Record<string, string> = {};
  shotCount: Record<string, number> = {};
  mstate: Record<string, MachineState> = {};
  products: Record<string, { weight_kg: number; mold_no?: number }> = {};
  okBand = 0.15;
  alerts: Alert[] = [];
  private alertSeq = 0;
  pinn = {
    set: { vp: 20.0, sp3: 91.0 } as { vp: number; sp3: number },
    range: { vp: [17.0, 23.0], sp3: [81.9, 100.1] } as Record<'vp' | 'sp3', [number, number]>,
    requests: [] as ApprovalRequest[],
    log: [] as ActionLog[],
    reqSeq: 0,
  };
  activity: Activity[] = [];
  models = new ModelsState();
  agent = new AgentChat(this);
  ui: UiContext = { view: 'overview' };
  agentOpen = false;

  // ── 구독 ──
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  emit() { this.version++; this.listeners.forEach((f) => f()); }

  private freshConn(forced: 'live' | 'replay' | null): ConnState {
    return { mode: 'starting', forced, status: null, feedOk: false, failCount: 0, envLabel: '합성 DB(L0)', meta: {}, paused: false, speed: 1, liveAvailable: false };
  }

  private reset(forced: 'live' | 'replay' | null) {
    this.conn = this.freshConn(forced);
    this.records = {}; this.byMachine = {}; this.uidMap = {}; this.shotCount = {}; this.mstate = {};
    this.alerts = []; this.alertSeq = 0; this.activity = []; this.seenHead = {}; this.seenLog = new Set();
    this.pinn = { set: { vp: 20.0, sp3: 91.0 }, range: { vp: [17.0, 23.0], sp3: [81.9, 100.1] }, requests: [], log: [], reqSeq: 0 };
    for (const m of MACHINES) { this.byMachine[m.id] = []; this.shotCount[m.id] = 0; }
    for (const m of FEED_MACHINES) this.mstate[m.id] = { ref: {}, wref: {}, geometry: null, cands: {}, weighing: false, cap: MAX_PER_MACHINE, loaded: false };
  }

  // ── 시작 · 멈춤 ──
  async start(forced: 'live' | 'replay' | null = null) {
    this.stop();
    const token = ++this.token;
    this.reset(forced);
    this.emit();
    const status = await getStatus().catch(() => null);
    if (token !== this.token) return;
    this.conn.status = status;
    this.statusAt = Date.now();
    const want = forced ?? (status?.feed === 'up' ? 'live' : 'replay');
    if (want === 'live') { this.conn.mode = 'live'; this.emit(); void this.pollLive(token); }
    else await this.startReplay(token);
    if (token !== this.token) return;
    this.house = setInterval(() => this.housekeeping(token), 1000);
  }

  stop() {
    this.token++;
    if (this.timer) clearTimeout(this.timer);
    if (this.house) clearInterval(this.house);
    this.timer = null; this.house = null;
  }

  switchMode(mode: 'live' | 'replay') { void this.start(mode); }

  /** 플랫폼 API · 에이전트 연결 서버 상태 다시 확인 */
  async refreshStatus() {
    const s = await getStatus().catch(() => null);
    if (!s) return;
    this.conn.status = s;
    this.statusAt = Date.now();
    this.conn.liveAvailable = this.conn.mode === 'replay' && s.feed === 'up';
    this.emit();
  }

  setPaused(p: boolean) { this.conn.paused = p; this.emit(); }
  setSpeed(s: 1 | 3) {
    this.conn.speed = s;
    if (this.conn.mode === 'replay' && !this.conn.paused) { if (this.timer) clearTimeout(this.timer); this.scheduleReplay(this.token); }
    this.emit();
  }
  setUi(p: Partial<UiContext>) { this.ui = { ...this.ui, ...p }; }
  setAgentOpen(on: boolean) { this.agentOpen = on; if (on) this.agent.greet(); this.emit(); }

  // ── 실시간 ──
  private async pollLive(token: number) {
    // 연결이 끊긴 뒤에는 control-feed 를 바로 다시 부르지 않고 상태 확인(항상 200)으로 살아났는지 먼저 봄 → 끊긴 동안 502 가 쌓이지 않음
    if (this.conn.failCount > 0) {
      const s = await getStatus().catch(() => null);
      if (token !== this.token) return;
      if (s) this.conn.status = s;
      if (s?.feed !== 'up') {
        this.conn.failCount++;
        this.conn.lastError = '플랫폼 API 꺼짐 · 다시 확인 중';
        this.emit();
        this.timer = setTimeout(() => void this.pollLive(token), LIVE_POLL_MS * 2);
        return;
      }
    }
    try {
      const d = await getFeed(30);
      if (token !== this.token) return;
      if (d.available) {
        this.feedUpdate(d);
        this.conn.feedOk = true; this.conn.feedNow = d.now; this.conn.failCount = 0; this.conn.lastError = undefined;
      } else { this.conn.feedOk = false; this.conn.lastError = '서버가 합성 DB 아님'; }
    } catch {
      if (token !== this.token) return;
      this.conn.feedOk = false; this.conn.failCount++; this.conn.lastError = '연결 끊김 · 다시 시도 중';
    }
    this.emit();
    this.timer = setTimeout(() => void this.pollLive(token), LIVE_POLL_MS);
  }

  feedUpdate(d: ControlFeed) {
    if (d.products) Object.assign(this.products, d.products);
    if (d.ok_band_kg) this.okBand = d.ok_band_kg;
    this.conn.meta = { ...this.conn.meta, ...(d.meta || {}) };
    if (d.env_label) this.conn.envLabel = d.env_label;
    for (const m of FEED_MACHINES) {
      const md = d.machines?.[m.feedKey as MachineKey];
      const ms = this.mstate[m.id];
      if (!md || !ms) continue;
      ms.geometry = md.geometry || ms.geometry;
      ms.weighing = md.weighing;
      for (const [pc, v] of Object.entries(md.refs || {})) { if (v.fill != null) ms.ref[pc] = v.fill; if (v.w != null) ms.wref[pc] = v.w; }
      ms.cands = md.cands || {};
      const rows = md.rows || [];
      const first = !ms.loaded;
      ms.loaded = true;
      rows.forEach((x, i) => {
        const pid = this.uidMap[x.id];
        const cands = ms.cands[x.id] || null;
        if (pid) {
          const rec = this.records[pid];
          if (!rec) return;
          const next = buildRecord(m, x, this.ctx(m, true, cands), rec);
          if (next.sig !== rec.sig) this.updateRecord(m, rec, next);
        } else {
          const rec = buildRecord(m, x, this.ctx(m, true, cands));
          this.addRecord(m, rec, !first || i === rows.length - 1);
        }
      });
      if (md.flow) this.syncFlow(m, md.flow);
    }
    this.flowTick();
  }

  private ctx(m: MachineDef, live: boolean, cands: Candidate[] | null) {
    const ms = this.mstate[m.id];
    return { live, ref: ms.ref, wref: ms.wref, products: this.products, okBand: this.okBand, geometry: ms.geometry, cands };
  }

  // ── 재생 ──
  private async startReplay(token: number) {
    let data: ReplayData;
    try { data = await getReplay(); }
    catch (e) {
      if (token !== this.token) return;
      this.conn.mode = 'error';
      this.conn.lastError = e instanceof Error ? e.message : String(e);
      this.emit();
      return;
    }
    if (token !== this.token) return;
    this.conn.mode = 'replay';
    this.conn.meta = { ...data.meta, source: data.meta?.source };
    this.products = { ...data.products };
    this.okBand = data.ok_band_kg ?? 0.15;
    for (const m of FEED_MACHINES) {
      const rm = data.machines?.[m.feedKey as MachineKey];
      const ms = this.mstate[m.id];
      if (!rm?.shots?.length || !ms) continue;
      const ref: Record<string, number[]> = {}, wr: Record<string, number[]> = {};
      for (const x of rm.shots) {
        if (x.p1?.s === 'estimated' && x.p1.fill != null) (ref[x.pc] ||= []).push(x.p1.fill * 100);
        const w = x.mes?.w ?? x.o?.pw;
        if (w != null && !x.idle) (wr[x.pc] ||= []).push(w);
      }
      ms.ref = Object.fromEntries(Object.entries(ref).map(([k, v]) => [k, median(v)]));
      ms.wref = Object.fromEntries(Object.entries(wr).map(([k, v]) => [k, median(v)]));
      ms.geometry = rm.geometry;
      ms.weighing = rm.weighing;
      ms.replay = { shots: rm.shots, i: 0 };
      ms.cap = Math.max(10, Math.min(MAX_PER_MACHINE, rm.shots.length - 1));
      ms.loaded = true;
    }
    for (let k = 0; k < PRELOAD; k++) this.stepReplay(k === PRELOAD - 1);
    this.nextDemoAt = Date.now() + 20_000;
    this.flowTick();
    this.emit();
    this.scheduleReplay(token);
  }

  private scheduleReplay(token: number) {
    this.timer = setTimeout(() => {
      if (token !== this.token) return;
      if (!this.conn.paused) { this.stepReplay(true); this.flowTick(); this.emit(); }
      this.scheduleReplay(token);
    }, REPLAY_STEP_MS / this.conn.speed);
  }

  /** 재생 한 걸음: 데이터가 있는 호기마다 다음 Shot 하나 */
  stepReplay(raise = true) {
    for (const m of FEED_MACHINES) {
      const ms = this.mstate[m.id];
      const R = ms?.replay;
      if (!R) continue;
      const n = R.shots.length, k = R.i % n, x = R.shots[k];
      const loop = Math.floor(R.i / n);
      R.i++;
      const rec = buildRecord(m, x, this.ctx(m, false, null));
      rec.pos = { k, n, loop };
      this.addRecord(m, rec, raise);
    }
  }

  // ── 기록 ──
  private addRecord(m: MachineDef, rec: ShotRecord, raise: boolean) {
    this.records[rec.id] = rec;
    this.uidMap[rec.uid] = rec.id;
    const list = (this.byMachine[m.id] ||= []);
    list.unshift(rec.id);
    this.shotCount[m.id] = (this.shotCount[m.id] || 0) + 1;
    const cap = this.mstate[m.id]?.cap ?? MAX_PER_MACHINE;
    while (list.length > cap) {
      const old = list.pop()!;
      const r = this.records[old];
      if (r && this.uidMap[r.uid] === old) delete this.uidMap[r.uid];
      delete this.records[old];
    }
    rec.events.push({ at: rec.receivedAt, where: `${m.no}호기 사출`, note: `Shot #${rec.shot} · 합성 시각 ${rec.t.replace('T', ' ')}` });
    rec.events.push({ at: rec.receivedAt, where: '냉각 계산', note: this.coolNote(rec) });
    if (m.id === PINN_MACHINE) this.trackSet(rec);
    if (raise) for (const f of rec.flags) if (f.level !== 'info') this.raiseFlag(m, rec.id, f);
  }

  /** 실시간 갱신(P1 결과 · MES 판정이 뒤에 도착): 새로 생긴 표시만 알림 */
  private updateRecord(m: MachineDef, rec: ShotRecord, next: ShotRecord) {
    const old = new Set(rec.flags.map((f) => f.level + f.text));
    Object.assign(rec, next, { events: rec.events, receivedAt: rec.receivedAt, id: rec.id });
    for (const f of rec.flags) if (f.level !== 'info' && !old.has(f.level + f.text)) this.raiseFlag(m, rec.id, f);
    rec.events.push({ at: Date.now(), where: `${m.no}호기 갱신`, note: `${this.coolNote(rec)}${rec.mes ? ` · MES ${rec.mes.j}` : ''}` });
  }

  private coolNote(rec: ShotRecord) {
    const th = rec.th;
    return th ? `취출 가능 ${fx(th.t_eject)} s · 여유 ${th.margin >= 0 ? '+' : ''}${fx(th.margin)} s(${th.judge})` : '냉각 값 없음';
  }

  /** 10호기 설정값 · 허용 범위는 DB 조건을 따라감(허용 범위 = 현재 조건 ±15 %, 시연 기준) */
  private trackSet(rec: ShotRecord) {
    const { vp, sp3 } = rec.obs;
    if (vp == null || sp3 == null) return;
    const newest = this.byMachine[PINN_MACHINE][0] === rec.id;
    if (!newest) return;
    const changed = this.pinn.set.vp !== vp || this.pinn.set.sp3 !== sp3;
    this.pinn.set = { vp, sp3 };
    if (changed) this.pinn.range = { vp: [+(vp * 0.85).toFixed(1), +(vp * 1.15).toFixed(1)], sp3: [+(sp3 * 0.85).toFixed(1), +(sp3 * 1.15).toFixed(1)] };
  }

  // ── 알림 ──
  private raiseFlag(m: MachineDef, item: string, f: Flag) {
    const cool = f.src === 'cool', q = f.level === 'alarm';
    this.raise({
      key: cool ? `coolwarn-${m.id}` : q ? `${item}-alarm` : `p1warn-${m.id}`,
      type: q ? 'quality' : cool ? 'cool_warn' : 'p1_warn', level: q ? 'alarm' : 'warn', target: item, eq: m.id, productOnly: q,
      title: q ? `${m.no}호기 제품 품질 위험` : cool ? `${m.no}호기 냉각 주의` : `${m.no}호기 P1 주의`, text: `${item} · ${f.text}`,
    });
  }

  private raise(a: Omit<Alert, 'id' | 'at' | 'until' | 'done' | 'steps' | 'log'>) {
    if (this.alerts.some((x) => x.key === a.key && !x.done)) return;
    const now = Date.now();
    this.alerts.unshift({ ...a, id: ++this.alertSeq, at: now, until: now + ALERT_TTL, done: false, steps: [], log: [] });
    if (this.alerts.length > 40) this.alerts.length = 40;
  }

  private resolve(a: Alert, how: string, by: 'user' | 'auto' = 'user') {
    if (a.done) return;
    a.done = true; a.closed = how; a.closedBy = by; a.closedAt = Date.now();
    a.log.push({ at: Date.now(), text: how });
  }

  ackAlert(id: number, who: string) {
    const a = this.alerts.find((x) => x.id === id);
    if (!a || a.done || a.ack) return;
    a.ack = { who, at: Date.now() };
    a.log.push({ at: Date.now(), text: `조치 시작 · ${who}` });
    this.emit();
  }
  stepAlert(id: number, k: number, on: boolean) {
    const a = this.alerts.find((x) => x.id === id);
    if (!a || a.done) return;
    a.steps[k] = on;
    a.log.push({ at: Date.now(), text: `${k + 1}단계 ${on ? '완료' : '되돌림'}` });
    this.emit();
  }
  resolveAlert(id: number, how: string) {
    const a = this.alerts.find((x) => x.id === id);
    if (a) { this.resolve(a, how, 'user'); this.emit(); }
  }

  // ── 10호기 다음 Shot 조건: 허용 범위 안은 작업자 채택, 밖은 엔지니어 승인 요청 ──
  inRange(key: 'vp' | 'sp3', v: number) { const [lo, hi] = this.pinn.range[key]; return v >= lo - 1e-9 && v <= hi + 1e-9; }

  candidatesFor(rec: ShotRecord | undefined): UiCandidate[] {
    if (!rec || rec.machine !== PINN_MACHINE) return [];
    if (rec.live) {
      return (rec.cands || []).map((c) => {
        const f = c.p1_candidate?.hidden_states?.fill_fraction_vp;
        return {
          id: c.id, uid: c.uid, key: c.label, label: c.label, title: c.title, unit: c.unit, d: c.d ?? 1, from: c.from, to: c.to,
          range: [c.lo ?? Math.min(c.from, c.to), c.hi ?? Math.max(c.from, c.to)], inside: !!c.inRange, adoptable: !!c.adoptable, srv: c.status,
          exp: { fill: f != null ? f * 100 : null, note: c.effect || '' },
        };
      });
    }
    const s = this.pinn.set;
    const mk = (id: string, key: 'vp' | 'sp3', label: string, title: string, unit: string, to: number, note: string): UiCandidate => ({
      id, key, label, title, unit, d: 1, from: s[key], to, range: this.pinn.range[key], inside: this.inRange(key, to), adoptable: true,
      exp: { fill: null, note },
    });
    return [
      mk('A', 'vp', 'V/P 절환 위치', 'V/P 절환 위치 낮춤 (절환 늦춤 · 충전 늘림)', 'mm', +(s.vp - 1).toFixed(1), '유로 960 mm 압력 소폭 상승'),
      mk('B', 'sp3', '사출 3단 속도', '사출 3단 속도 높임', 'mm/s', +(s.sp3 * 1.12).toFixed(1), 'V/P 시각 단축 · 버(flash) 위험 확인 필요'),
    ];
  }

  private log(who: string, text: string, machine = PINN_MACHINE) {
    this.pinn.log.unshift({ at: Date.now(), who, text, machine });
    if (this.pinn.log.length > 80) this.pinn.log.length = 80;
  }

  private get isLive() { return this.conn.mode === 'live'; }

  adopt(c: UiCandidate, shotId: string | undefined, who = '현장 작업자') {
    if (this.isLive && c.uid) {
      postPinn<AdoptResponse>(`/api/pinn/candidates/${encodeURIComponent(c.uid)}/adopt`, { role: 'operator', memo: '' })
        .then((r) => this.log(who, `${c.label} ${c.from} → ${c.to} ${c.unit} · 채택 → Edge 적용 지시 ${r.command_id || ''}`))
        .catch((e: Error) => this.log(who, `채택 실패 · ${e.message}`))
        .finally(() => this.emit());
      this.log(who, `${c.label} ${fx(c.from, c.d)} → ${fx(c.to, c.d)} ${c.unit} · 채택 요청 보냄${shotId ? ` · 기준 ${shotId}` : ''}`);
    } else {
      if (c.key === 'vp' || c.key === 'sp3') this.pinn.set[c.key] = c.to;
      this.log(who, `${c.label} ${fx(c.from, c.d)} → ${fx(c.to, c.d)} ${c.unit} · 작업자 채택${shotId ? ` · 기준 ${shotId}` : ''} · 재생 자료라 다음 Shot 값은 바뀌지 않음`);
    }
    for (const a of this.alerts) if (!a.done && a.type === 'p1_warn' && a.eq === PINN_MACHINE) { a.ack ||= { who, at: Date.now() }; this.resolve(a, `조치 완료 · ${c.label} ${c.to} ${c.unit} 채택`); }
    this.emit();
  }

  keep(shotId: string | undefined, who = '현장 작업자') { this.log(who, `이번엔 유지${shotId ? ` · 기준 ${shotId}` : ''}`); this.emit(); }

  requestApproval(c: Omit<UiCandidate, 'adoptable'> & { adoptable?: boolean }, shotId: string | null | undefined, memo = '', who = '현장 작업자', demo = false): ApprovalRequest | null {
    if (this.pinn.requests.some((r) => (r.status === 'requested' || r.status === 'field') && r.key === c.key)) return null;
    const r: ApprovalRequest = {
      id: ++this.pinn.reqSeq, uid: c.uid, cand: c.id, key: c.key, label: c.label, title: c.title, unit: c.unit, d: c.d, from: c.from, to: c.to,
      range: c.range, inside: c.inside, exp: c.exp, shot: shotId, memo, who, at: Date.now(), status: 'requested', demo,
    };
    this.pinn.requests.unshift(r);
    if (this.isLive && c.uid) {
      postPinn<RequestResponse>(`/api/pinn/candidates/${encodeURIComponent(c.uid)}/request`, { memo, role: 'operator' })
        .then((x) => { r.approval_id = x.approval_id; })
        .catch((e: Error) => { r.status = 'rejected'; r.decided = { who: '서버', at: Date.now(), reason: `요청 실패 · ${e.message}` }; })
        .finally(() => this.emit());
    }
    this.log(who, `엔지니어 승인 요청 · ${c.label} ${fx(c.from, c.d)} → ${fx(c.to, c.d)} ${c.unit}`);
    this.emit();
    return r;
  }

  /** 엔지니어 결정: approve(승인 → 적용) | reject(반려 · 사유) | field(현장 확인 요청 · 대기 유지) */
  decide(id: number, decision: 'approve' | 'reject' | 'field', reason = '', who = '공정 엔지니어') {
    const r = this.pinn.requests.find((x) => x.id === id);
    if (!r || (r.status !== 'requested' && !(r.status === 'field' && decision !== 'field'))) return;
    if (this.isLive && r.approval_id) {
      postPinn(`/api/pinn/requests/${encodeURIComponent(r.approval_id)}/decision`, { decision: decision === 'field' ? 'site_check' : decision, reason, role: 'engineer' })
        .catch((e: Error) => { this.log(who, `결정 전송 실패 · ${e.message}`); this.emit(); });
    }
    const now = Date.now();
    if (decision === 'approve') {
      r.status = 'approved'; r.decided = { who, at: now, reason };
      if (!this.isLive && (r.key === 'vp' || r.key === 'sp3')) this.pinn.set[r.key] = r.to;
      this.log(who, `승인 · ${r.label} ${fx(r.from, r.d)} → ${fx(r.to, r.d)} ${r.unit} 적용(허용 범위 밖 · 엔지니어 승인)${this.isLive ? '' : ' · 재생 자료라 다음 Shot 값은 바뀌지 않음'}`);
    } else if (decision === 'reject') {
      r.status = 'rejected'; r.decided = { who, at: now, reason };
      this.log(who, `반려 · ${r.label} ${fx(r.to, r.d)} ${r.unit} · ${reason || '사유 없음'} · 현재 조건 유지`);
    } else {
      r.status = 'field'; r.field = { who, at: now, reason };
      this.log(who, `현장 확인 요청 · ${r.label} 요청 #${r.id}${reason ? ` · ${reason}` : ''}`);
    }
    this.emit();
  }

  /** 서버 승인 요청 · 조치 기록을 화면 상태로(자동 작업자 채택 · Edge 적용 확인 포함) */
  private syncFlow(m: MachineDef, fl: FlowState) {
    if (m.id === PINN_MACHINE) {
      for (const q of (fl.requests || []).slice().reverse()) {
        let r = this.pinn.requests.find((x) => x.approval_id === q.approval_id) || this.pinn.requests.find((x) => !x.approval_id && x.uid && x.uid === q.candidate_uid);
        const st = SRV_ST[q.status] || q.status;
        if (!r) {
          const pid = this.byMachine[PINN_MACHINE].find((id) => String(this.records[id]?.shot) === String(q.shot)) || null;
          r = {
            id: ++this.pinn.reqSeq, approval_id: q.approval_id, uid: q.candidate_uid, cand: q.cand, key: q.label, label: q.label, title: q.title, unit: q.unit,
            d: q.d ?? 1, from: q.from, to: q.to, range: [q.lo, q.hi], inside: q.to >= q.lo && q.to <= q.hi, exp: { fill: null, note: q.effect || '' },
            shot: pid, memo: q.memo, who: '현장 작업자', at: Date.now(), status: st, hm: q.t, day: q.day,
          };
          if (q.reason && (st === 'approved' || st === 'rejected')) r.decided = { who: '공정 엔지니어', at: Date.now(), reason: q.reason };
          this.pinn.requests.unshift(r);
        } else {
          r.approval_id ||= q.approval_id;
          if (r.status !== st) { r.status = st; if (q.reason) r.decided = { ...(r.decided || { who: '공정 엔지니어', at: Date.now() }), reason: q.reason }; }
        }
      }
    }
    for (const l of (fl.logs || []).slice(0, 30).reverse()) {
      const key = `${m.id}|${l.day}|${l.t}|${l.kind}|${l.text}`;
      if (this.seenLog.has(key)) continue;
      this.seenLog.add(key);
      this.pinn.log.unshift({ at: Date.now(), hm: l.t, who: l.source || '', text: `${l.kind} · ${l.text}`, machine: m.id, srv: true });
    }
    if (this.pinn.log.length > 80) this.pinn.log.length = 80;
  }

  // ── 에이전트 판단 기록: 10 · 7호기 최신 Shot 을 판단해 활동 한 줄 ──
  private flowTick() {
    for (const m of FEED_MACHINES) {
      const id = this.shots(m.id).find((s) => isReady(this.records[s]));
      if (!id || this.seenHead[m.id] === id) continue;
      this.seenHead[m.id] = id;
      const x = decide(this.records[id]);
      this.activity.unshift({ at: x.rec.receivedAt, mid: m.id, no: m.no, shot: x.rec.shot, id, kind: x.d.kind, text: activityText(x) });
      if (this.activity.length > 40) this.activity.length = 40;
    }
  }

  // ── 1초마다: 알림 시간 만료 · 모델 학습 진행 · 재생 시연 요청 · 상태 다시 확인 ──
  private housekeeping(token: number) {
    if (token !== this.token) return;
    let changed = false;
    const now = Date.now();
    for (const a of this.alerts)
      if (!a.done && !a.ack && now >= a.until && a.type !== 'machine_alarm' && a.type !== 'conv_jam') { this.resolve(a, '시간 지나 해제(조치 기록 없음)', 'auto'); changed = true; }
    if (this.models.tick()) changed = true;
    if (this.conn.mode === 'replay' && !this.conn.paused && now >= this.nextDemoAt) {
      this.nextDemoAt = now + DEMO_PERIOD;
      if (!this.pinn.requests.some((r) => r.status === 'requested' || r.status === 'field')) {
        const sid = this.shots(PINN_MACHINE)[0];
        const to = +(this.pinn.set.sp3 * 1.18).toFixed(1);
        this.requestApproval({
          id: 'B', key: 'sp3', label: '사출 3단 속도', title: '사출 3단 속도 높임', unit: 'mm/s', d: 1, from: this.pinn.set.sp3, to, range: this.pinn.range.sp3,
          inside: this.inRange('sp3', to), exp: { fill: null, note: '재생 자료: 후보 P1 예측은 계산하지 않음 · 버(flash) 위험 확인 필요' },
        }, sid, '미충전 주의가 반복됨 · 3단 속도 상향 검토 요청(시연)', '현장 작업자', true);
        changed = false; // requestApproval 이 emit 함
      }
    }
    if (this.conn.mode === 'replay' && !this.conn.forced && now - this.statusAt > 30_000) {
      this.statusAt = now;
      getStatus().then((s) => {
        if (token !== this.token) return;
        this.conn.status = s;
        const avail = s.feed === 'up';
        if (avail !== this.conn.liveAvailable) { this.conn.liveAvailable = avail; this.emit(); }
      }).catch(() => undefined);
    }
    if (changed) this.emit();
  }

  // ── 읽기 도우미 ──
  shots(mid: string): string[] { return (this.byMachine[mid] || []).filter((id) => this.records[id]); }
  rec(id: string | null | undefined): ShotRecord | undefined { return id ? this.records[id] : undefined; }
  /** 최신 판단 가능 Shot */
  head(mid: string): string | undefined { const l = this.shots(mid); return l.find((s) => isReady(this.records[s])) || l[0]; }
  hasData(mid: string): boolean { return this.shots(mid).length > 0; }
  linked(m: MachineDef): boolean { return !!m.feedKey && !!this.mstate[m.id]?.loaded; }
  linkOf(m: MachineDef): MachineDef['link'] { return this.linked(m) ? 'pinn' : m.link; }

  openAlerts(): Alert[] { return this.alerts.filter((a) => !a.done); }
  openAlertsOf(mid: string): Alert[] { return this.alerts.filter((a) => !a.done && (a.eq === mid || a.target === mid)); }
  /** 설비 상태: 이상(alarm) · 주의(warn) · 가동(run) · 미연결(off) */
  eqLevel(mid: string): 'alarm' | 'warn' | 'run' | 'off' {
    const al = this.openAlertsOf(mid).filter((a) => !a.productOnly);
    if (al.some((a) => a.level === 'alarm')) return 'alarm';
    if (al.length) return 'warn';
    const m = machineById(mid);
    if (!m || !this.linked(m)) return 'off';
    return 'run';
  }
  pendingRequests(): ApprovalRequest[] { return this.pinn.requests.filter((r) => r.status === 'requested' || r.status === 'field'); }

  /** 최근 n Shot 냉각 여유 통계 */
  coolStats(mid: string, n = 20) {
    const ids = this.shots(mid).slice(0, n);
    const ms = ids.map((s) => this.records[s].th?.margin).filter((v): v is number => v != null);
    const short = ids.filter((s) => this.records[s].th && this.records[s].th!.judge !== '여유').length;
    return { n: ids.length, k: ms.length, avg: ms.length ? ms.reduce((x, y) => x + y, 0) / ms.length : null, short };
  }

  modelCounts(mid: string): Counts {
    const shots = this.shotCount[mid] || 0;
    const defects = this.shots(mid).filter((id) => this.records[id].flags.some((f) => f.level === 'alarm')).length;
    const decisions = this.pinn.requests.filter((r) => r.status === 'approved' || r.status === 'rejected').length + this.pinn.log.length;
    return { shots, defects, decisions };
  }

  /** 제품 ID · Shot uid · Shot 카운터로 찾기 */
  search(q0: string): ShotRecord[] {
    const q = q0.trim().toUpperCase().replace(/^#/, '');
    if (!q) return [];
    const exact = this.records[q] || (this.uidMap[q] && this.records[this.uidMap[q]]);
    if (exact) return [exact];
    const all = Object.values(this.records);
    return all.filter((r) => r.id.toUpperCase().includes(q) || r.uid.toUpperCase().includes(q) || String(r.shot) === q).sort((a, b) => b.receivedAt - a.receivedAt).slice(0, 50);
  }
}
