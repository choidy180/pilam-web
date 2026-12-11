import type { MachineDef } from './machines';

// 모델 — 원본 models.js(v0.40 냉각 기준)를 옮김.
// 목록은 pilam-platform catalog/model_registry_v0.1.yaml 과 같은 모델을 화면용으로 옮긴 것.
// Cloud 연결 전이라 학습·내려받기는 화면 시연(시간 압축)이고 지표 변화도 시연값.

export type ModelStatus = 'implemented' | 'planned' | 'retired';
export type Process = 'injection' | 'welding' | 'cnc';

export interface ModelDef {
  id: string;
  code: string;
  name: string;
  process: Process;
  kind: string;
  status: ModelStatus;
  ver: string | null;
  inner?: string;
  dep?: string[];
  task: string;
  req: string[];
  opt: string[];
  learn?: { what: LearnUnit; min: number; why: string };
}

export type LearnUnit = 'Shot' | '불량 판정' | '승인 결정' | '실측 중량';

export const REGISTRY: ModelDef[] = [
  { id: 'cooling-pinn', code: 'A', name: '냉각 PINN v0 (세부6 시험판)', process: 'injection', kind: 'PINN', status: 'implemented', ver: '0.1.0', inner: 'synth/cooling_pinn.py v0.1.0 · Slow path(Edge 호스트 자리)', task: '두께 방향 온도 · 취출 가능 시각 · 게이트 고화 (P5~P95)', req: ['노즐 수지 온도', '금형 표면 온도', '보압 시간 · 냉각 타이머', '제품 두께'], opt: ['i-Mold 캐비티 온도 T1·T2', '캐비티 압력 P1·P2(벽 이탈 O1)', '수지 물성 성적서'], learn: { what: 'Shot', min: 300, why: '미지 계수(금형 접촉 열저항 · 온도 오프셋) 보정' } },
  { id: 'cooling-lite', code: 'B', name: '경량 PINN 냉각 (Station F2)', process: 'injection', kind: '경량 PINN', status: 'implemented', ver: '0.1', inner: 'F2-cool-v0.1 · edge/lite_cooling.py · 그림자 모드', dep: ['cooling-pinn'], task: 'Station에서 Shot마다 취출 가능 · 냉각 여유 · 냉각 타이머 Δ(기록만, ≤0.41 ms)', req: ['노즐 존 온도', '금형 표면 온도(DAQ)', '보압 설정 · 냉각 시간', 'Slow path 두께 · 보정값'], opt: [], learn: { what: 'Shot', min: 300, why: '정식판(A) 새 판에 맞춰 다시 증류' } },
  { id: 'cooling-advice', code: 'C', name: '냉각 타이머 권고 (정보)', process: 'injection', kind: '판단 규칙', status: 'implemented', ver: '0.1', inner: '냉각 여유 3 s 기준 · 쓰기 허용 전 정보만', dep: ['cooling-pinn'], task: '냉각 여유 3 s 이상 유지 · 미만이면 냉각 타이머 확인 권고(공정 엔지니어)', req: ['냉각 타이머', '취출 가능 시각(A)'], opt: [], learn: { what: '승인 결정', min: 20, why: '"이 범위면 확인·변경" 결정 패턴으로 기준 조정' } },
  { id: 'quality-weight', code: 'D', name: '완제품 중량 예측', process: 'injection', kind: '통계', status: 'implemented', ver: '0.1', inner: 'quality-weight-ridge-v0', task: 'PLC 요약값 → 완제품 중량(냉각 결과 입력은 연결 전)', req: ['PLC Shot 요약 19항목', '실측 중량(MES)'], opt: [], learn: { what: '실측 중량', min: 300, why: '날짜 간 변동 반영 재학습' } },
  { id: 'snu-cooling-pinn', code: 'E', name: '냉각 PINN 정식판 (서울대 · 받을 것)', process: 'injection', kind: 'PINN', status: 'planned', ver: null, task: 'O1 벽 이탈 ~ O7 냉각시간 · 금형 온도 조정 후보(DS-AI-08)', req: ['i-Mold T1·T2·P1·P2', '수지 물성', '센서 위치 두께'], opt: [] },
  { id: 'p1-fill-state', code: 'R1', name: '사출 충전 상태 추정 (P1)', process: 'injection', kind: 'PINN', status: 'retired', ver: '0.1', task: 'V/P 시점 충전 비율 · 지점별 압력', req: [], opt: [] },
  { id: 'defect-short-flash', code: 'R2', name: '미성형·버 확률 (보압 도달 학습)', process: 'injection', kind: 'PINN 헤드', status: 'retired', ver: '0.1', task: 'P1 충전 상태 + 보압 → 미성형·버 확률', req: [], opt: [] },
  { id: 'control-opt', code: 'R3', name: 'V/P·속도·보압 권장 제어', process: 'injection', kind: '제어 규칙', status: 'retired', ver: '0.1', task: '충전 기준 권장 후보 R·탐색 E(채택 코드는 설비 작업 접힌 칸에 남김)', req: [], opt: [] },
  { id: 'eof-pack', code: 'R4', name: '끝 지점 센서 보압 도달 학습', process: 'injection', kind: 'PINN 헤드', status: 'retired', ver: '0.1', task: '끝 지점 캐비티 온도로 보압 계수 학습', req: [], opt: [] },
  { id: 'weld-bead', code: 'W', name: '용접 입열·용입 상태', process: 'welding', kind: 'PINN', status: 'planned', ver: null, task: '용접 입열·용입', req: ['용접 전류·전압', '와이어 송급·진행 속도'], opt: [] },
  { id: 'cnc-tool-wear', code: 'N', name: 'CNC 공구 마모 상태', process: 'cnc', kind: 'PINN', status: 'planned', ver: null, task: '공구 마모', req: ['주축 부하·회전수', '이송 속도', '진동'], opt: [] },
];

