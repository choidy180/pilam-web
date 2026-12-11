'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import styled, { css } from 'styled-components';
import { toneColors, type Tone } from '@/theme/theme';
import { Icon, type IconName } from './Icon';

// 공통 화면 부품. 규칙: 제목 바로 위 · 아래에 설명 문장이나 작은 라벨을 두지 않는다(설명은 본문 · 하단 안내로).

// ── 페이지 머리 ──
export const PageHead = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  margin-bottom: 20px;
`;
export const PageTitle = styled.h1`
  font-size: 22px; font-weight: 700; letter-spacing: -0.01em; color: ${({ theme }) => theme.color.text};
`;
export const Row = styled.div<{ $gap?: number; $wrap?: boolean; $align?: string; $justify?: string }>`
  display: flex; align-items: ${({ $align }) => $align || 'center'}; justify-content: ${({ $justify }) => $justify || 'flex-start'};
  gap: ${({ $gap }) => $gap ?? 8}px; ${({ $wrap }) => ($wrap ? 'flex-wrap: wrap;' : '')}
`;
export const Stack = styled.div<{ $gap?: number }>`
  display: flex; flex-direction: column; gap: ${({ $gap }) => $gap ?? 12}px; min-width: 0;
`;
export const Grid = styled.div<{ $cols?: string; $gap?: number; $min?: number }>`
  display: grid; gap: ${({ $gap }) => $gap ?? 16}px;
  grid-template-columns: ${({ $cols, $min }) => $cols || `repeat(auto-fill, minmax(${$min ?? 220}px, 1fr))`};
  min-width: 0;
  @media (max-width: 1100px) { grid-template-columns: ${({ $min }) => `repeat(auto-fill, minmax(${$min ?? 220}px, 1fr))`}; }
`;

// ── 카드 ──
export const Card = styled.section<{ $pad?: number }>`
  background: ${({ theme }) => theme.color.surface};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  box-shadow: ${({ theme }) => theme.shadow.card};
  padding: ${({ $pad }) => $pad ?? 20}px;
  min-width: 0;
`;
const CardHeadBox = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; min-height: 28px;
`;
export const CardTitle = styled.h2`
  font-size: 15px; font-weight: 700; color: ${({ theme }) => theme.color.text}; letter-spacing: -0.005em;
`;
export function CardHead({ title, right }: { title: ReactNode; right?: ReactNode }) {
  return (
    <CardHeadBox>
      <CardTitle>{title}</CardTitle>
      {right ? <Row $gap={8}>{right}</Row> : null}
    </CardHeadBox>
  );
}

/** 카드 하단 안내(출처 · 한계 · 참고) */
export const Note = styled.p`
  margin-top: 14px; padding-top: 12px; border-top: 1px dashed ${({ theme }) => theme.color.border};
  font-size: 13px; color: ${({ theme }) => theme.color.textMute}; line-height: 1.6;
`;
export const Muted = styled.span`
  color: ${({ theme }) => theme.color.textMute};
`;
export const Text = styled.p<{ $size?: number; $mute?: boolean }>`
  font-size: ${({ $size }) => $size ?? 13.5}px; color: ${({ theme, $mute }) => ($mute ? theme.color.textMute : theme.color.textSub)}; line-height: 1.6;
`;
export const SectionTitle = styled.h3`
  font-size: 13px; font-weight: 700; color: ${({ theme }) => theme.color.textSub}; margin: 18px 0 10px;
`;

// ── 배지 ──
const BadgeBox = styled.span<{ $tone: Tone; $dot?: boolean }>`
  display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
  padding: 2px 9px; border-radius: ${({ theme }) => theme.radius.pill};
  font-size: 13px; font-weight: 600; line-height: 18px;
  background: ${({ theme, $tone }) => toneColors(theme, $tone).bg};
  color: ${({ theme, $tone }) => toneColors(theme, $tone).fg};
  i { width: 6px; height: 6px; border-radius: 50%; background: ${({ theme, $tone }) => toneColors(theme, $tone).dot}; }
`;
export function Badge({ tone = 'neutral', dot, children, title }: { tone?: Tone; dot?: boolean; children: ReactNode; title?: string }) {
  return <BadgeBox $tone={tone} $dot={dot} title={title}>{dot ? <i /> : null}{children}</BadgeBox>;
}

