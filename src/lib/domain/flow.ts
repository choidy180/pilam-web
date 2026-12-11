import { fx } from '@/lib/format';
import type { ShotRecord } from './records';

// PINN → WM → LAM 판단 흐름 — 원본 flow.js(v0.40 냉각 기준)를 옮김.
// WM·LAM 은 LG AI연구원 연계 전이라 가정 시연 규칙. 냉각 타이머는 쓰기 허용 항목이 아니라 승인 요청을 만들지 않음.

export const MARGIN_OK = 3; // 냉각 여유 기준(s)
const up = (v: number) => Math.ceil(v * 2) / 2;

export interface WmRow {
  id: string;
  label: string;
  title: string;
  unit: string;
  from: number;
  to: number;
  range: [number, number];
  basis: string;
  change: string;
  margin: number;
  inside: boolean;
}

export function wm(rec: ShotRecord): WmRow[] {
  const th = rec.th;
  if (!th) return [];
  const O3 = rec.thp?.O3, cool = th.cool;
  const range: [number, number] = [+(cool * 0.85).toFixed(1), +(cool * 1.15).toFixed(1)];
  const mk = (id: string, label: string, to: number, basis: string): WmRow => ({
    id, label, title: `냉각 타이머 ${label}`, unit: 's', from: cool, to, range, basis,
    change: id === '0' ? '변경 없음' : `${fx(cool)} → ${fx(to)} s`,
    margin: th.margin + (to - cool),
    inside: to >= range[0] && to <= range[1],
  });
  const rows = [mk('0', '현재 유지', cool, '—')];
  if (th.need_cool != null && !Number.isNaN(th.need_cool)) rows.push(mk('C', 'P50 기준', up(th.need_cool + MARGIN_OK), `취출 가능 P50 + 여유 ${MARGIN_OK} s`));
  if (O3?.need_cool?.[2] != null) rows.push(mk('D', 'P95 기준', up(O3.need_cool[2]), '취출 가능 P95(보수적)'));
  return rows;
}

export type LamKind = 'rec' | 'keep' | 'hold';
export interface LamResult {
  kind: LamKind;
  title: string;
  why: string[];
  cand?: WmRow;
}

export function lam(rec: ShotRecord, rows: WmRow[]): LamResult {
  const th = rec.th, alarm = rec.flags.some((x) => x.level === 'alarm');
  if (!th)
    return { kind: 'hold', title: '권고 보류 · 냉각 값 없음', why: [rec.thp?.s === 'hold' ? `냉각 PINN 보류 · ${rec.thp.r || ''}` : '냉각 계산 입력(노즐 수지 · 금형 표면 온도 · 냉각 타이머) 없음', '조건을 바꾸지 않고 사람 확인으로 넘김'] };
  if (alarm) return { kind: 'hold', title: '권고 보류 · 품질 확인 먼저', why: ['품질 판정 이상(중량 · 검사)', '조건 변경보다 원인 확인이 먼저 → 담당자 확인 요청'] };
  if (th.margin >= MARGIN_OK) return { kind: 'keep', title: '현재 냉각 조건 유지', why: [`냉각 여유 +${fx(th.margin)} s · 기준 ${MARGIN_OK} s 이상`, '냉각 타이머 변경 필요 없음'] };
  const c = rows.find((r) => r.id === 'C') || rows[1];
  if (!c) return { kind: 'hold', title: '권고 보류 · 후보 없음', why: ['필요 냉각 타이머를 계산하지 못함', '공정 엔지니어 확인'] };
  return {
    kind: 'rec', cand: c, title: `권고(정보): 냉각 타이머 ${fx(c.from)} → ${fx(c.to)} s`,
    why: [
      `냉각 여유 ${th.margin >= 0 ? '+' : ''}${fx(th.margin)} s(${th.judge}) · 기준 ${MARGIN_OK} s 미만`,
      `WM 예측: ${c.change}이면 다음 Shot 냉각 여유 ${c.margin >= 0 ? '+' : ''}${fx(c.margin)} s`,
      c.inside ? `허용 범위 ${fx(c.range[0])}~${fx(c.range[1])} s(현재 ±15 % · 시연 기준) 안` : `허용 범위 ${fx(c.range[0])}~${fx(c.range[1])} s 밖 → 엔지니어 판단`,
      '냉각 타이머는 쓰기 허용 항목이 아니라 승인 요청은 만들지 않음 · 시험판 · 가정 물성 값이라 참고',
    ],
  };
}

export interface Decision {
  rec: ShotRecord;
  rows: WmRow[];
  d: LamResult;
}

export const decide = (rec: ShotRecord): Decision => {
  const rows = wm(rec);
  return { rec, rows, d: lam(rec, rows) };
};

export type StepState = 'done' | 'warn' | 'hold' | 'skip' | 'wait';
export type Owner = 'dxs' | 'lg' | 'human';
export interface AgentStep {
  st: StepState;
  name: string;
  tool: string;
  out: string;
  who: Owner;
}

