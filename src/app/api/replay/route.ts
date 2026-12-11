import fs from 'node:fs/promises';
import { replayFile } from '@/lib/server/config';

// 재생 자료: 01_화면/replay_l0.js(window.__PILAM_REPLAY = {...};)를 읽어 JSON 으로 돌려준다.
// 전달 자료 파일은 고치지 않고 그대로 읽기만 한다. 파일을 다시 내보내면(scripts/synth_replay_export.py) 서버를 다시 켜지 않아도 바뀜을 따라간다.
export const dynamic = 'force-dynamic';

let cache: { mtime: number; json: string } | null = null;

export async function GET() {
  const file = replayFile();
  try {
    const st = await fs.stat(file);
    if (!cache || cache.mtime !== st.mtimeMs) {
      const src = await fs.readFile(file, 'utf8');
      const a = src.indexOf('{', src.indexOf('__PILAM_REPLAY'));
      const b = src.lastIndexOf('}');
      if (a < 0 || b < a) throw new Error('재생 자료 형식이 아님');
      const json = src.slice(a, b + 1);
      JSON.parse(json); // 형식 확인
      cache = { mtime: st.mtimeMs, json };
    }
    return new Response(cache.json, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  } catch (e) {
    return Response.json({ error: `재생 자료를 읽지 못함: ${e instanceof Error ? e.message : String(e)}`, file }, { status: 404 });
  }
}
