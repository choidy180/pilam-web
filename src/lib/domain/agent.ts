import { askAgent } from '@/lib/feed/client';
import { fx, sg } from '@/lib/format';
import type { ApprovalRequest, Alert, PilamEngine } from './engine';
import { decide, steps } from './flow';
import { MACHINES, PINN_MACHINE, machineById, machineName } from './machines';
import { REGISTRY, pick } from './models';
import type { ShotRecord } from './records';

// 통합 에이전트 — 원본 agent.js 를 옮김.
// 판단 자리 카드(알림 · 설비 작업 · 승인 옆)는 규칙 기반. 대화 질문은 에이전트 연결 서버(:8740/ask, 로컬 언어모델)로 보내고,
// 서버가 꺼져 있거나 실패하면 규칙 답으로 대신하고 그렇게 표시한다. 설비 설정은 에이전트가 바꾸지 않는다.

export type ReplyPart =
  | { t: 'title'; text: string }
  | { t: 'p'; text: string; strong?: boolean }
  | { t: 'list'; items: string[] }
  | { t: 'next'; text: string }
  | { t: 'mute'; text: string }
  | { t: 'card'; title: string; parts: ReplyPart[] };

export interface ReplyAction { label: string; href: string }
export interface Reply { parts: ReplyPart[]; actions: ReplyAction[] }

export interface ChatMessage {
  id: number;
  who: 'me' | 'bot';
  at: number;
  text?: string;
  reply?: Reply;
  llm?: { answer: string; meta: string };
  note?: string;
  waiting?: boolean;
}

const card = (title: string, parts: ReplyPart[]): ReplyPart => ({ t: 'card', title, parts });
const go = (label: string, href: string): ReplyAction => ({ label, href });

export const VIEW_KO: Record<string, string> = {
  overview: '개요', approval: '승인·조치', work: '설비 작업', flow: 'PINN·WM·LAM 흐름', models: '모델', agent: '에이전트',
  alerts: '알림', products: '제품 검색', factory: '3D 공장', video: '현장 영상',
};

// ── 판단 자리 카드 ──
export function alertCard(e: PilamEngine, a: Alert): ReplyPart {
  const sim = e.alerts.filter((x) => x !== a && x.type === a.type && x.eq === a.eq);
  const hist = sim.length ? `같은 설비 같은 종류 알림 ${sim.length}건(조치 기록 ${sim.filter((x) => x.closedBy === 'user').length} · 기록 없음 ${sim.filter((x) => x.closedBy === 'auto').length})` : '같은 종류 이전 알림 없음';
  let say: string, next: string;
  if (a.done) {
    say = `해제됨 · ${a.closed || ''}`;
    next = a.closedBy === 'auto' ? '조치 기록 없이 해제됨 · 같은 일이 되풀이되면 원인 확인이 필요함' : '조치 기록이 남음 · 다음 Shot·제품에서 재발 여부를 지켜봄';
  } else if (a.type === 'cool_warn') {
    const st = e.coolStats(a.eq), th = e.rec(a.target)?.th;
    say = `${th ? `취출 가능 ${fx(th.t_eject)} s · 형개 ${fx(th.t_open)} s · 여유 ${sg(th.margin)} s(${th.judge}) · ` : ''}최근 ${st.n} Shot 평균 냉각 여유 ${sg(st.avg)} s · 여유 부족(빠듯 포함) ${st.short}회`;
    next = `필요 냉각 타이머 약 ${fx(th?.need_cool)} s(지금 ${fx(th?.cool)} s) · 시험판 · 가정 물성 값이라 바로 바꾸지 말고 취출 후 변형 · 이형 상태를 먼저 확인, 냉각 타이머 변경은 공정 엔지니어 판단`;
  } else if (a.type === 'quality') {
    const p = e.rec(a.target);
    say = `${a.target} 중량 ${fx(p?.weight.pred, 2)} kg · 기준 ${fx(p?.weight.base, 2)} ± ${p?.weight.tol ?? '—'}${p?.mes ? ` · MES ${p.mes.j}${p.mes.code_ko ? `(${p.mes.code_ko})` : ''}` : ''}`;
    next = '제품 격리 후 실측 중량으로 확인 · 같은 호기 앞뒤 Shot도 함께 확인';
  } else if (a.type === 'p1_warn') {
    say = a.text; next = '설비 작업에서 V/P 절환 위치 후보 검토를 권함';
  } else { say = a.text; next = '조치 절차를 따름'; }
  return card('알림 해석', [{ t: 'p', text: say }, { t: 'next', text: next }, { t: 'mute', text: hist }]);
}