export const OWNER_KO: Record<Owner, string> = { dxs: 'DXS 구축', lg: 'LG AI연구원 연계 · 시연값', human: '사람' };
export const STEP_KO: Record<StepState, string> = { done: '완료', warn: '주의', hold: '보류', skip: '건너뜀', wait: '대기' };

/** 에이전트 실행 단계(10단계) */
export function steps(x: Decision): AgentStep[] {
  const { rec, rows, d } = x, th = rec.th, tp = rec.thp, o = rec.obs, w = rec.weight;
  const need = d.kind === 'rec', ok = !!th, O3 = tp?.O3;
  const S: AgentStep[] = [];
  const add = (st: StepState, name: string, tool: string, out: string, who: Owner = 'dxs') => S.push({ st, name, tool, out, who });
  add('done', `Shot 수신 · ${rec.no}호기`, 'edge.collect', `Shot #${rec.shot} · 사이클 ${fx(o.cycle)} s · 노즐 수지 ${fx(o.melt)} ℃ · 금형 표면 ${fx(o.surf)} ℃ · 냉각 타이머 ${fx(o.cool)} s`);
  add('done', '시각·Shot·제품 ID 연결', 'lineage.link', `제품 ID ${rec.id} · Shot uid ${rec.uid}`);
  add(ok ? 'done' : 'hold', '냉각 PINN 내부 상태 추정', 'pinn.cooling.v0',
    ok ? `취출 가능 ${fx(th.t_eject)} s${O3?.t ? `(P5~P95 ${fx(O3.t[0])}~${fx(O3.t[2])})` : ''} · 형개 ${fx(th.t_open)} s · 게이트 고화 ${fx(th.t_gate)} s${tp?.ms != null ? ` · 계산 ${Math.round(tp.ms)} ms` : ''}`
      : tp?.s === 'hold' ? `보류 · ${tp.r || ''}` : '냉각 값 없음');
  add(ok ? 'done' : 'skip', '품질 예측', 'quality.predict', w.pred != null ? `중량 ${fx(w.pred, 2)} kg · 기준 ${fx(w.base, 2)}±${w.tol}${rec.mes ? ` · MES ${rec.mes.j}` : ''}` : '중량 값 없음');
  add(!ok ? 'skip' : need ? 'warn' : 'done', '냉각 조건 판단', 'rule.compare',
    !ok ? '근거 없음 → 건너뜀' : `냉각 여유 ${th.margin >= 0 ? '+' : ''}${fx(th.margin)} s · 기준 ${MARGIN_OK} s ${need ? '미만 → 냉각 타이머 후보 평가' : d.kind === 'hold' ? `· ${d.why[0]}` : '이상 → 변경 불필요'}`);
  add(need ? 'done' : 'skip', 'WM 후보별 다음 Shot 예측', 'wm.rollout',
    need ? `냉각 타이머 후보 ${rows.length - 1}개 + 유지 · 다음 냉각 여유 ${rows.map((q) => `${q.id === '0' ? '유지' : q.id} ${q.margin >= 0 ? '+' : ''}${fx(q.margin)} s`).join(' · ')}` : '필요 없음 → 호출 안 함', 'lg');
  add(need ? 'done' : 'skip', 'LAM 행동 권고', 'lam.recommend', need && d.cand ? `냉각 타이머 ${d.cand.change}(정보)` : d.title, 'lg');
  add(need ? 'warn' : 'skip', '허용 범위·안전 검사', 'guard.check', need && d.cand ? `냉각 타이머는 쓰기 허용 항목 아님 → 정보 권고로만${d.cand.inside ? ' · 허용 범위(시연) 안' : ' · 허용 범위(시연) 밖'}` : '—');
  add('skip', '승인 요청', 'approval.request', need ? '냉각 조건은 승인 요청을 만들지 않음(쓰기 허용 · 정식 냉각 PINN 연결 뒤) · 공정 엔지니어 확인' : '권고 없음 → 요청 안 함');
  add('done', '판단 근거·버전 기록', 'lineage.write', `입력·모델 버전·판단 근거 저장${tp?.v ? ` · 냉각 PINN v${tp.v} · 가중치 ${tp.sha || '—'}` : th ? ' · 냉각 대체 계산 v0' : ''}`);
  return S;
}

/** 에이전트 활동 한 줄(최신 Shot 판단 요약) */
export function activityText(x: Decision): string {
  const th = x.rec.th;
  const cool = th
    ? `냉각 취출 가능 ${fx(th.t_eject)} s · 형개 ${fx(th.t_open)} s · 여유 ${th.margin >= 0 ? '+' : ''}${fx(th.margin)} s(${th.judge}) · ${th.judge === '여유' ? '냉각 조건 유지' : '냉각 타이머 확인(참고)'}`
    : '냉각 값 없음';
  if (x.d.kind === 'rec' && x.d.cand) return `${cool} → WM 냉각 타이머 후보 ${x.rows.length - 1}개 → LAM 권고(정보) ${x.d.cand.change} · 공정 엔지니어 확인`;
  if (x.d.kind === 'hold') return `${x.d.title} · ${x.d.why[0]}`;
  return cool;
}
