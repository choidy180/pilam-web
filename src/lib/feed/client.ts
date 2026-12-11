import type { AgentAnswer, ControlFeed, ReplayData, ServiceStatus } from './types';

// 브라우저 → 이 Next 서버(route handler) 호출. 플랫폼 API·에이전트는 늘 프록시로만 부른다.

export async function getStatus(): Promise<ServiceStatus> {
  const r = await fetch('/api/status', { cache: 'no-store' });
  return (await r.json()) as ServiceStatus;
}

export async function getFeed(last = 30): Promise<ControlFeed> {
  const r = await fetch(`/api/pinn/synth/control-feed?last=${last}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as ControlFeed;
}

let replayPromise: Promise<ReplayData> | null = null;
/** 재생 자료(약 3 MB)는 한 번만 받는다 */
export function getReplay(): Promise<ReplayData> {
  replayPromise ||= fetch('/api/replay', { cache: 'no-store' }).then(async (r) => {
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
    return j as ReplayData;
  });
  replayPromise.catch(() => { replayPromise = null; });
  return replayPromise;
}

const errMessage = (j: unknown, status: number): string => {
  const d = (j as { detail?: unknown })?.detail;
  if (typeof d === 'string') return d;
  if (d && typeof d === 'object' && 'message' in d && typeof (d as { message: unknown }).message === 'string') return (d as { message: string }).message;
  return `HTTP ${status}`;
};

/** 플랫폼 API 쓰기(승인 요청 · 채택 · 결정). 실패하면 서버가 준 사유로 오류를 던짐 */
export async function postPinn<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(errMessage(j, r.status));
  return j as T;
}

export async function askAgent(body: { q: string; screen: string; view: string; history: Array<{ role: string; content: string }> }): Promise<AgentAnswer> {
  const r = await fetch('/api/agent/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as AgentAnswer;
  if (!r.ok || j.error || !j.answer) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
