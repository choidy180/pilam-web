'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import type { ApprovalRequest, PilamEngine } from '@/lib/domain/engine';
import { approvalCard } from '@/lib/domain/agent';
import { MARGIN_OK } from '@/lib/domain/flow';
import { PINN_MACHINE, machineName } from '@/lib/domain/machines';
import { FILL_DROP } from '@/lib/domain/records';
import { clock, fx, sg } from '@/lib/format';
import { Badge, Button, ButtonLink, Card, CardHead, Empty, Grid, KV, ListButton, Muted, Note, PageHead, PageTitle, Row, Segmented, SectionTitle, Stack, Text, Timeline } from '@/components/ui/primitives';
import { AlertStateBadge, JudgeBadge, KpiCard, ReqBadge } from '@/components/ui/status';
import { Callout, Compare, Fold, ProductLink, Ready, useUiContext } from '@/components/ui/common';
import { RangeBar, TrendChart } from '@/components/charts/charts';
import { ReplyView } from '@/components/agent/AgentChat';
import { Icon } from '@/components/ui/Icon';

const REJECT = ['버(flash) 위험이 큼', '금형·수지 확인이 먼저', '근거 Shot 부족', '다른 조건으로 대응'];
const FIELD = '현장에서 버(flash)·외관 확인 후 회신';

const Layout = styled.div`
  display: grid; grid-template-columns: 300px minmax(0, 1fr) 320px; gap: 16px; align-items: start;
  @media (max-width: 1440px) { grid-template-columns: 280px minmax(0, 1fr); > aside:last-child { grid-column: 1 / -1; } }
  @media (max-width: 960px) { grid-template-columns: 1fr; }
`;
const Select = styled.select`
  flex: none; height: 36px; border-radius: ${({ theme }) => theme.radius.md}; border: 1px solid ${({ theme }) => theme.color.border}; padding: 0 10px; font-size: 13px; background: ${({ theme }) => theme.color.surface}; color: ${({ theme }) => theme.color.text};
`;
const DecideBar = styled.div`
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 14px; margin-top: 16px;
  border-radius: ${({ theme }) => theme.radius.md}; background: ${({ theme }) => theme.color.surfaceAlt}; border: 1px solid ${({ theme }) => theme.color.border};
`;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** 오늘 결정한 요청인지: 서버 요청은 서버 날짜, 화면에서 만든 요청은 결정 시각으로 */
const decidedToday = (r: ApprovalRequest) => (r.day ? r.day === ymd(new Date()) : r.decided?.at != null && ymd(new Date(r.decided.at)) === ymd(new Date()));

export function ApprovalView() {
  return (
    <>
      <PageHead><PageTitle>승인·조치</PageTitle></PageHead>
      <Ready><Body /></Ready>
    </>
  );
}