export function workCard(e: PilamEngine, mid: string, rec: ShotRecord | undefined): ReplyPart | null {
  if (!rec) return null;
  const th = rec.th, st = e.coolStats(mid);
  if (!th) return card('냉각 의견', [{ t: 'p', text: '냉각 계산 입력(노즐 수지 · 금형 표면 온도 · 냉각 타이머)이 없어 의견을 내지 않음 · 현재 조건 유지' }, { t: 'mute', text: '입력 센서 연결 상태부터 확인' }]);
  const src = th.src === 'pinn' ? '냉각 PINN v0 시험판 P50' : '냉각 대체 계산 v0';
  const O3 = rec.thp?.O3, rgT = O3?.t ? ` (P5~P95 ${fx(O3.t[0])}~${fx(O3.t[2])} s)` : '';
  const parts: ReplyPart[] = th.judge === '여유'
    ? [{ t: 'p', text: `취출 가능 ${fx(th.t_eject)} s · 형개 ${fx(th.t_open)} s로 냉각 여유 ${sg(th.margin)} s · 현재 냉각 조건 유지를 권함` }, { t: 'mute', text: '냉각 타이머를 줄일 여지는 신뢰 범위 하한(P5)까지 여유가 남을 때만 검토' }]
    : [
      { t: 'p', text: `취출 가능 ${fx(th.t_eject)} s${rgT}가 형개 ${fx(th.t_open)} s보다 늦어 냉각 여유 ${sg(th.margin)} s(${th.judge}) · 냉각 타이머 확인을 권함` },
      { t: 'next', text: `필요 냉각 타이머 약 ${fx(th.need_cool)} s(지금 ${fx(th.cool)} s) · 냉각시간은 쓰기 허용 항목이 아니라 공정 엔지니어 판단` },
      { t: 'mute', text: '가정 물성 · 미보정 계수 기반 시험판 값이라 바로 바꾸지 말고 취출 후 변형 · 중량 추이를 함께 볼 것' },
    ];
  parts.push({ t: 'mute', text: `근거 ${src} · 최근 ${st.n} Shot 평균 냉각 여유 ${sg(st.avg)} s · 여유 부족(빠듯 포함) ${st.short}` });
  return card('냉각 의견', parts);
}