export const PROC_KO: Record<Process, string> = { injection: '사출', welding: '용접', cnc: 'CNC' };

export interface PickResult {
  ok: boolean;
  why: string;
}

/** 설비 신호 프로파일 → 이 설비에 쓸 수 있는 모델인지 */
export function pick(m: MachineDef, md: ModelDef, connected: boolean): PickResult {
  if (md.process !== 'injection') return { ok: false, why: `공정 다름(이 모델은 ${PROC_KO[md.process]}용)` };
  if (md.status === 'retired') return { ok: false, why: '이전 충전 모델 · 더 쓰지 않음(냉각 기준으로 전환)' };
  if (md.status === 'planned') return { ok: false, why: md.id === 'snu-cooling-pinn' ? '받기 전 · 서울대 냉각 PINN 연결 뒤 A 자리를 바꿈' : '개발 예정 · Cloud에 내려받을 파일 없음' };
  if (!connected) return { ok: false, why: '설비 신호 프로파일 없음(데이터 연결 전)' };
  const pf = { plc: true, mes_weight: m.no === 10, mold_surf: true, melt: true };
  if (md.id.startsWith('cooling') && !(pf.mold_surf && pf.melt)) return { ok: false, why: '필수 입력 없음: 금형 표면 · 노즐 수지 온도' };
  if (md.id === 'quality-weight' && !pf.mes_weight) return { ok: false, why: '필수 입력 없음: 이 호기 실측 중량(MES) 연결 전' };
  const optN = md.opt.length, optHave = md.id === 'cooling-pinn' ? 0 : optN;
  return {
    ok: true,
    why: `사출 공정 일치 · 필수 입력 ${md.req.length}/${md.req.length}${optN ? ` · 선택 입력 ${optHave}/${optN}${optHave < optN ? '(추정 폭 넓어짐)' : ''}` : ''}${md.dep ? ` · 의존 ${md.dep.map((d) => REGISTRY.find((x) => x.id === d)?.code).join('·')} 선택됨` : ''}`,
  };
}

export const PHASES: Array<[string, string, number]> = [
  ['upload', '데이터 올리기(제품 ID 가명 처리)', 4],
  ['train', 'Cloud 학습(GPU)', 14],
  ['eval', '검증 · 이전 버전과 비교', 4],
];

export function metricFor(id: string): [string, string, string] {
  const M: Record<string, [string, string, string]> = {
    'cooling-pinn': ['게이트 고화 오차(합성 정답 대비)', '0.9 s', '0.6 s'],
    'cooling-lite': ['정식판 대비 취출 가능 오차', '0.013 s', '0.010 s'],
    'cooling-advice': ['권고 확인율', '62%', '71%'],
    'quality-weight': ['중량 MAE', '0.0556 kg', '0.0511 kg'],
  };
  return M[id] || ['지표', '—', '—'];
}

export interface DeployState {
  ver: string;
  prev?: string | null;
  at: number | null;
  history: Array<{ ver: string; at: number | null; text: string }>;
}

export interface TrainJob {
  state: 'train' | 'ready' | 'deploy';
  ph: number;
  p: number;
  t0: number;
  t1?: number;
  from: string;
  to: string;
  n: number;
  at: number;
  metric?: [string, string, string];
}

