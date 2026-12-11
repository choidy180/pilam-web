'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { PilamEngine } from '@/lib/domain/engine';

// 엔진 하나를 앱 전체가 함께 씀(레이아웃에 두므로 화면을 옮겨도 기록 · 알림 · 승인 상태가 이어짐).
// 주소에 ?mode=live | ?mode=replay 를 붙이면 그 모드로 강제, 없으면 플랫폼 API 상태를 보고 고름.
const Ctx = createContext<PilamEngine | null>(null);

export function EngineProvider({ children }: { children: ReactNode }) {
  const [engine] = useState(() => new PilamEngine());
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get('mode');
    void engine.start(m === 'live' || m === 'replay' ? m : null);
    return () => engine.stop();
  }, [engine]);
  return <Ctx.Provider value={engine}>{children}</Ctx.Provider>;
}

/** 엔진을 쓰고, 엔진 상태가 바뀌면 다시 그림 */
export function useEngine(): PilamEngine {
  const e = useContext(Ctx);
  if (!e) throw new Error('EngineProvider 안에서만 씀');
  useSyncExternalStore(e.subscribe, e.getVersion, () => 0);
  return e;
}

/** 일정 간격으로 다시 그림(시계 · 경과 시간 · 학습 진행 표시용) */
export function useTick(ms: number, on = true): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms, on]);
  return n;
}
