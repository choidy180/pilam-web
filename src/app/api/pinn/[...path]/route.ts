import type { NextRequest } from 'next/server';
import { API_BASE } from '@/lib/server/config';

// 플랫폼 API 프록시: /api/pinn/* → {PILAM_API_BASE}/api/pinn/*
//   GET  /api/pinn/synth/control-feed?last=30          (3초마다)
//   POST /api/pinn/candidates/{uid}/request · /adopt    (작업자)
//   POST /api/pinn/requests/{approval_id}/decision      (엔지니어)
// 서버 응답(상태 코드·본문)을 그대로 돌려주고, 연결 자체가 안 되면 502 를 준다.
export const dynamic = 'force-dynamic';

async function forward(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = `${API_BASE}/api/pinn/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const isGet = req.method === 'GET';
  try {
    const res = await fetch(url, {
      method: req.method,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: isGet ? undefined : await req.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(isGet ? 5000 : 20000),
    });
    const body = await res.arrayBuffer();
    return new Response(body, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' },
    });
  } catch (e) {
    const timeout = e instanceof Error && e.name === 'TimeoutError';
    return Response.json(
      { detail: { message: timeout ? '플랫폼 API 응답 시간 초과' : '플랫폼 API에 연결하지 못함' }, upstream: API_BASE },
      { status: timeout ? 504 : 502, headers: { 'cache-control': 'no-store' } },
    );
  }
}

export { forward as GET, forward as POST };