export interface Counts {
  shots: number;
  defects: number;
  decisions: number;
}

/** 설비별 배포 버전 · 학습 진행 · 쌓인 데이터(시연) */
export class ModelsState {
  dep: Record<string, DeployState> = {};
  jobs: Record<string, TrainJob> = {};
  base: Record<string, { Shot: number; '불량 판정': number; '승인 결정': number; '실측 중량': number; s0: Counts | null }> = {};

  deployed(m: MachineDef, md: ModelDef): DeployState {
    const k = `${m.id}:${md.id}`;
    return (this.dep[k] ||= { ver: md.ver || '0.1', at: null, history: [{ ver: md.ver || '0.1', at: null, text: '최초 배포(Cloud → Edge)' }] });
  }

  accum(m: MachineDef, md: ModelDef, now: Counts): number {
    const k = `${m.id}:${md.id}`;
    const b = (this.base[k] ||= { Shot: md.learn?.min ? Math.round(md.learn.min * 0.82) : 0, '불량 판정': 31, '승인 결정': 9, '실측 중량': 240, s0: { ...now } });
    if (!b.s0) b.s0 = { ...now };
    const v: Record<LearnUnit, number> = {
      Shot: b.Shot + now.shots - b.s0.shots,
      '불량 판정': b['불량 판정'] + now.defects - b.s0.defects,
      '승인 결정': b['승인 결정'] + now.decisions - b.s0.decisions,
      '실측 중량': b['실측 중량'] + Math.floor((now.shots - b.s0.shots) * 0.4),
    };
    return Math.max(0, md.learn ? v[md.learn.what] : 0);
  }

  startTrain(m: MachineDef, md: ModelDef, n: number) {
    const k = `${m.id}:${md.id}`, d = this.deployed(m, md);
    const next = (Math.round((parseFloat(d.ver) + 0.1) * 10) / 10).toFixed(1);
    this.jobs[k] = { state: 'train', ph: 0, p: 0, t0: Date.now(), from: d.ver, to: next, n, at: Date.now() };
    d.history.unshift({ ver: d.ver, at: Date.now(), text: `Cloud 학습 요청 · ${md.learn?.what} ${n}건` });
  }

  /** 진행 갱신. 바뀐 게 있으면 true */
  tick(): boolean {
    const now = Date.now();
    let changed = false;
    for (const [k, j] of Object.entries(this.jobs)) {
      if (j.state === 'train') {
        let s = (now - j.t0) / 1000, ph = 0;
        while (ph < PHASES.length && s > PHASES[ph][2]) { s -= PHASES[ph][2]; ph++; }
        j.ph = ph; j.p = ph < PHASES.length ? s / PHASES[ph][2] : 1; changed = true;
        if (ph >= PHASES.length) {
          j.state = 'ready'; j.metric = metricFor(k.split(':')[1]);
          this.dep[k].history.unshift({ ver: j.to, at: now, text: `Cloud 학습 완료 · v${j.to} 내려받기 대기` });
        }
      } else if (j.state === 'deploy') {
        j.p = Math.min(1, (now - (j.t1 || now)) / 1000 / 5); changed = true;
        if (j.p >= 1) {
          const d = this.dep[k];
          d.prev = d.ver; d.ver = j.to; d.at = now;
          d.history.unshift({ ver: j.to, at: now, text: `Edge 적용 완료 · v${j.from} → v${j.to}` });
          this.base[k] = { Shot: 0, '불량 판정': 0, '승인 결정': 0, '실측 중량': 0, s0: null };
          delete this.jobs[k];
        }
      }
    }
    return changed;
  }

  download(k: string) { const j = this.jobs[k]; if (j) { j.state = 'deploy'; j.t1 = Date.now(); j.p = 0; } }
  skip(k: string) { const j = this.jobs[k]; if (j) { this.dep[k]?.history.unshift({ ver: j.to, at: Date.now(), text: `v${j.to} 보류(내려받지 않음)` }); delete this.jobs[k]; } }
  rollback(m: MachineDef, md: ModelDef) {
    const d = this.deployed(m, md);
    if (!d.prev) return;
    d.history.unshift({ ver: d.prev, at: Date.now(), text: `v${d.ver} → v${d.prev} 되돌림` });
    d.ver = d.prev; d.prev = null; d.at = Date.now();
  }
  get active(): boolean { return Object.keys(this.jobs).length > 0; }
}