export function approvalCard(e: PilamEngine, r: ApprovalRequest): ReplyPart {
  const done = e.pinn.requests.filter((x) => x.key === r.key && (x.status === 'approved' || x.status === 'rejected'));
  const over = r.inside ? 0 : r.to > r.range[1] ? r.to - r.range[1] : r.range[0] - r.to;
  const span = r.range[1] - r.range[0], rel = span ? over / span : 0;
  const basis = e.rec(r.shot), bth = basis?.th;
  const risk = r.key === 'sp3' || /속도/.test(r.label) ? '사출 속도를 올리면 버(flash) 위험이 커짐 · 현장 외관 확인을 조건으로' : '보압·충전 변화로 중량이 움직일 수 있음 · 다음 3 Shot 중량 확인을 조건으로';
  const rec = r.status !== 'requested' && r.status !== 'field' ? `결정 완료(${r.status === 'approved' ? '승인' : '반려'}) · 적용 후 Shot을 지켜봄`
    : rel <= 0.15 ? '조건부 승인을 권함 — 범위를 조금 넘음, 적용 뒤 냉각 여유 · 중량 추이 확인을 조건으로'
    : rel > 0.3 ? '반려 또는 현장 확인을 권함 — 허용 범위를 크게 넘음' : '현장 확인 후 결정을 권함';
  const hist = done.length ? `같은 항목(${r.label}) 과거 결정 ${done.length}건 중 승인 ${done.filter((x) => x.status === 'approved').length}건` : '같은 항목 과거 결정 기록 없음 · 이번 결정이 첫 기록이 됨';
  return card('승인 의견', [
    { t: 'p', text: rec, strong: true },
    { t: 'list', items: [
      `범위 초과 ${fx(over, r.d)} ${r.unit} (허용 폭의 ${(rel * 100).toFixed(0)}%)`,
      `기준 Shot 냉각: ${bth ? `취출 가능 ${fx(bth.t_eject)} s · 여유 ${sg(bth.margin)} s(${bth.judge})` : '값 없음'}`,
      `(이전 충전 모델) 기준 Shot 충전 ${fx(basis?.p1.fill)}% → 기대 ${fx(r.exp.fill)}%`,
      risk,
    ] },
    { t: 'mute', text: `${hist} · 결정 기록이 쌓이면 '이 범위는 보통 승인'을 학습해 자율 단계로 올릴 근거가 됨` },
  ]);
}

// ── 대화 답(규칙) ──
function overview(e: PilamEngine): Reply {
  const al = e.openAlerts(), alarm = al.filter((a) => a.level === 'alarm');
  const req = e.pendingRequests();
  const st = e.coolStats(PINN_MACHINE), st7 = e.coolStats('M13');
  const shots = Object.values(e.shotCount).reduce((a, b) => a + b, 0);
  const lines = [
    `받은 Shot ${shots}개 · 데이터 연결 설비 ${MACHINES.filter((m) => e.linked(m)).length}대`,
    al.length ? `열린 알림 ${al.length}건${alarm.length ? `(이상 ${alarm.length})` : ''}: ${[...new Set(al.map((a) => a.title))].slice(0, 3).join(', ')}` : '열린 알림 없음',
    `냉각(시험판 · 참고): 10호기 최근 ${st.n} Shot 평균 여유 ${sg(st.avg)} s · 부족 ${st.short}${st7.n ? ` / 7호기 ${sg(st7.avg)} s · 부족 ${st7.short}` : ''}`,
    req.length ? `엔지니어 승인 대기 ${req.length}건` : '승인 대기 없음',
  ];
  const actions: ReplyAction[] = [];
  const top = alarm[0] || al[0];
  if (top) actions.push(go(`${top.title} 보기`, `/alerts?id=${top.id}`));
  if (req.length) actions.push(go('승인 대기 보기', '/approval'));
  return { parts: [{ t: 'title', text: '지금 공정 요약' }, { t: 'list', items: lines }], actions };
}

function aboutProduct(e: PilamEngine, id: string): Reply | null {
  const p = e.rec(id);
  if (!p) return null;
  const items = [
    `${machineName(p.machine)}에서 만들어짐 · Shot #${p.shot} · 합성 시각 ${p.t.replace('T', ' ')}`,
    p.th ? `냉각: 취출 가능 ${fx(p.th.t_eject)} s · 형개 ${fx(p.th.t_open)} s · 여유 ${sg(p.th.margin)} s(${p.th.judge})` : '냉각 값 없음',
    p.weight.pred != null ? `중량 ${fx(p.weight.pred, 2)} kg${p.mes ? ` · MES ${p.mes.j}` : ''}` : '중량 값 없음',
  ];
  if (p.flags.length) items.push(`표시: ${p.flags.map((f) => f.text).join(' / ')}`);
  return { parts: [{ t: 'title', text: p.id }, { t: 'list', items }], actions: [go('제품 상세', `/products?id=${encodeURIComponent(p.id)}`), go('설비 작업에서 보기', `/work?m=${p.machine}&shot=${encodeURIComponent(p.id)}`)] };
}

