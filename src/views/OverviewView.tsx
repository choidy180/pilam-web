'use client';

import { useRouter } from 'next/navigation';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import { FEED_MACHINES, MACHINES, PINN_MACHINE, machineName, machineSub } from '@/lib/domain/machines';
import { MARGIN_OK } from '@/lib/domain/flow';
import { clock, fx, sg } from '@/lib/format';
import { Badge, ButtonLink, Card, CardHead, Empty, Grid, ListLink, Muted, Note, PageHead, PageTitle, Row, Stack, Table, TableWrap, Text, Timeline } from '@/components/ui/primitives';
import { AlertStateBadge, EqBadge, JudgeBadge, KpiCard, ReqBadge } from '@/components/ui/status';
import { Ready, useUiContext, ProductLink } from '@/components/ui/common';
import { Sparkline } from '@/components/charts/charts';
import { Icon } from '@/components/ui/Icon';

const Layout = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(320px, 1fr); gap: 16px;
  @media (max-width: 1280px) { grid-template-columns: 1fr; }
`;
const CoolRow = styled.div`
  display: grid; grid-template-columns: 90px 1fr 120px; gap: 14px; align-items: center; padding: 12px 0;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-of-type { border-bottom: 0; }
  b { font-size: 14px; }
  .v { text-align: right; font-variant-numeric: tabular-nums; }
  .v strong { font-size: 18px; display: block; }
