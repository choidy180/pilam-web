// 개발용 표본 서버 — 플랫폼 FastAPI(:8730)를 띄울 수 없을 때 실시간 모드 · 프록시 경로를 확인하려고 씀.
// 05_API표본/control-feed_표본_20261126.json 을 그대로 돌려주고, 승인 요청 · 채택 · 결정 POST 를 받아 메모리에만 기록한다.
// 진짜 플랫폼이 아니다: Shot 은 늘지 않고(표본 5개 고정), 후보 · 판정 규칙도 흉내만 낸다. env_label 을 '표본 JSON(mock-feed)'로 바꿔 화면에 드러낸다.
//
//   npm run mock:feed                 → :8730 (플랫폼 API 자리)
//   MOCK_AGENT=1 npm run mock:feed    → :8740 에 에이전트 연결 서버 흉내(/health, /ask)도 함께
//
// 의존성 없음(Node 내장 http 만 씀).

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SAMPLE = process.env.PILAM_SAMPLE_FILE || resolve(here, '..', '..', '05_API표본', 'control-feed_표본_20261126.json');
const PORT = Number(process.env.PORT || 8730);
const AGENT_PORT = Number(process.env.AGENT_PORT || 8740);

const sample = JSON.parse(readFileSync(SAMPLE, 'utf8'));
const M10 = sample.machines['SSD-MC10'];
const requests = []; // 이 서버가 받은 승인 요청(표본 요청 앞에 붙임)
const logs = [];
let seq = 0;

const hm = () => new Date().toTimeString().slice(0, 5);
const day = () => new Date().toISOString().slice(0, 10);
const findCand = (uid) => {
  for (const [shotUid, list] of Object.entries(M10.cands || {})) {
    const c = list.find((x) => x.uid === uid);
    if (c) return { c, shotUid };
  }
  return null;
};
const shotOf = (shotUid) => M10.rows.find((r) => r.id === shotUid)?.c;
const log = (kind, text, shot) => logs.unshift({ t: hm(), kind, text, shot: shot != null ? String(shot) : undefined, day: day(), machine: '10호기', source: 'mock-feed', op_origin: 'mock' });

function send(res, status, body) {
  const s = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'x-pilam-mock': '1', 'access-control-allow-origin': '*' });
  res.end(s);
}
const fail = (res, status, error_code, message) => send(res, status, { detail: { error_code, message } });

function readBody(req) {
  return new Promise((ok) => {
    let b = '';
    req.on('data', (d) => { b += d; });
    req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { ok({}); } });
  });
}

