import type { NextConfig } from 'next';

// 플랫폼 API(FastAPI)·에이전트 연결 서버는 CORS가 없으므로 브라우저는 이 Next 서버의 route handler(src/app/api/*)로만 부른다.
// 주소는 .env.local 의 PILAM_API_BASE · PILAM_AGENT_BASE · PILAM_REPLAY_FILE 로 바꾼다(.env.example 참고).
const nextConfig: NextConfig = {
  reactStrictMode: true,
  compiler: { styledComponents: true },
  poweredByHeader: false,
};

export default nextConfig;