`;

export function OverviewView() {
  useUiContext({ view: 'overview' });
  return (
    <>
      <PageHead>
        <PageTitle>개요</PageTitle>
        <Row>
          <ButtonLink href="/approval" $v="secondary" $size="sm"><Icon name="approval" size={15} />승인·조치</ButtonLink>
          <ButtonLink href="/work?m=M20" $v="primary" $size="sm"><Icon name="work" size={15} />10호기 설비 작업</ButtonLink>
        </Row>
      </PageHead>
      <Ready><Body /></Ready>
    </>
  );
}

function Body() {
  const e = useEngine();
  const router = useRouter();
  const open = e.openAlerts();
  const alarm = open.filter((a) => a.level === 'alarm').length;
  const pend = e.pendingRequests();
  const shots = Object.values(e.shotCount).reduce((a, b) => a + b, 0);
  const linked = MACHINES.filter((m) => e.linked(m));
  const st10 = e.coolStats(PINN_MACHINE), st7 = e.coolStats('M13');
  const live = e.conn.mode === 'live';

  return (
    <Stack $gap={16}>
      <Grid $min={190}>
        <KpiCard label="연결 설비" icon="factory" value={linked.length} unit={`/ ${MACHINES.length}대`} foot={linked.map((m) => `${m.no}호기`).join(' · ') || '없음'} />
        <KpiCard label="받은 Shot" icon="activity" tone="info" value={shots.toLocaleString()} unit="개" foot={live ? '플랫폼에서 3초마다 받음' : '재생 자료 6초마다 한 Shot'} />
        <KpiCard label="열린 알림" icon="bell" tone={alarm ? 'danger' : open.length ? 'warning' : 'success'} valueTone={alarm ? 'danger' : undefined} value={open.length} unit="건" foot={`이상 ${alarm} · 주의 ${open.length - alarm}`} />
        <KpiCard label="승인 대기" icon="approval" tone="warning" valueTone={pend.length ? 'warning' : undefined} value={pend.length} unit="건" foot="10호기 다음 Shot 조건" />
        <KpiCard label="10호기 냉각 여유" icon="thermo" tone={st10.avg != null && st10.avg >= MARGIN_OK ? 'success' : 'warning'} value={sg(st10.avg)} unit="s" foot={`최근 ${st10.n} Shot 평균 · 기준 ${MARGIN_OK} s`} />
      </Grid>

      <Layout>
        <Stack $gap={16}>
          <Card>
            <CardHead title="설비 현황" />
            <TableWrap>
              <Table>
                <thead>
                  <tr><th>호기</th><th>품목</th><th>상태</th><th>최신 Shot</th><th className="num">냉각 여유</th><th>판정</th><th className="num">열린 알림</th></tr>
                </thead>
                <tbody>
                  {MACHINES.map((m) => {
                    const head = e.rec(e.head(m.id));
                    const al = e.openAlertsOf(m.id).length;
                    return (
                      <tr key={m.id} data-click onClick={() => router.push(`/work?m=${m.id}`)}>
                        <td><b>{m.no}호기</b> <Muted style={{ fontSize: 13 }}>{machineSub(m)}</Muted></td>
                        <td>{m.product || '—'}</td>
                        <td><EqBadge level={e.eqLevel(m.id)} /></td>
                        <td>{head ? <ProductLink id={head.id} /> : <Muted>데이터 연결 전</Muted>}</td>
                        <td className="num">{head?.th ? `${sg(head.th.margin)} s` : '—'}</td>
                        <td>{head?.th ? <JudgeBadge judge={head.th.judge} /> : <Muted>—</Muted>}</td>
                        <td className="num">{al || <Muted>0</Muted>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
            <Note>데이터가 들어오는 설비는 10호기 · 7호기 두 대입니다. 나머지는 수집 연결 전이라 상태를 미연결로 둡니다. 행을 누르면 그 호기의 설비 작업으로 이동합니다.</Note>
          </Card>

          <Card>
            <CardHead title="냉각 현황" />
            {FEED_MACHINES.map((m) => {
              const st = e.coolStats(m.id);
              const vals = e.shots(m.id).slice(0, 20).reverse().map((id) => e.records[id].th?.margin).filter((v): v is number => v != null);
              const head = e.rec(e.head(m.id));
              return (
                <CoolRow key={m.id}>
                  <div><b>{m.no}호기</b><br /><Muted style={{ fontSize: 13 }}>{head?.th?.src === 'pinn' ? '냉각 PINN v0' : head?.th ? '해석식 v0' : '값 없음'}</Muted></div>
                  <Sparkline values={vals} />
                  <div className="v"><strong>{sg(st.avg)} s</strong><Muted style={{ fontSize: 13 }}>부족·빠듯 {st.short} / {st.n}</Muted></div>
                </CoolRow>
              );
            })}
            <Note>최근 20 Shot 냉각 여유(형개 시각 − 취출 가능 시각) 추이입니다. 냉각 PINN v0 시험판 · 가정 물성 값이라 참고용입니다.</Note>
          </Card>
        </Stack>

        <Stack $gap={16}>
          <Card>
            <CardHead title="열린 알림" right={<ButtonLink href="/alerts" $v="ghost" $size="sm">전체 보기</ButtonLink>} />
            {open.length ? open.slice(0, 6).map((a) => (
              <ListLink key={a.id} href={`/alerts?id=${a.id}`}>
                <Icon name={a.level === 'alarm' ? 'warn' : a.type === 'cool_warn' ? 'thermo' : 'bell'} size={17} />
                <Stack $gap={2} style={{ flex: 1 }}>
                  <b style={{ fontSize: 13.5 }}>{a.title}</b>
                  <Muted style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.text}</Muted>
                </Stack>
                <AlertStateBadge done={a.done} ack={a.ack} level={a.level} />
              </ListLink>
            )) : <Empty icon="check" title="열린 알림 없음" />}
          </Card>

          <Card>
            <CardHead title="승인 대기" right={<ButtonLink href="/approval" $v="ghost" $size="sm">승인·조치</ButtonLink>} />
            {pend.length ? pend.map((r) => (
              <ListLink key={r.id} href={`/approval?id=${r.id}`}>
                <Icon name="approval" size={17} />
                <Stack $gap={2} style={{ flex: 1 }}>
                  <b style={{ fontSize: 13.5 }}>{r.title}</b>
                  <Muted style={{ fontSize: 13 }}>{fx(r.from, r.d)} → {fx(r.to, r.d)} {r.unit} · {r.who}{r.demo ? ' · 시연' : ''}</Muted>
                </Stack>
                <ReqBadge status={r.status} />
              </ListLink>
            )) : <Empty icon="inbox" title="승인 대기 없음" />}
          </Card>

          <Card>
            <CardHead title="에이전트 활동" right={<ButtonLink href="/flow" $v="ghost" $size="sm">흐름 보기</ButtonLink>} />
            {e.activity.length ? (
              <Timeline>
                {e.activity.slice(0, 6).map((a, i) => (
                  <li key={`${a.id}-${i}`}>
                    <time>{clock(a.at)}</time>
                    <div>
                      <Row $gap={6} $wrap>
                        <ProductLink id={a.id} />
                        <Muted>{machineName(a.mid)}</Muted>
                        <Badge tone={a.kind === 'rec' ? 'warning' : a.kind === 'hold' ? 'neutral' : 'success'}>{a.kind === 'rec' ? '권고' : a.kind === 'hold' ? '보류' : '유지'}</Badge>
                      </Row>
                      <Text $size={13} style={{ marginTop: 2 }}>{a.text}</Text>
                    </div>
                  </li>
                ))}
              </Timeline>
            ) : <Empty title="아직 판단한 Shot 없음" />}
          </Card>
        </Stack>
      </Layout>
    </Stack>
  );
}
