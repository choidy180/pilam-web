'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import { Button, Card, CardHead, KV, Muted, Note, PageHead, PageTitle, Stack, Text } from '@/components/ui/primitives';
import { Callout, useUiContext } from '@/components/ui/common';
import { AgentChat, AgentStatusBadge } from '@/components/agent/AgentChat';
import { Icon } from '@/components/ui/Icon';

const Layout = styled.div`
  display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 16px; align-items: start;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`;
const ChatCard = styled(Card)`
  height: calc(100vh - ${({ theme }) => theme.size.topbar} - 120px); min-height: 520px; display: flex; flex-direction: column;
`;

export function AgentView() {
  const e = useEngine();
  useUiContext({ view: 'agent' });
  const [busy, setBusy] = useState(false);
  const st = e.conn.status;
  const refresh = async () => { setBusy(true); await e.refreshStatus(); setBusy(false); };
  return (
    <>
      <PageHead><PageTitle>에이전트</PageTitle></PageHead>
      <Layout>
        <ChatCard>
          <CardHead title="대화" right={<Button $size="sm" $v="ghost" onClick={() => { e.agent.clear(); e.agent.greet(); e.emit(); }}>대화 지우기</Button>} />
          <div style={{ flex: 1, minHeight: 0 }}><AgentChat autoFocus /></div>
        </ChatCard>
        <Stack $gap={16}>
          <Card>
            <CardHead title="연결 상태" right={<AgentStatusBadge />} />
            <KV>
              <dt>에이전트 서버</dt><dd>{st?.agentBase || '—'}</dd>
              <dt>언어모델</dt><dd>{e.agent.model || <Muted>—</Muted>}</dd>
              <dt>플랫폼 API</dt><dd>{st?.apiBase || '—'} · {st?.feed === 'up' ? '켜짐' : st?.feed === 'not-synth' ? '합성 DB 아님' : '꺼짐'}</dd>
            </KV>
            <Button $size="sm" $v="secondary" style={{ marginTop: 14 }} disabled={busy} onClick={() => void refresh()}><Icon name="refresh" size={14} />다시 확인</Button>
            {!e.agent.up ? (
              <Callout $tone="warn" style={{ marginTop: 14 }}>
                에이전트 연결 서버(:8740)가 꺼져 있어 화면 규칙으로만 답합니다. 04_에이전트 폴더의 안내대로 Ollama와 agent_bridge 를 켜면 로컬 언어모델 답으로 바뀝니다.
              </Callout>
            ) : null}
          </Card>
          <Card>
            <CardHead title="답하는 방법" />
            <Text>질문과 함께 지금 보는 화면의 값(설비 · Shot · 알림 · 승인 요청)을 에이전트 연결 서버로 보냅니다. 서버는 온톨로지와 화면 값을 근거로 로컬 언어모델 답을 만듭니다.</Text>
            <Text style={{ marginTop: 8 }}>서버가 꺼져 있거나 실패하면 화면 규칙 답으로 대신하고 그 사실을 답 위에 표시합니다. 에이전트는 설비 설정을 바꾸지 않습니다.</Text>
            <Note>오른쪽 위 ‘에이전트’ 버튼이나 / 키로 어느 화면에서든 같은 대화를 열 수 있습니다.</Note>
          </Card>
        </Stack>
      </Layout>
    </>
  );
}
