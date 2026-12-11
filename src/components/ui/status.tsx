'use client';

import styled from 'styled-components';
import type { ReactNode } from 'react';
import type { Tone } from '@/theme/theme';
import { toneColors } from '@/theme/theme';
import { Icon, type IconName } from './Icon';
import { Badge } from './primitives';

// 상태 → 배지 색 · 이름. 화면마다 같은 말과 색을 쓰게 한 곳에 모음.

export const judgeTone = (j: string | undefined | null): Tone => (j === '여유' ? 'success' : j === '빠듯' ? 'warning' : j === '부족' ? 'danger' : 'neutral');
export function JudgeBadge({ judge }: { judge?: string | null }) {
  return <Badge tone={judgeTone(judge)} dot>{judge || '값 없음'}</Badge>;
}

export const REQ_KO: Record<string, [string, Tone]> = {
  requested: ['승인 대기', 'warning'], field: ['현장 확인 중', 'primary'], approved: ['승인 · 적용', 'success'], rejected: ['반려', 'neutral'],
};
export function ReqBadge({ status }: { status: string }) {
  const [t, tone] = REQ_KO[status] || [status, 'neutral' as Tone];
  return <Badge tone={tone} dot>{t}</Badge>;
}

export const EQ_KO: Record<string, [string, Tone]> = { run: ['가동', 'success'], warn: ['주의', 'warning'], alarm: ['이상', 'danger'], off: ['미연결', 'neutral'] };
export function EqBadge({ level }: { level: string }) {
  const [t, tone] = EQ_KO[level] || [level, 'neutral' as Tone];
  return <Badge tone={tone} dot>{t}</Badge>;
}

export function LevelBadge({ level }: { level: 'warn' | 'alarm' }) {
  return <Badge tone={level === 'alarm' ? 'danger' : 'warning'}>{level === 'alarm' ? '이상' : '주의'}</Badge>;
}

export function AlertStateBadge({ done, ack, level }: { done: boolean; ack?: unknown; level: 'warn' | 'alarm' }) {
  if (done) return <Badge tone="neutral">해제</Badge>;
  if (ack) return <Badge tone="primary" dot>조치 중</Badge>;
  return <Badge tone={level === 'alarm' ? 'danger' : 'warning'} dot>조치 필요</Badge>;
}

// ── KPI 카드 ──
const Kpi = styled.div`
  background: ${({ theme }) => theme.color.surface}; border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg}; box-shadow: ${({ theme }) => theme.shadow.card};
  padding: 18px 18px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0;
`;
const KpiTop = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  span { font-size: 13px; color: ${({ theme }) => theme.color.textSub}; font-weight: 600; }
`;
const KpiIcon = styled.div<{ $tone: Tone }>`
  width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; flex: none;
  background: ${({ theme, $tone }) => toneColors(theme, $tone).bg}; color: ${({ theme, $tone }) => toneColors(theme, $tone).dot};
`;
const KpiVal = styled.div<{ $tone?: Tone }>`
  font-size: 28px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1;
  color: ${({ theme, $tone }) => ($tone && $tone !== 'neutral' ? toneColors(theme, $tone).fg : theme.color.text)};
  small { font-size: 14px; font-weight: 600; color: ${({ theme }) => theme.color.textMute}; margin-left: 4px; }
`;
const KpiFoot = styled.div`
  font-size: 13px; color: ${({ theme }) => theme.color.textMute}; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 18px;
`;

export function KpiCard({ label, value, unit, icon, tone = 'primary', valueTone, foot }: { label: string; value: ReactNode; unit?: string; icon: IconName; tone?: Tone; valueTone?: Tone; foot?: ReactNode }) {
  return (
    <Kpi>
      <KpiTop><span>{label}</span><KpiIcon $tone={tone}><Icon name={icon} size={18} /></KpiIcon></KpiTop>
      <KpiVal $tone={valueTone}>{value}{unit ? <small>{unit}</small> : null}</KpiVal>
      <KpiFoot>{foot}</KpiFoot>
    </Kpi>
  );
}