// ── 버튼 ──
type BtnVariant = 'primary' | 'secondary' | 'danger' | 'warning' | 'ghost';
const btnCss = css<{ $v?: BtnVariant; $size?: 'sm' | 'md'; $block?: boolean }>`
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;
  height: ${({ $size }) => ($size === 'sm' ? 30 : 36)}px; padding: 0 ${({ $size }) => ($size === 'sm' ? 10 : 14)}px;
  border-radius: ${({ theme }) => theme.radius.md}; font-size: ${({ $size }) => ($size === 'sm' ? 12.5 : 13.5)}px; font-weight: 600;
  border: 1px solid transparent; transition: background .15s, border-color .15s, color .15s;
  ${({ $block }) => ($block ? 'width: 100%;' : '')}
  ${({ theme, $v }) => {
    const c = theme.color;
    switch ($v) {
      case 'primary': return css`background: ${c.primary}; color: #fff; &:hover:not(:disabled) { background: ${c.primaryHover}; }`;
      case 'danger': return css`background: ${c.surface}; color: ${c.dangerText}; border-color: #F3C4C4; &:hover:not(:disabled) { background: ${c.dangerSoft}; }`;
      case 'warning': return css`background: ${c.warningSoft}; color: ${c.warningText}; border-color: #F6D9AE; &:hover:not(:disabled) { background: #FDE8C8; }`;
      case 'ghost': return css`background: transparent; color: ${c.textSub}; &:hover:not(:disabled) { background: ${c.neutralSoft}; }`;
      default: return css`background: ${c.surface}; color: ${c.text}; border-color: ${c.border}; &:hover:not(:disabled) { border-color: ${c.borderStrong}; background: ${c.surfaceAlt}; }`;
    }
  }}
  &:disabled { opacity: .5; cursor: not-allowed; }
`;
export const Button = styled.button.attrs<{ type?: string }>((p) => ({ type: p.type || 'button' }))<{ $v?: BtnVariant; $size?: 'sm' | 'md'; $block?: boolean }>`${btnCss}`;
export const ButtonLink = styled(Link)<{ $v?: BtnVariant; $size?: 'sm' | 'md'; $block?: boolean }>`${btnCss}`;

export function IconButton({ icon, label, onClick, active }: { icon: IconName; label: string; onClick?: () => void; active?: boolean }) {
  return (
    <IconBtn type="button" aria-label={label} title={label} onClick={onClick} $active={active}>
      <Icon name={icon} size={17} />
    </IconBtn>
  );
}
const IconBtn = styled.button<{ $active?: boolean }>`
  width: 34px; height: 34px; display: inline-grid; place-items: center; border-radius: ${({ theme }) => theme.radius.md};
  border: 1px solid ${({ theme }) => theme.color.border}; background: ${({ theme, $active }) => ($active ? theme.color.primarySoft : theme.color.surface)};
  color: ${({ theme, $active }) => ($active ? theme.color.primaryText : theme.color.textSub)};
  &:hover { border-color: ${({ theme }) => theme.color.borderStrong}; }
`;

// ── 세그먼트 선택 ──
const SegBox = styled.div`
  display: inline-flex; padding: 3px; gap: 2px; border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.neutralSoft}; flex-wrap: wrap;
`;
const SegBtn = styled.button<{ $on: boolean; $dim?: boolean }>`
  border: 0; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;
  background: ${({ theme, $on }) => ($on ? theme.color.surface : 'transparent')};
  color: ${({ theme, $on, $dim }) => ($on ? theme.color.primaryText : $dim ? theme.color.textMute : theme.color.textSub)};
  box-shadow: ${({ $on }) => ($on ? '0 1px 2px rgba(16,24,40,.08)' : 'none')};
  i { width: 6px; height: 6px; border-radius: 50%; background: ${({ theme, $dim }) => ($dim ? '#C3C9D4' : theme.color.primary)}; }
`;
export function Segmented<T extends string>({ items, value, onChange, label }: { items: Array<{ value: T; label: ReactNode; dot?: boolean; dim?: boolean; title?: string }>; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <SegBox role="tablist" aria-label={label}>
      {items.map((it) => (
        <SegBtn key={it.value} role="tab" aria-selected={it.value === value} $on={it.value === value} $dim={it.dim} title={it.title} onClick={() => onChange(it.value)}>
          {it.dot ? <i /> : null}{it.label}
        </SegBtn>
      ))}
    </SegBox>
  );
}

// ── 키-값 목록 ──
export const KV = styled.dl`
  display: grid; grid-template-columns: minmax(110px, max-content) 1fr; gap: 8px 16px; margin: 0; font-size: 14px;
  dt { color: ${({ theme }) => theme.color.textSub}; font-weight: 500; }
  dd { margin: 0; color: ${({ theme }) => theme.color.text}; min-width: 0; overflow-wrap: anywhere; }
