import path from 'node:path';

// 서버(route handler)에서만 쓰는 주소. 브라우저에는 노출하지 않고 프록시로만 부른다.
const trim = (s: string) => s.replace(/\/+$/, '');

export const API_BASE = trim(process.env.PILAM_API_BASE || 'http://127.0.0.1:8730');
export const AGENT_BASE = trim(process.env.PILAM_AGENT_BASE || 'http://127.0.0.1:8740');

/** 재생 자료 파일. 기본 = 이 프로젝트 폴더 옆 01_화면/replay_l0.js(전달 묶음 구조) */
export function replayFile(): string {
  return process.env.PILAM_REPLAY_FILE || path.resolve(/* turbopackIgnore: true */ process.cwd(), '..', '01_화면', 'replay_l0.js');
}
