import fs from 'node:fs';
import { AGENT_BASE, API_BASE, replayFile } from '@/lib/server/config';
import type { ServiceStatus } from '@/lib/feed/types';

// 시작할 때 화면이 부르는 상태 확인. 늘 200 으로 답해서(연결 실패도 값으로) 브라우저 콘솔에 오류가 남지 않게 한다.
export const dynamic = 'force-dynamic';

async function probeFeed(): Promise<ServiceStatus['feed']> {
  try {
    const r = await fetch(`${API_BASE}/api/pinn/synth/control-feed?last=1`, { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!r.ok) return 'down';
    const j = (await r.json()) as { available?: boolean };
    return j.available ? 'up' : 'not-synth';
  } catch {
    return 'down';
  }
}

async function probeAgent(): Promise<{ agent: ServiceStatus['agent']; agentModel?: string }> {
  try {
    const r = await fetch(`${AGENT_BASE}/health`, { cache: 'no-store', signal: AbortSignal.timeout(1500) });
    if (!r.ok) return { agent: 'down' };
    const j = (await r.json()) as { ok?: boolean; model?: string };
    return j.ok ? { agent: 'up', agentModel: j.model } : { agent: 'down' };
  } catch {
    return { agent: 'down' };
  }
}

export async function GET() {
  const [feed, agent] = await Promise.all([probeFeed(), probeAgent()]);
  const body: ServiceStatus = { feed, ...agent, apiBase: API_BASE, agentBase: AGENT_BASE, replay: fs.existsSync(replayFile()) };
  return Response.json(body, { headers: { 'cache-control': 'no-store' } });
}
