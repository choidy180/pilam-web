'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { Icon } from '@/components/ui/Icon';
import { Button, IconButton, Segmented } from '@/components/ui/primitives';
import { FEED_MACHINES } from '@/lib/domain/machines';
import { clock } from '@/lib/format';
import { useEngine, useTick } from '@/state/EngineProvider';

const Bar = styled.header`
  position: sticky; top: 0; z-index: 20; height: ${({ theme }) => theme.size.topbar};
  display: flex; align-items: center; gap: 14px; padding: 0 28px;
  background: rgba(244, 246, 250, 0.88); backdrop-filter: blur(8px);
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  @media (max-width: 1000px) { padding: 0 16px; }
`;
const Search = styled.form`
  flex: 1; max-width: 420px; position: relative;
  svg { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: ${({ theme }) => theme.color.textMute}; }
  input {
    width: 100%; height: 38px; border-radius: ${({ theme }) => theme.radius.md}; border: 1px solid ${({ theme }) => theme.color.border};
    background: ${({ theme }) => theme.color.surface}; padding: 0 12px 0 36px; font-size: 13.5px; outline: none;
  }
  input:focus { border-color: ${({ theme }) => theme.color.primary}; box-shadow: 0 0 0 3px ${({ theme }) => theme.color.primarySoft}; }
`;
const Right = styled.div`
  margin-left: auto; display: flex; align-items: center; gap: 10px;
`;
const Pill = styled.div<{ $tone: 'ok' | 'warn' | 'bad' | 'idle' }>`
  display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px; border-radius: 99px; white-space: nowrap;
  background: ${({ theme }) => theme.color.surface}; border: 1px solid ${({ theme }) => theme.color.border}; font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.textSub};
  i { width: 8px; height: 8px; border-radius: 50%; background: ${({ theme, $tone }) => ($tone === 'ok' ? theme.color.success : $tone === 'warn' ? theme.color.warning : $tone === 'bad' ? theme.color.danger : '#B5BCC8')}; }
`;
const Clock = styled.div`
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 14px; color: ${({ theme }) => theme.color.text}; min-width: 68px; text-align: right;
`;
const AgentBtn = styled.button<{ $on: boolean }>`
  display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: 99px; font-size: 13px; font-weight: 700;
  border: 1px solid ${({ theme, $on }) => ($on ? theme.color.primary : theme.color.border)};
  background: ${({ theme, $on }) => ($on ? theme.color.primary : theme.color.surface)}; color: ${({ theme, $on }) => ($on ? '#fff' : theme.color.primaryText)};
`;

export function TopBar() {
  const e = useEngine();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useTick(1000, mounted);

  // 단축키: / = 에이전트 열기, Esc = 닫기
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (ev.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag)) { ev.preventDefault(); e.setAgentOpen(true); }
      if (ev.key === 'Escape' && e.agentOpen) e.setAgentOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [e]);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const v = q.trim();
    if (!v) return;
    const hits = e.search(v);
    router.push(hits.length === 1 ? `/products?id=${encodeURIComponent(hits[0].id)}` : `/products?q=${encodeURIComponent(v)}`);
  };

  const c = e.conn;
  let tone: 'ok' | 'warn' | 'bad' | 'idle' = 'idle', text = '연결 확인 중', title = '';
  if (c.mode === 'live') {
    tone = c.feedOk ? 'ok' : 'bad';
    text = c.feedOk ? `실시간 · ${String(c.feedNow || '').slice(11, 19)}` : `실시간 · ${c.lastError || '연결 대기'}`;
    title = '10·7호기 Shot = 플랫폼 서버 control-feed(3초마다)';
  } else if (c.mode === 'replay') {
    const m0 = FEED_MACHINES[0];
    const r = e.rec(e.shots(m0.id)[0]);
    tone = c.paused ? 'idle' : 'warn';
    text = `재생${r?.pos ? ` · ${m0.no}호기 ${r.pos.k + 1}/${r.pos.n}${r.pos.loop ? ` · ${r.pos.loop + 1}회째` : ''}` : ''}${c.paused ? ' · 멈춤' : ''}`;
    title = `재생 자료(${c.meta.source || 'replay_l0.js'})를 차례로 붙임 · 플랫폼 서버가 없어서 재생으로 시작`;
  } else if (c.mode === 'error') { tone = 'bad'; text = '재생 자료 없음'; title = c.lastError || ''; }

  return (
    <Bar>
      <Search role="search" onSubmit={submit}>
        <Icon name="search" size={16} />
        <input value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="제품 ID 검색 (예: P10-1126-42286)" aria-label="제품 ID 검색" autoComplete="off" />
      </Search>
      <Right>
        {c.mode === 'replay' ? (
          <>
            <IconButton icon={c.paused ? 'play' : 'pause'} label={c.paused ? '재생 계속' : '재생 멈춤'} onClick={() => e.setPaused(!c.paused)} />
            <Segmented label="재생 빠르기" value={String(c.speed) as '1' | '3'} onChange={(v) => e.setSpeed(v === '3' ? 3 : 1)} items={[{ value: '1', label: '1×' }, { value: '3', label: '3×' }]} />
            {c.liveAvailable ? <Button $size="sm" $v="primary" onClick={() => e.switchMode('live')}>실시간으로 전환</Button> : null}
          </>
        ) : null}
        <Pill $tone={tone} title={title}><i />{text}</Pill>
        <AgentBtn $on={e.agentOpen} onClick={() => e.setAgentOpen(!e.agentOpen)} title="통합 에이전트 (단축키 /)"><Icon name="agent" size={16} />에이전트</AgentBtn>
        <Clock suppressHydrationWarning>{mounted ? clock(Date.now()) : ''}</Clock>
      </Right>
    </Bar>
  );
}