function Body() {
  const e = useEngine();
  const sp = useSearchParams();
  const router = useRouter();
  const reqs = e.pinn.requests;
  const pend = e.pendingRequests();
  const done = reqs.filter((r) => r.status === 'approved' || r.status === 'rejected');
  const qid = Number(sp.get('id'));
  const sel = reqs.find((r) => r.id === qid) || pend[0] || done[0];
  useUiContext({ view: 'approval', reqId: sel?.id });
  const open = e.openAlerts();
  const select = (id: number) => router.replace(`/approval?id=${id}`, { scroll: false });

  return (
    <Stack $gap={16}>
      <Grid $min={180}>
        <KpiCard label="승인 대기" icon="approval" tone="warning" valueTone={pend.length ? 'warning' : undefined} value={reqs.filter((r) => r.status === 'requested').length} unit="건" foot={`현장 확인 중 ${reqs.filter((r) => r.status === 'field').length}건`} />
        <KpiCard label="조치 필요" icon="bell" tone="danger" valueTone={open.some((a) => !a.ack) ? 'danger' : undefined} value={open.filter((a) => !a.ack).length} unit="건" foot="열린 알림 중 담당자 없음" />
        <KpiCard label="조치 중" icon="activity" tone="primary" value={open.filter((a) => a.ack).length} unit="건" foot="담당자가 조치 시작" />
        <KpiCard label="오늘 승인" icon="check" tone="success" value={reqs.filter((r) => r.status === 'approved' && decidedToday(r)).length} unit="건" foot="엔지니어 승인 · 적용" />
        <KpiCard label="오늘 반려" icon="x" tone="neutral" value={reqs.filter((r) => r.status === 'rejected' && decidedToday(r)).length} unit="건" foot="현재 조건 유지" />
      </Grid>

      <Layout>
        <aside>
          <Stack $gap={16}>
            <Card $pad={16}>
              <CardHead title={`승인 대기 ${pend.length}`} />
              {pend.length ? pend.map((r) => <ReqItem key={r.id} r={r} on={sel?.id === r.id} onClick={() => select(r.id)} />) : <Empty icon="inbox" title="승인 대기 없음">허용 범위 밖 후보를 작업자가 요청하면 여기에 쌓입니다.</Empty>}
            </Card>
            <Card $pad={16}>
              <CardHead title="처리한 요청" />
              {done.length ? done.slice(0, 8).map((r) => <ReqItem key={r.id} r={r} on={sel?.id === r.id} onClick={() => select(r.id)} />) : <Empty title="처리한 요청 없음" />}
            </Card>
          </Stack>
        </aside>

        <main style={{ minWidth: 0 }}>
          {sel ? <Detail key={sel.id} r={sel} /> : (
            <Card><Empty icon="approval" title="고른 요청 없음">왼쪽 목록에서 요청을 고르세요. 재생 모드에서는 시작 20초 뒤 시연용 요청이 하나 생깁니다.</Empty></Card>
          )}
        </main>

        <aside>
          <Stack $gap={16}>
            <Card $pad={16}>
              <CardHead title="조치 현황" right={<ButtonLink href="/alerts" $v="ghost" $size="sm">알림</ButtonLink>} />
              {open.length ? open.slice(0, 5).map((a) => (
                <ListButton key={a.id} onClick={() => router.push(`/alerts?id=${a.id}`)}>
                  <Stack $gap={2} style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontSize: 13 }}>{a.title}</b>
                    <Muted style={{ fontSize: 13 }}>{a.ack ? `${a.ack.who} 조치 중` : '담당자 없음'} · {clock(a.at)}</Muted>
                  </Stack>
                  <AlertStateBadge done={a.done} ack={a.ack} level={a.level} />
                </ListButton>
              )) : <Empty icon="check" title="열린 알림 없음" />}
            </Card>
            <Card $pad={16}>
              <CardHead title="에이전트 활동" />
              <Timeline>
                {e.activity.slice(0, 5).map((a, i) => (
                  <li key={`${a.id}-${i}`}><time>{clock(a.at)}</time><div><Row $gap={6} $wrap><ProductLink id={a.id} /><Muted>{machineName(a.mid)}</Muted></Row><Text $size={13} style={{ marginTop: 2 }}>{a.text}</Text></div></li>
                ))}
              </Timeline>
              {!e.activity.length ? <Empty title="아직 판단한 Shot 없음" /> : null}
            </Card>
            <History e={e} />
          </Stack>
        </aside>
      </Layout>
    </Stack>
  );
}

function ReqItem({ r, on, onClick }: { r: ApprovalRequest; on: boolean; onClick: () => void }) {
  return (
    <ListButton $on={on} onClick={onClick}>
      <Stack $gap={3} style={{ flex: 1, minWidth: 0 }}>
        <Row $gap={6}><b style={{ fontSize: 13 }}>#{r.id} {r.label}</b>{r.demo ? <Badge tone="violet">시연</Badge> : null}</Row>
        <Muted style={{ fontSize: 13 }}>{fx(r.from, r.d)} → {fx(r.to, r.d)} {r.unit} · {r.hm || clock(r.at)}</Muted>
      </Stack>
      <ReqBadge status={r.status} />
    </ListButton>
  );
}