function aboutMachine(e: PilamEngine, mid: string): Reply | null {
  const m = machineById(mid);
  if (!m) return null;
  const al = e.openAlertsOf(mid), st = e.coolStats(mid);
  const items = [`연결: ${e.linked(m) ? '데이터 연결(냉각 PINN v0)' : m.link === 'collect' ? '데이터 수집 중' : '미연결'}`];
  if (e.hasData(mid)) items.push(`받은 Shot ${e.shotCount[mid]}개`);
  if (st.k) items.push(`최근 ${st.n} Shot 평균 냉각 여유 ${sg(st.avg)} s · 부족 ${st.short}회(시험판 · 참고)`);
  items.push(al.length ? `열린 알림: ${[...new Set(al.map((a) => a.title))].join(', ')} ${al.length}건` : '열린 알림 없음');
  return { parts: [{ t: 'title', text: `${m.no}호기${m.old ? ` (舊 ${m.old})` : ''}` }, { t: 'list', items }], actions: [go(`${m.no}호기 설비 작업`, `/work?m=${mid}`)] };
}

function flowExplain(e: PilamEngine): Reply | null {
  const mid = e.ui.workMid || PINN_MACHINE;
  const id = e.ui.workShot || e.head(mid);
  const rec = e.rec(id);
  if (!rec) return null;
  const x = decide(rec);
  const S = steps(x).filter((s) => s.st !== 'skip');
  const parts: ReplyPart[] = [{ t: 'title', text: `${rec.id} 판단 근거` }, { t: 'list', items: x.d.why }, { t: 'mute', text: `거친 단계: ${S.map((s) => s.name).join(' → ')}` }];
  if (x.d.kind === 'rec') parts.push({ t: 'next', text: '냉각 타이머는 쓰기 허용 항목이 아니라 정보 권고로만 남기고 공정 엔지니어 확인으로 넘김' });
  parts.push({ t: 'mute', text: 'WM·LAM은 LG AI연구원 연계 전 가정 시연값 · 냉각 PINN v0은 세부6 시험판(가정 물성)이라 참고' });
  return { parts, actions: x.d.kind === 'rec' ? [go('설비 작업 화면', `/work?m=${rec.machine}`)] : [] };
}

function modelsSummary(e: PilamEngine, mid: string): Reply {
  const m = machineById(mid) || MACHINES[0];
  const picked = REGISTRY.filter((md) => pick(m, md, e.linked(m)).ok);
  const cnt = e.modelCounts(m.id);
  const ready = picked.filter((md) => md.learn && !e.models.jobs[`${m.id}:${md.id}`] && e.models.accum(m, md, cnt) >= md.learn.min);
  const items = picked.map((md) => {
    const j = e.models.jobs[`${m.id}:${md.id}`];
    return `${md.code} ${md.name} · v${e.models.deployed(m, md).ver}${j ? ` · ${j.state === 'train' ? 'Cloud 학습 중' : j.state === 'ready' ? `v${j.to} 내려받기 대기` : '적용 중'}` : ''}`;
  });
  return {
    parts: [{ t: 'title', text: `${m.no}호기 모델` }, { t: 'list', items: items.length ? items : ['선택된 모델 없음'] },
      ready.length ? { t: 'next', text: `${ready.map((md) => md.code).join('·')}는 데이터가 충분히 쌓여 Cloud 추가 학습을 권함` } : { t: 'mute', text: '추가 학습할 만큼 쌓인 모델 없음' }],
    actions: [go('모델 화면', `/models?m=${m.id}`)],
  };
}

