import type { NextRequest } from 'next/server';
import { AGENT_BASE } from '@/lib/server/config';

// 에이전트 연결 서버 프록시: POST /api/agent/ask → {PILAM_AGENT_BASE}/ask
// 본문 {q, screen, view, history} 그대로 보냄. 로컬 언어모델이 느려서 시간 제한을 넉넉히 둔다.
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const res = await fetch(`${AGENT_BASE}/ask`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: await req.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(180000),
    });
    const body = await res.arrayBuffer();
    return new Response(body, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json' } });
  } catch (e) {
    const timeout = e instanceof Error && e.name === 'TimeoutError';
    return Response.json({ error: timeout ? '에이전트 응답 시간 초과' : '에이전트 연결 서버에 연결하지 못함' }, { status: timeout ? 504 : 502 });
  }
}