function Detail({ r }: { r: ApprovalRequest }) {
  const e = useEngine();
  const [reason, setReason] = useState(REJECT[0]);
  const ids = e.shots(PINN_MACHINE).slice(0, 30).reverse();
  const recs = ids.map((id) => e.records[id]);
  const margins = recs.map((x) => x.th?.margin ?? null);
  const fills = recs.map((x) => x.p1.fill);
  const basisIdx = r.shot ? ids.indexOf(r.shot) : -1;
  const decAt = r.decided?.at;
  const decIdx = decAt ? recs.findIndex((x) => x.receivedAt > decAt) : -1;
  const after = decAt && r.status === 'approved' ? e.shots(PINN_MACHINE).map((id) => e.records[id]).filter((x) => x.receivedAt > decAt).slice(0, 5) : [];
  const basis = e.rec(r.shot);
  const ref = basis?.ref ?? null;
  const pending = r.status === 'requested' || r.status === 'field';
  const live = e.conn.mode === 'live';

  return (
    <Stack $gap={16}>
      <Card>
        <CardHead title={`#${r.id} ${r.title}`} right={<>{r.demo ? <Badge tone="violet">시연</Badge> : null}<ReqBadge status={r.status} /></>} />
        <Compare>
          <div><small>현재 {r.label}</small><b>{fx(r.from, r.d)}<small>{r.unit}</small></b></div>
          <span><Icon name="arrow" size={20} /></span>
          <div className="to"><small>추천</small><b>{fx(r.to, r.d)}<small>{r.unit}</small></b></div>
        </Compare>
        <SectionTitle>허용 범위</SectionTitle>
        <RangeBar range={r.range} from={r.from} to={r.to} inside={r.inside} d={r.d} big />
        <Callout $tone={r.inside ? 'ok' : 'warn'} style={{ marginTop: 10 }}>
          {r.inside ? '허용 범위 안이라 작업자가 바로 채택할 수 있는 값입니다.' : `허용 범위 ${fx(r.range[0], r.d)}~${fx(r.range[1], r.d)} ${r.unit} 밖이라 공정 엔지니어 승인이 필요합니다.`}
        </Callout>

        <SectionTitle>요청 내용</SectionTitle>
        <KV>
          <dt>요청</dt><dd>{r.who} · {r.hm || clock(r.at)}{r.approval_id ? <> · <Muted>승인 ID {r.approval_id}</Muted></> : null}</dd>
          <dt>기준 Shot</dt><dd><ProductLink id={r.shot} />{basis?.th ? <> · 냉각 여유 {sg(basis.th.margin)} s <JudgeBadge judge={basis.th.judge} /></> : null}</dd>
          <dt>메모</dt><dd>{r.memo || <Muted>없음</Muted>}</dd>
          <dt>기대 변화</dt><dd>{r.exp.note || '—'}{r.exp.fill != null ? ` · (이전 충전 모델) 충전 ${fx(r.exp.fill)}%` : ''}</dd>
          {r.decided ? <><dt>결정</dt><dd>{r.decided.who} · {clock(r.decided.at)}{r.decided.reason ? ` · ${r.decided.reason}` : ''}</dd></> : null}
          {r.field ? <><dt>현장 확인</dt><dd>{r.field.who} · {clock(r.field.at)}{r.field.reason ? ` · ${r.field.reason}` : ''}</dd></> : null}
        </KV>

        {pending ? (
          <DecideBar>
            <Button $v="primary" onClick={() => e.decide(r.id, 'approve', '')}><Icon name="check" size={15} />승인 · 적용</Button>
            {r.status === 'requested' ? <Button $v="warning" onClick={() => e.decide(r.id, 'field', FIELD)}>현장 확인 요청</Button> : null}
            <Row $gap={6} $wrap style={{ marginLeft: 'auto' }}>
              <Select aria-label="반려 사유" value={reason} onChange={(ev) => setReason(ev.target.value)}>
                {REJECT.map((x) => <option key={x}>{x}</option>)}
              </Select>
              <Button $v="danger" onClick={() => e.decide(r.id, 'reject', reason)}>반려</Button>
            </Row>
          </DecideBar>
        ) : null}
        <Note>
          {live
            ? '결정은 플랫폼 API(/api/pinn/requests/{id}/decision)로 보내고 조치 이력에 남깁니다.'
            : '재생 모드라 결정은 이 화면 기록에만 남고, 재생 자료의 다음 Shot 값은 바뀌지 않습니다.'}
        </Note>
      </Card>

      <Card>
        <CardHead title="에이전트 의견" />
        <ReplyView parts={[approvalCard(e, r)]} />
      </Card>

      <Card>
        <CardHead title="10호기 냉각 여유 추이" />
        {margins.some((v) => v != null) ? (
          <TrendChart values={margins} thr={MARGIN_OK} thrLabel={`기준 +${MARGIN_OK} s`} zero={0} zeroLabel="0 s" unit="s" highlight={basisIdx >= 0 ? basisIdx : undefined} decisionIndex={decIdx > 0 ? decIdx : undefined} />
        ) : <Empty title="냉각 값 없음" />}
        <Note>최근 30 Shot · 큰 점 = 기준 Shot · 주황 점 = 기준 미만 · 초록 점선 = 결정 뒤 첫 Shot</Note>

        <Fold>
          <summary>(이전 충전 모델) P1 V/P 충전 비율 추이</summary>
          <div>
            {fills.some((v) => v != null) && ref != null ? (
              <TrendChart values={fills} thr={ref - FILL_DROP} thrLabel={`품목 기준 ${fx(ref)}% − ${FILL_DROP}%p`} unit="%" highlight={basisIdx >= 0 ? basisIdx : undefined} decisionIndex={decIdx > 0 ? decIdx : undefined} />
            ) : <Text $mute>P1 결과가 있는 Shot이 없거나 품목 기준이 없습니다. 네모 = P1 보류 · 대기.</Text>}
          </div>
        </Fold>
      </Card>

      {r.status === 'approved' ? (
        <Card>
          <CardHead title="적용 후 확인" />
          {after.length ? (
            <Timeline>
              {after.map((x) => (
                <li key={x.id}><time>{clock(x.receivedAt)}</time><div><ProductLink id={x.id} /><Text $size={13} style={{ marginTop: 2 }}>냉각 여유 {sg(x.th?.margin)} s {x.th ? <JudgeBadge judge={x.th.judge} /> : null}{x.mes ? ` · MES ${x.mes.j}` : ''}</Text></div></li>
              ))}
            </Timeline>
          ) : <Empty icon="clock" title="결정 뒤 Shot 기다리는 중" />}
          <Note>결정 뒤 들어온 10호기 Shot 다섯 개까지 보여 줍니다.</Note>
        </Card>
      ) : null}
    </Stack>
  );
}