export function respond(e: PilamEngine, q: string): Reply {
  const t = (q || '').replace(/\s+/g, '');
  if (/도움|뭘|무엇을|사용법|help/i.test(t))
    return { parts: [{ t: 'title', text: '물어볼 수 있는 것(예시)' }, { t: 'list', items: ['지금 상태 요약', '이거 왜 그래? (보고 있는 알림·설비·제품 기준)', '이 제품 어디서 왔어?', '승인 대기 뭐 있어?', '10호기 어때?', '모델 학습할 거 있어?'] }, { t: 'mute', text: '설비 설정 변경은 직접 하지 않고 승인 흐름으로 보냄' }], actions: [] };
  if (/판단|근거|권고|왜|이유|흐름/.test(t) && (e.ui.view === 'flow' || e.ui.view === 'work')) { const r = flowExplain(e); if (r) return r; }
  const mm = t.match(/(\d{1,2})호기/);
  if (mm) { const m = MACHINES.find((x) => x.no === +mm[1]); if (m) return aboutMachine(e, m.id) || overview(e); }
  const pid = (q || '').toUpperCase().match(/P\d+-\d{4}-\d{5}/);
  if (pid && e.rec(pid[0])) return aboutProduct(e, pid[0])!;
  if (/모델|학습|버전|배포/.test(t)) return modelsSummary(e, e.ui.workMid || PINN_MACHINE);
  if (/승인|결재|대기/.test(t)) {
    const req = e.pendingRequests();
    if (!req.length) return { parts: [{ t: 'p', text: '승인 대기 요청 없음' }], actions: [] };
    return { parts: req.map((r) => approvalCard(e, r)), actions: [go('승인·조치 화면', '/approval')] };
  }
  if (/알림|문제|이상|경고/.test(t)) {
    const al = e.openAlerts();
    if (!al.length) return { parts: [{ t: 'p', text: '열린 알림 없음' }], actions: [] };
    const groups: Array<{ a: Alert; more: number }> = [];
    for (const a of al) { const g = groups.find((x) => x.a.type === a.type && x.a.eq === a.eq); if (g) g.more++; else groups.push({ a, more: 0 }); }
    groups.sort((x, y) => Number(y.a.level === 'alarm') - Number(x.a.level === 'alarm'));
    const parts: ReplyPart[] = [{ t: 'title', text: `열린 알림 ${al.length}건 · ${groups.length}종류` }];
    for (const g of groups.slice(0, 3)) { parts.push(alertCard(e, g.a)); if (g.more) parts.push({ t: 'mute', text: `같은 종류 ${g.more}건 더 있음` }); }
    return { parts, actions: groups.slice(0, 3).map((g) => go(`${g.a.title} 조치`, `/alerts?id=${g.a.id}`)) };
  }
  if (/왜|원인|이거|이게|어디서|설명/.test(t)) {
    if (e.ui.view === 'alerts' && e.ui.alertId) { const a = e.alerts.find((x) => x.id === e.ui.alertId); if (a) return { parts: [alertCard(e, a)], actions: [] }; }
    const pidSel = e.ui.productId || (e.ui.view === 'work' ? e.ui.workShot || (e.ui.workMid ? e.head(e.ui.workMid) : undefined) : undefined);
    if (pidSel) { const r = aboutProduct(e, pidSel); if (r) return r; }
    if (e.ui.workMid) { const r = aboutMachine(e, e.ui.workMid); if (r) return r; }
    return { parts: [{ t: 'p', text: '설비·제품·알림 화면에서 대상을 연 뒤 물으면 그 대상을 설명함' }], actions: [] };
  }
  return overview(e);
}

export function plain(parts: ReplyPart[]): string {
  const out: string[] = [];
  for (const p of parts) {
    if (p.t === 'list') p.items.forEach((x) => out.push(`- ${x}`));
    else if (p.t === 'card') { out.push(`[${p.title}]`); out.push(plain(p.parts)); }
    else out.push(p.text);
  }
  return out.join('\n');
}

export class AgentChat {
  msgs: ChatMessage[] = [];
  private seq = 0;
  constructor(private e: PilamEngine) {}

  get up(): boolean { return this.e.conn.status?.agent === 'up'; }
  get model(): string | undefined { return this.e.conn.status?.agentModel; }

