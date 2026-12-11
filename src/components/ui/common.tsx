'use client';

import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import type { UiContext } from '@/lib/domain/engine';
import { Card, Empty, Text } from './primitives';

// 화면 공통: 데이터 준비 전 · 실패 표시, 에이전트 문맥 알림, 제품 ID 링크

/** 엔진이 시작 중이거나 재생 자료를 못 읽었으면 그 상태를 보이고, 준비되면 children */
export function Ready({ children }: { children: ReactNode }) {
  const e = useEngine();
  if (e.conn.mode === 'starting')
    return <Card><Empty icon="refresh" title="데이터 연결 중">플랫폼 API 상태를 확인하고 있습니다.</Empty></Card>;
  if (e.conn.mode === 'error')
    return (
      <Card>
        <Empty icon="warn" title="재생 자료를 읽지 못함">
          <Text>{e.conn.lastError}</Text>
          <Text $mute>플랫폼 API(:8730)가 꺼져 있으면 01_화면/replay_l0.js 를 재생합니다. 파일 위치는 PILAM_REPLAY_FILE 로 바꿀 수 있습니다.</Text>
        </Empty>
      </Card>
    );
  return <>{children}</>;
}

/** 지금 보는 화면을 에이전트 문맥으로 알림(앞 화면의 선택값은 지움) */
export function useUiContext(ctx: UiContext) {
  const e = useEngine();
  const key = JSON.stringify(ctx);
  useEffect(() => {
    e.setUi({ workMid: undefined, workShot: undefined, reqId: undefined, alertId: undefined, productId: undefined, ...(JSON.parse(key) as UiContext) });
  }, [e, key]);
}

export const IdLink = styled(Link)`
  font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.primaryText};
  &:hover { text-decoration: underline; }
`;

export function ProductLink({ id }: { id: string | null | undefined }) {
  if (!id) return <span>—</span>;
  return <IdLink href={`/products?id=${encodeURIComponent(id)}`}>{id}</IdLink>;
}

/** 두 칸 비교 상자(현재 → 추천) */
export const Compare = styled.div`
  display: grid; grid-template-columns: 1fr auto 1fr; gap: 12px; align-items: stretch;
  > div { border: 1px solid ${({ theme }) => theme.color.border}; border-radius: ${({ theme }) => theme.radius.md}; padding: 12px 14px; background: ${({ theme }) => theme.color.surfaceAlt}; }
  > div.to { background: ${({ theme }) => theme.color.primarySoft}; border-color: #C9D6FB; }
  > span { align-self: center; color: ${({ theme }) => theme.color.textMute}; }
  b { display: block; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; margin-top: 2px; }
  small { font-size: 13px; color: ${({ theme }) => theme.color.textMute}; }
  b small { font-size: 13px; margin-left: 3px; }
`;

/** 작은 수치 칸 묶음 */
export const Stat = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border}; border-radius: ${({ theme }) => theme.radius.md}; padding: 12px 14px; min-width: 0;
  > span { display: block; font-size: 13px; color: ${({ theme }) => theme.color.textMute}; }
  > b { display: block; font-size: 19px; font-weight: 700; letter-spacing: -0.01em; margin-top: 3px; font-variant-numeric: tabular-nums; }
  > b small { font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.textMute}; margin-left: 3px; }
  > em { display: block; font-style: normal; font-size: 12.5px; color: ${({ theme }) => theme.color.textMute}; margin-top: 4px; }
`;

/** 접히는 칸 */
export const Fold = styled.details`
  border: 1px solid ${({ theme }) => theme.color.border}; border-radius: ${({ theme }) => theme.radius.md}; margin-top: 14px;
  > summary { cursor: pointer; padding: 11px 14px; font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.textSub}; list-style: none; display: flex; align-items: center; gap: 8px; }
  > summary::-webkit-details-marker { display: none; }
  > summary::before { content: '▸'; color: ${({ theme }) => theme.color.textMute}; transition: transform .15s; }
  &[open] > summary::before { transform: rotate(90deg); }
  > div { padding: 4px 14px 14px; }
`;

/** 칸 안 안내 상자 */
export const Callout = styled.div<{ $tone?: 'info' | 'warn' | 'danger' | 'ok' }>`
  border-radius: ${({ theme }) => theme.radius.md}; padding: 10px 12px; font-size: 13px; line-height: 1.6;
  background: ${({ theme, $tone }) => ($tone === 'warn' ? theme.color.warningSoft : $tone === 'danger' ? theme.color.dangerSoft : $tone === 'ok' ? theme.color.successSoft : theme.color.primarySoft)};
  color: ${({ theme, $tone }) => ($tone === 'warn' ? theme.color.warningText : $tone === 'danger' ? theme.color.dangerText : $tone === 'ok' ? theme.color.successText : theme.color.primaryText)};
  & + & { margin-top: 8px; }
`;