type HistKind = 'all' | 'cond' | 'alert';
function History({ e }: { e: PilamEngine }) {
  const [k, setK] = useState<HistKind>('all');
  const cond = e.pinn.log.map((l) => ({ at: l.at, hm: l.hm, text: l.text, who: l.who, kind: 'cond' as const, m: l.machine }));
  const al = e.alerts.flatMap((a) => a.log.map((l) => ({ at: l.at, hm: undefined, text: `${a.title} · ${l.text}`, who: '', kind: 'alert' as const, m: a.eq })));
  const items = [...cond, ...al].filter((x) => k === 'all' || x.kind === k).sort((a, b) => b.at - a.at).slice(0, 30);
  return (
    <Card $pad={16}>
      <CardHead title="조치 이력" />
      <Segmented<HistKind> label="조치 이력 거르기" value={k} onChange={setK} items={[{ value: 'all', label: '전체' }, { value: 'cond', label: '조건' }, { value: 'alert', label: '알림' }]} />
      {items.length ? (
        <Timeline style={{ marginTop: 8 }}>
          {items.map((x, i) => <li key={i}><time>{x.hm || clock(x.at)}</time><div>{machineName(x.m)} · {x.text}{x.who ? <span className="who">{x.who}</span> : null}</div></li>)}
        </Timeline>
      ) : <Empty title="이력 없음" />}
    </Card>
  );
}
