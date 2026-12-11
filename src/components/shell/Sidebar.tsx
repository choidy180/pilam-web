'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styled, { css } from 'styled-components';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useEngine } from '@/state/EngineProvider';

const Aside = styled.aside`
  position: fixed; inset: 0 auto 0 0; width: ${({ theme }) => theme.size.sidebar}; z-index: 30;
  background: ${({ theme }) => theme.color.surface}; border-right: 1px solid ${({ theme }) => theme.color.border};
  display: flex; flex-direction: column; padding: 18px 14px;
  @media (max-width: 1000px) { width: 72px; padding: 18px 10px; }
`;
const Brand = styled(Link)`
  display: flex; align-items: center; gap: 10px; padding: 4px 8px 22px;
  b { font-size: 16px; font-weight: 800; letter-spacing: -0.01em; color: ${({ theme }) => theme.color.text}; white-space: nowrap; }
  @media (max-width: 1000px) { b { display: none; } justify-content: center; padding: 4px 0 22px; }
`;
const Logo = styled.span`
  width: 34px; height: 34px; border-radius: 10px; flex: none; display: grid; place-items: center;
  background: linear-gradient(135deg, #3563E9, #5B8CFF); color: #fff; font-weight: 800; font-size: 13px; letter-spacing: -0.02em;
`;
const Nav = styled.nav`
  display: flex; flex-direction: column; gap: 2px;
`;
const Item = styled(Link)<{ $on: boolean; $muted?: boolean }>`
  display: flex; align-items: center; gap: 11px; height: 40px; padding: 0 12px; border-radius: ${({ theme }) => theme.radius.md};
  font-size: 14px; font-weight: 600; color: ${({ theme, $muted }) => ($muted ? theme.color.textMute : theme.color.textSub)}; white-space: nowrap;
  svg { flex: none; }
  span.l { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  &:hover { background: ${({ theme }) => theme.color.surfaceAlt}; color: ${({ theme }) => theme.color.text}; }
  ${({ $on, theme }) => $on && css`
    background: ${theme.color.primarySoft}; color: ${theme.color.primaryText};
    &:hover { background: ${theme.color.primarySoft}; color: ${theme.color.primaryText}; }
  `}
  @media (max-width: 1000px) { justify-content: center; padding: 0; span.l, em { display: none; } }
`;
const Count = styled.em<{ $tone: 'warn' | 'alarm' | 'primary' }>`
  font-style: normal; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 99px; display: inline-grid; place-items: center;
  font-size: 12.5px; font-weight: 700;
  background: ${({ theme, $tone }) => ($tone === 'alarm' ? theme.color.dangerSoft : $tone === 'warn' ? theme.color.warningSoft : theme.color.primarySoft)};
  color: ${({ theme, $tone }) => ($tone === 'alarm' ? theme.color.dangerText : $tone === 'warn' ? theme.color.warningText : theme.color.primaryText)};
`;
const Divider = styled.hr`
  border: 0; border-top: 1px solid ${({ theme }) => theme.color.border}; margin: 12px 6px;
`;
const Foot = styled.div`
  margin-top: auto; padding: 12px; border-radius: ${({ theme }) => theme.radius.md}; background: ${({ theme }) => theme.color.surfaceAlt};
  font-size: 13px; color: ${({ theme }) => theme.color.textMute}; line-height: 1.6;
  b { color: ${({ theme }) => theme.color.textSub}; font-weight: 700; }
  @media (max-width: 1000px) { display: none; }
`;

interface NavDef { href: string; label: string; icon: IconName; match: (p: string) => boolean; count?: () => { n: number; tone: 'warn' | 'alarm' | 'primary' } | null; muted?: boolean }

export function Sidebar() {
  const pathname = usePathname() || '/';
  const e = useEngine();
  const pending = e.pendingRequests().length;
  const open = e.openAlerts();
  const items: NavDef[] = [
    { href: '/', label: '개요', icon: 'overview', match: (p) => p === '/' },
    { href: '/approval', label: '승인·조치', icon: 'approval', match: (p) => p.startsWith('/approval'), count: () => (pending ? { n: pending, tone: 'warn' } : null) },
    { href: '/work', label: '설비 작업', icon: 'work', match: (p) => p.startsWith('/work') },
    { href: '/flow', label: '흐름', icon: 'flow', match: (p) => p.startsWith('/flow') },
    { href: '/models', label: '모델', icon: 'models', match: (p) => p.startsWith('/models') },
    { href: '/agent', label: '에이전트', icon: 'agent', match: (p) => p.startsWith('/agent') },
    { href: '/alerts', label: '알림', icon: 'bell', match: (p) => p.startsWith('/alerts'), count: () => (open.length ? { n: open.length, tone: open.some((a) => a.level === 'alarm') ? 'alarm' : 'warn' } : null) },
    { href: '/products', label: '제품 검색', icon: 'search', match: (p) => p.startsWith('/products') },
  ];
  const later: NavDef[] = [
    { href: '/factory', label: '3D 공장 화면', icon: 'factory', match: (p) => p.startsWith('/factory'), muted: true },
    { href: '/video', label: '현장 영상', icon: 'video', match: (p) => p.startsWith('/video'), muted: true },
  ];
  const render = (it: NavDef) => {
    const c = it.count?.();
    return (
      <Item key={it.href} href={it.href} $on={it.match(pathname)} $muted={it.muted} title={it.label} aria-current={it.match(pathname) ? 'page' : undefined}>
        <Icon name={it.icon} size={19} />
        <span className="l">{it.label}</span>
        {c ? <Count $tone={c.tone}>{c.n}</Count> : it.muted ? <Icon name="lock" size={14} /> : null}
      </Item>
    );
  };
  return (
    <Aside>
      <Brand href="/" aria-label="PI-LAM 공정 관제 개요"><Logo>PL</Logo><b>PI-LAM 공정 관제</b></Brand>
      <Nav aria-label="화면">{items.map(render)}</Nav>
      <Divider />
      <Nav aria-label="연결 예정 화면">{later.map(render)}</Nav>
      <Foot>
        <b>{e.conn.envLabel}</b> 데이터로 사출 10·7호기를 보여 줍니다. 냉각 PINN v0 시험판 값이라 성과 근거가 아닙니다.
      </Foot>
    </Aside>
  );
}