function feed(last) {
  const out = structuredClone(sample);
  out.now = new Date().toISOString().slice(0, 19);
  out.env_label = '표본 JSON(mock-feed)';
  out.meta = { ...out.meta, source: 'pilam-web/scripts/mock-feed.mjs (05_API표본 그대로)' };
  for (const m of Object.values(out.machines)) if (m?.rows) m.rows = m.rows.slice(-last);
  const f = out.machines['SSD-MC10'].flow;
  f.requests = [...requests, ...f.requests];
  f.logs = [...logs, ...f.logs];
  return out;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  const p = url.pathname;
  console.log(`${new Date().toTimeString().slice(0, 8)} ${req.method} ${p}${url.search}`);
  if (req.method === 'OPTIONS') return send(res, 204, {});

  if (req.method === 'GET' && p === '/api/pinn/synth/control-feed') {
    const last = Math.max(1, Math.min(200, Number(url.searchParams.get('last') || 30)));
    return send(res, 200, feed(last));
  }

  let m;
  if (req.method === 'POST' && (m = p.match(/^\/api\/pinn\/candidates\/([^/]+)\/request$/))) {
    const b = await readBody(req);
    const hit = findCand(decodeURIComponent(m[1]));
    if (!hit) return fail(res, 404, 'not_found', `후보 없음: ${m[1]}`);
    const { c, shotUid } = hit;
    const approval_id = `MOCK-APR-${++seq}`;
    requests.unshift({
      id: `${shotUid}:${c.id}`, approval_id, candidate_uid: c.uid, machine: '10호기', cand: c.id, title: c.title, label: c.label,
      from: c.from, to: c.to, unit: c.unit, d: c.d ?? 1, lo: c.lo, hi: c.hi, effect: c.effect, basis: c.basis, unc: c.unc,
      memo: b.memo || '', reason: null, t: hm(), day: day(), shot: String(shotOf(shotUid) ?? ''), status: 'requested',
    });
    log('승인 요청', `후보 ${c.id} ${c.label} ${c.from} → ${c.to} ${c.unit} · ${b.role || 'operator'}`, shotOf(shotUid));
    return send(res, 200, { approval_id });
  }

  if (req.method === 'POST' && (m = p.match(/^\/api\/pinn\/candidates\/([^/]+)\/adopt$/))) {
    const b = await readBody(req);
    const hit = findCand(decodeURIComponent(m[1]));
    if (!hit) return fail(res, 404, 'not_found', `후보 없음: ${m[1]}`);
    if (!hit.c.inRange) return fail(res, 409, 'approval_required', '허용 범위 밖 후보는 엔지니어 승인이 필요함');
    const command_id = `MOCK-CMD-${++seq}`;
    log('채택', `후보 ${hit.c.id} ${hit.c.label} ${hit.c.from} → ${hit.c.to} ${hit.c.unit} · 적용 지시 ${command_id} · ${b.role || 'operator'}`, shotOf(hit.shotUid));
    return send(res, 200, { command_id });
  }

  if (req.method === 'POST' && (m = p.match(/^\/api\/pinn\/requests\/([^/]+)\/decision$/))) {
    const b = await readBody(req);
    const ST = { approve: 'approved', reject: 'rejected', site_check: 'site', hold: 'held' };
    if (!ST[b.decision]) return fail(res, 422, 'bad_decision', String(b.decision));
    const r = requests.find((x) => x.approval_id === decodeURIComponent(m[1]));
    if (!r) return fail(res, 404, 'not_found', `승인 요청 없음: ${m[1]}`);
    r.status = ST[b.decision];
    r.reason = b.reason || null;
    r.decidedAt = hm();
    log('결정', `요청 ${r.approval_id} ${r.label} → ${r.status}${b.reason ? ` · ${b.reason}` : ''} · ${b.role || 'engineer'}`, r.shot);
    return send(res, 200, { ok: true });
  }

  return fail(res, 404, 'not_found', `표본 서버에 없는 경로: ${req.method} ${p}`);
});

server.listen(PORT, '127.0.0.1', () => console.log(`mock-feed: http://127.0.0.1:${PORT}/api/pinn/synth/control-feed (표본 ${SAMPLE})`));

if (process.env.MOCK_AGENT === '1') {
  createServer(async (req, res) => {
    const p = new URL(req.url || '/', 'http://x').pathname;
    console.log(`${new Date().toTimeString().slice(0, 8)} [agent] ${req.method} ${p}`);
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true, model: 'mock-agent', onto: 0 });
    if (req.method === 'POST' && p === '/ask') {
      const b = await readBody(req);
      return send(res, 200, {
        answer: `표본 에이전트 답입니다(mock-feed). 받은 질문: **${String(b.q || '').slice(0, 80)}**\n- 화면 문맥: ${b.view || '—'}\n- 화면 근거 ${String(b.screen || '').length}자, 앞선 대화 ${(b.history || []).length}개를 받았습니다.`,
        model: 'mock-agent', ms: 1, notes: [], n_facts: 0, guard: 'notes',
      });
    }
    return send(res, 404, { error: 'not found' });
  }).listen(AGENT_PORT, '127.0.0.1', () => console.log(`mock-agent: http://127.0.0.1:${AGENT_PORT}/health`));
}