  ctxLabel(): string {
    const u = this.e.ui;
    const sel = u.view === 'alerts' && u.alertId ? this.e.alerts.find((a) => a.id === u.alertId)?.title
      : u.productId ? u.productId : (u.view === 'work' || u.view === 'flow') && u.workMid ? machineName(u.workMid) : '';
    return `${VIEW_KO[u.view] || u.view}${sel ? ` · ${sel}` : ''}`;
  }

  /** 화면에 보이는 판단 근거를 글자로(질문 관련 규칙 답 + 공정 요약 + 승인 대기 + 열린 알림) */
  screenText(q: string): string {
    const parts: string[] = [];
    const ov = overview(this.e);
    parts.push(`[공정 요약]\n${plain(ov.parts)}`);
    const r = respond(this.e, q);
    const rt = plain(r.parts);
    if (rt !== plain(ov.parts)) parts.push(`[질문 관련 화면 정보]\n${rt}`);
    const req = this.e.pendingRequests();
    parts.push(`[승인 대기]\n${req.length ? req.slice(0, 3).map((x) => `요청 #${x.id}: ${x.label} ${fx(x.from, x.d)} → ${fx(x.to, x.d)} ${x.unit} · 허용 범위 ${fx(x.range[0], x.d)} ~ ${fx(x.range[1], x.d)} (${x.inside ? '안' : '밖'}) · 상태 ${x.status === 'field' ? '현장 확인' : '승인 대기'}`).join('\n') : '없음'}`);
    const al = this.e.openAlerts().slice(0, 4);
    if (al.length) parts.push(`[열린 알림]\n${al.map((a) => `- ${a.title}: ${plain([alertCard(this.e, a)]).split('\n').slice(1).join(' / ')}`).join('\n')}`);
    return parts.join('\n\n').slice(0, 3800);
  }

  private history() {
    const h: Array<{ role: string; content: string }> = [];
    for (const m of this.msgs) {
      if (m.who === 'me' && m.text) h.push({ role: 'user', content: m.text });
      else if (m.llm) h.push({ role: 'assistant', content: m.llm.answer });
    }
    if (h.length && h[h.length - 1].role === 'user') h.pop();
    return h.slice(-6);
  }

  private push(m: Omit<ChatMessage, 'id' | 'at'>): ChatMessage {
    const msg = { ...m, id: ++this.seq, at: Date.now() };
    this.msgs.push(msg);
    if (this.msgs.length > 40) this.msgs.splice(0, this.msgs.length - 40);
    return msg;
  }

  greet() { if (!this.msgs.length) this.push({ who: 'bot', reply: overview(this.e) }); }

  ask(q0: string) {
    const q = q0.trim();
    if (!q) return;
    const history = this.history();
    this.push({ who: 'me', text: q });
    const rule = respond(this.e, q);
    if (!this.up) {
      this.push({ who: 'bot', reply: rule, note: '에이전트 연결 서버 꺼짐 · 화면 규칙 답' });
      this.e.emit();
      return;
    }
    const m = this.push({ who: 'bot', waiting: true, reply: rule });
    this.e.emit();
    const t0 = performance.now();
    askAgent({ q, screen: this.screenText(q), view: this.ctxLabel(), history: [...history] })
      .then((j) => {
        const sec = ((performance.now() - t0) / 1000).toFixed(1);
        const GUARD: Record<string, string> = { canned: '규칙 답(정해진 답)', blocked: '규칙 위반 답 막음', notes: '규칙 확인 적용' };
        const src = [j.notes?.length ? `설명 ${j.notes.join('·')}` : '', j.n_facts ? `지식 관계 ${j.n_facts}줄` : '', (j.guard && GUARD[j.guard]) || ''].filter(Boolean).join(' · ');
        m.llm = { answer: j.answer || '', meta: `${j.model || '언어모델'} · ${sec}초${src ? ` · 근거 ${src}` : ''}` };
      })
      .catch((err: Error) => { m.note = `언어모델 연결 안 됨(${err.message}) · 화면 규칙 답`; })
      .finally(() => { m.waiting = false; m.at = Date.now(); this.e.emit(); });
  }

  clear() { this.msgs = []; this.e.emit(); }
}