`;

// ── 표 ──
export const TableWrap = styled.div`
  overflow-x: auto; margin: 0 -4px; padding: 0 4px;
`;
export const Table = styled.table`
  width: 100%; font-size: 13px;
  th { text-align: left; font-weight: 600; font-size: 13px; color: ${({ theme }) => theme.color.textSub}; padding: 9px 10px; background: ${({ theme }) => theme.color.surfaceAlt}; border-bottom: 1px solid ${({ theme }) => theme.color.border}; white-space: nowrap; }
  th:first-child { border-top-left-radius: 8px; } th:last-child { border-top-right-radius: 8px; }
  td { padding: 10px; border-bottom: 1px solid ${({ theme }) => theme.color.border}; color: ${({ theme }) => theme.color.text}; white-space: nowrap; }
  tbody tr:last-child td { border-bottom: 0; }
  tr[data-click] { cursor: pointer; }
  tr[data-click]:hover td { background: ${({ theme }) => theme.color.surfaceAlt}; }
  tr[data-on='1'] td { background: ${({ theme }) => theme.color.primarySoft}; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
`;

// ── 빈 상태 ──
const EmptyBox = styled.div`
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 8px;
  padding: 28px 16px; color: ${({ theme }) => theme.color.textMute}; font-size: 13px;
  svg { color: ${({ theme }) => theme.color.borderStrong}; }
  b { color: ${({ theme }) => theme.color.textSub}; font-size: 14px; }
`;
export function Empty({ icon = 'inbox', title, children }: { icon?: IconName; title: ReactNode; children?: ReactNode }) {
  return (
    <EmptyBox>
      <Icon name={icon} size={28} />
      <b>{title}</b>
      {children ? <div>{children}</div> : null}
    </EmptyBox>
  );
}

// ── 목록 줄(눌러서 이동) ──
export const ListLink = styled(Link)<{ $on?: boolean }>`
  display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: ${({ theme }) => theme.radius.md};
  border: 1px solid ${({ theme, $on }) => ($on ? theme.color.primary : theme.color.border)};
  background: ${({ theme, $on }) => ($on ? theme.color.primarySoft : theme.color.surface)};
  & + & { margin-top: 8px; }
  &:hover { border-color: ${({ theme }) => theme.color.borderStrong}; }
`;
export const ListButton = styled.button<{ $on?: boolean }>`
  display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: ${({ theme }) => theme.radius.md}; width: 100%; text-align: left;
  border: 1px solid ${({ theme, $on }) => ($on ? theme.color.primary : theme.color.border)};
  background: ${({ theme, $on }) => ($on ? theme.color.primarySoft : theme.color.surface)};
  & + & { margin-top: 8px; }
  &:hover { border-color: ${({ theme }) => theme.color.borderStrong}; }
`;

// ── 이력(시각 + 내용) ──
export const Timeline = styled.ol`
  list-style: none; display: flex; flex-direction: column; gap: 0;
  li { display: grid; grid-template-columns: 64px 1fr; gap: 10px; padding: 8px 0; border-bottom: 1px solid ${({ theme }) => theme.color.border}; font-size: 13px; color: ${({ theme }) => theme.color.text}; }
  li:last-child { border-bottom: 0; }
  time { color: ${({ theme }) => theme.color.textMute}; font-variant-numeric: tabular-nums; font-size: 13px; }
  .who { color: ${({ theme }) => theme.color.textMute}; margin-left: 6px; font-size: 13px; }
`;

// ── 상태 점 ──
export const Dot = styled.i<{ $tone: Tone }>`
  display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: none;
  background: ${({ theme, $tone }) => toneColors(theme, $tone).dot};
`;

// ── 진행 막대 ──
export const Progress = styled.div<{ $pct: number; $tone?: Tone }>`
  height: 6px; border-radius: 99px; background: ${({ theme }) => theme.color.neutralSoft}; overflow: hidden;
  &::after { content: ''; display: block; height: 100%; width: ${({ $pct }) => Math.max(0, Math.min(100, $pct))}%; background: ${({ theme, $tone }) => toneColors(theme, $tone || 'primary').dot}; border-radius: 99px; transition: width .4s; }
`;

/** 큰 수치 + 단위 */
export const BigNum = styled.div<{ $tone?: Tone }>`
  font-size: 26px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15;
  color: ${({ theme, $tone }) => ($tone ? toneColors(theme, $tone).fg : theme.color.text)};
  small { font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.textMute}; margin-left: 3px; }
`;
