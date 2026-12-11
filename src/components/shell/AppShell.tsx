'use client';

import type { ReactNode } from 'react';
import styled, { ThemeProvider } from 'styled-components';
import { AgentChat, AgentStatusBadge } from '@/components/agent/AgentChat';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/primitives';
import { theme } from '@/theme/theme';
import { GlobalStyle } from '@/theme/GlobalStyle';
import { EngineProvider, useEngine } from '@/state/EngineProvider';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const Main = styled.div`
  margin-left: ${({ theme }) => theme.size.sidebar}; min-height: 100vh; display: flex; flex-direction: column;
  @media (max-width: 1000px) { margin-left: 72px; }
`;
const Content = styled.main`
  flex: 1; padding: 24px 28px 48px; width: 100%; max-width: 1600px;
  @media (max-width: 1000px) { padding: 18px 16px 40px; }
`;
const Drawer = styled.aside<{ $open: boolean }>`
  position: fixed; top: 0; right: 0; bottom: 0; width: min(440px, 100vw); z-index: 50;
  background: ${({ theme }) => theme.color.surface}; border-left: 1px solid ${({ theme }) => theme.color.border}; box-shadow: ${({ theme }) => theme.shadow.pop};
  transform: translateX(${({ $open }) => ($open ? '0' : '104%')}); transition: transform .22s ease;
  display: flex; flex-direction: column; padding: 18px 18px 16px;
`;
const DrawerHead = styled.div`
  display: flex; align-items: center; gap: 10px; margin-bottom: 12px;
  h2 { font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
  h2 svg { color: ${({ theme }) => theme.color.primary}; }
  .sp { flex: 1; }
`;
const ChatSlot = styled.div`
  flex: 1; min-height: 0; display: flex; flex-direction: column;
`;
const DrawerFoot = styled.p`
  margin-top: 10px; font-size: 12.5px; color: ${({ theme }) => theme.color.textMute}; line-height: 1.5;
`;

function AgentDrawer() {
  const e = useEngine();
  return (
    <Drawer $open={e.agentOpen} aria-label="통합 에이전트" aria-hidden={!e.agentOpen} inert={!e.agentOpen}>
      <DrawerHead>
        <h2><Icon name="agent" size={18} />통합 에이전트</h2>
        <AgentStatusBadge />
        <span className="sp" />
        <IconButton icon="x" label="에이전트 닫기" onClick={() => e.setAgentOpen(false)} />
      </DrawerHead>
      <ChatSlot>{e.agentOpen ? <AgentChat autoFocus /> : null}</ChatSlot>
      <DrawerFoot>
        보는 곳 {e.agent.ctxLabel()} · {e.agent.up ? '로컬 언어모델이 화면 값과 사출 지식을 근거로 답함' : '에이전트 연결 서버가 꺼져 있어 화면 규칙으로 답함'} · 설비 설정은 바꾸지 않고 승인 흐름으로 보냄
      </DrawerFoot>
    </Drawer>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <GlobalStyle />
      <EngineProvider>
        <Sidebar />
        <Main>
          <TopBar />
          <Content>{children}</Content>
        </Main>
        <AgentDrawer />
      </EngineProvider>
    </ThemeProvider>
  );
}
