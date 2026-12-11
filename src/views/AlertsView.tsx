'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import styled from 'styled-components';
import { useEngine, useTick } from '@/state/EngineProvider';
import type { Alert } from '@/lib/domain/engine';
import { alertCard } from '@/lib/domain/agent';
import { machineName } from '@/lib/domain/machines';
import { PLAYBOOK } from '@/lib/domain/playbook';
import { ago, clock } from '@/lib/format';
import { Button, ButtonLink, Card, CardHead, Empty, KV, ListButton, Muted, Note, PageHead, PageTitle, Row, Segmented, SectionTitle, Stack, Timeline } from '@/components/ui/primitives';
import { AlertStateBadge, LevelBadge } from '@/components/ui/status';
import { ProductLink, Ready, useUiContext } from '@/components/ui/common';
import { ReplyView } from '@/components/agent/AgentChat';

const Layout = styled.div`
  display: grid; grid-template-columns: 360px minmax(0, 1fr); gap: 16px; align-items: start;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`;
const Steps = styled.ol`
  list-style: none; display: flex; flex-direction: column; gap: 6px;
  label { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1px solid ${({ theme }) => theme.color.border}; border-radius: ${({ theme }) => theme.radius.md}; font-size: 13.5px; cursor: pointer; }
  label.on { background: ${({ theme }) => theme.color.successSoft}; border-color: #BFE5CB; }
  input { margin-top: 3px; accent-color: ${({ theme }) => theme.color.success}; }
`;

type Filter = 'open' | 'all';

export function AlertsView() {
  return (
    <>
      <PageHead><PageTitle>알림</PageTitle></PageHead>
      <Ready><Body /></Ready>
    </>
  );
}

function Body() {
  const e = useEngine();
  const sp = useSearchParams();
  const router = useRouter();
  const [f, setF] = useState<Filter>('open');
  useTick(5000);
  const list = e.alerts.filter((a) => f === 'all' || !a.done);
  const qid = Number(sp.get('id'));
  const sel = e.alerts.find((a) => a.id === qid) || list[0];
  useUiContext({ view: 'alerts', alertId: sel?.id });
  return (
    <Layout>
      <Card $pad={16}>
        <CardHead title={`알림 ${list.length}`} right={<Segmented<Filter> label="알림 거르기" value={f} onChange={setF} items={[{ value: 'open', label: '열린 알림' }, { value: 'all', label: '전체' }]} />} />
        {list.length ? list.map((a) => (
          <ListButton key={a.id} $on={sel?.id === a.id} onClick={() => router.replace(`/alerts?id=${a.id}`, { scroll: false })}>
            <Stack $gap={3} style={{ flex: 1, minWidth: 0 }}>
              <Row $gap={6}><LevelBadge level={a.level} /><b style={{ fontSize: 13.5 }}>{a.title}</b></Row>
              <Muted style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.text}</Muted>
              <Muted style={{ fontSize: 12.5 }}>{clock(a.at)} · {ago(a.at)}</Muted>
            </Stack>
            <AlertStateBadge done={a.done} ack={a.ack} level={a.level} />
          </ListButton>
        )) : <Empty icon="check" title={f === 'open' ? '열린 알림 없음' : '알림 없음'}>냉각 여유 부족 · 품질 이상 Shot이 들어오면 알림이 생깁니다.</Empty>}
        <Note>담당자가 조치를 시작하지 않은 알림은 90초가 지나면 ‘조치 기록 없음’으로 해제됩니다. 같은 일이 되풀이되면 에이전트가 이력으로 알려 줍니다.</Note>
      </Card>
      {sel ? <Detail key={sel.id} a={sel} /> : <Card><Empty icon="bell" title="고른 알림 없음" /></Card>}
    </Layout>
  );
}

function Detail({ a }: { a: Alert }) {
  const e = useEngine();
  const pb = PLAYBOOK[a.type];
  const isProduct = a.target && e.records[a.target];
  return (
    <Stack $gap={16}>
      <Card>
        <CardHead title={a.title} right={<AlertStateBadge done={a.done} ack={a.ack} level={a.level} />} />
        <KV>
          <dt>내용</dt><dd>{a.text}</dd>
          <dt>설비</dt><dd><Link href={`/work?m=${a.eq}`} style={{ color: 'inherit', textDecoration: 'underline' }}>{machineName(a.eq)}</Link></dd>
          {isProduct ? <><dt>제품</dt><dd><ProductLink id={a.target} /></dd></> : null}
          <dt>생긴 시각</dt><dd>{clock(a.at)} · {ago(a.at)}</dd>
          <dt>담당</dt><dd>{pb.owner} · 확인 {pb.confirm}{a.ack ? ` · ${a.ack.who} 조치 시작 ${clock(a.ack.at)}` : ''}</dd>
          {a.done ? <><dt>해제</dt><dd>{a.closed} · {a.closedAt ? clock(a.closedAt) : ''}</dd></> : null}
        </KV>
        {!a.done ? (
          <Row $gap={8} style={{ marginTop: 16 }}>
            {!a.ack ? <Button $v="primary" onClick={() => e.ackAlert(a.id, pb.owner)}>조치 시작</Button> : null}
            <Button $v="secondary" onClick={() => e.resolveAlert(a.id, `조치 완료 · ${pb.owner}`)}>조치 완료 · 해제</Button>
            {pb.links?.map(([label, href]) => <ButtonLink key={href} href={href} $v="ghost">{label}</ButtonLink>)}
          </Row>
        ) : null}
      </Card>

      <Card>
        <CardHead title={pb.name} />
        <SectionTitle>예상 원인</SectionTitle>
        <ul style={{ paddingLeft: 18, fontSize: 13.5, lineHeight: 1.7 }}>{pb.cause.map((c) => <li key={c}>{c}</li>)}</ul>
        <SectionTitle>조치 순서</SectionTitle>
        <Steps>
          {pb.steps.map((s, k) => (
            <li key={k}>
              <label className={a.steps[k] ? 'on' : ''}>
                <input type="checkbox" checked={!!a.steps[k]} disabled={a.done} onChange={(ev) => { if (!a.ack) e.ackAlert(a.id, pb.owner); e.stepAlert(a.id, k, ev.target.checked); }} />
                <span>{k + 1}. {s}</span>
              </label>
            </li>
          ))}
        </Steps>
        <Note>조치 순서는 화면 구성을 보이기 위한 예시입니다. 현장 표준 작업서(SOP)로 바꿔야 합니다.</Note>
      </Card>

      <Card>
        <CardHead title="에이전트 의견" />
        <ReplyView parts={[alertCard(e, a)]} />
      </Card>

      <Card>
        <CardHead title="기록" />
        {a.log.length ? (
          <Timeline>{a.log.slice().reverse().map((l, i) => <li key={i}><time>{clock(l.at)}</time><div>{l.text}</div></li>)}</Timeline>
        ) : <Empty title="아직 기록 없음" />}
      </Card>
    </Stack>
  );
}
