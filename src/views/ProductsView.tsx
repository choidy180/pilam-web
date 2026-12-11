'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import { machineName } from '@/lib/domain/machines';
import type { ShotRecord } from '@/lib/domain/records';
import { clock, fx, sg, synthTime } from '@/lib/format';
import { Badge, Button, ButtonLink, Card, CardHead, Empty, KV, Muted, Note, PageHead, PageTitle, Row, SectionTitle, Stack, Table, TableWrap, Timeline } from '@/components/ui/primitives';
import { JudgeBadge } from '@/components/ui/status';
import { ProductLink, Ready, useUiContext } from '@/components/ui/common';
import { Icon } from '@/components/ui/Icon';

const Form = styled.form`
  display: flex; gap: 8px; max-width: 560px;
  input { flex: 1; height: 40px; border-radius: ${({ theme }) => theme.radius.md}; border: 1px solid ${({ theme }) => theme.color.border}; padding: 0 12px; font-size: 14px; background: ${({ theme }) => theme.color.surface}; outline: none; }
  input:focus { border-color: ${({ theme }) => theme.color.primary}; box-shadow: 0 0 0 3px ${({ theme }) => theme.color.primarySoft}; }
`;
const Layout = styled.div`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start;
  @media (max-width: 1200px) { grid-template-columns: 1fr; }
`;

export function ProductsView() {
  return (
    <>
      <PageHead><PageTitle>제품 ID 검색</PageTitle></PageHead>
      <Ready><Body /></Ready>
    </>
  );
}

function Body() {
  const e = useEngine();
  const sp = useSearchParams();
  const router = useRouter();
  const id = sp.get('id');
  const q = sp.get('q') || '';
  const [text, setText] = useState(id || q);
  const hit = id ? e.rec(id) || e.search(id)[0] : undefined;
  const results = q ? e.search(q) : [];
  const recent = Object.values(e.records).sort((a, b) => b.receivedAt - a.receivedAt).slice(0, 12);
  const list = q ? results : recent;
  useUiContext({ view: 'products', productId: hit?.id });

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const v = text.trim();
    if (!v) return;
    const r = e.search(v);
    router.replace(r.length === 1 ? `/products?id=${encodeURIComponent(r[0].id)}` : `/products?q=${encodeURIComponent(v)}`, { scroll: false });
  };

  return (
    <Stack $gap={16}>
      <Card>
        <Form onSubmit={submit} role="search">
          <input value={text} onChange={(ev) => setText(ev.target.value)} placeholder="P10-1126-42286 · Shot uid · Shot 번호" aria-label="제품 ID 검색" autoComplete="off" />
          <Button type="submit" $v="primary"><Icon name="search" size={15} />찾기</Button>
        </Form>
        <Note>제품 ID는 P{'{호기}'}-{'{월일}'}-{'{Shot 카운터 끝 5자리}'} 형식입니다. 화면이 지금 들고 있는 Shot(호기마다 최근 최대 300개) 안에서 찾습니다.</Note>
      </Card>
      <Layout>
        <Card>
          <CardHead title={q ? `‘${q}’ 결과 ${results.length}` : '최근 받은 제품'} />
          {list.length ? (
            <TableWrap>
              <Table>
                <thead><tr><th>제품 ID</th><th>호기</th><th className="num">Shot</th><th>합성 시각</th><th>냉각</th><th>MES</th></tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} data-click data-on={hit?.id === r.id ? '1' : undefined} onClick={() => router.replace(`/products?id=${encodeURIComponent(r.id)}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { scroll: false })}>
                      <td><ProductLink id={r.id} /></td>
                      <td>{machineName(r.machine)}</td>
                      <td className="num">#{r.shot}</td>
                      <td>{synthTime(r.t)}</td>
                      <td>{r.th ? <JudgeBadge judge={r.th.judge} /> : <Muted>—</Muted>}</td>
                      <td>{r.mes ? <Badge tone={r.mes.j === 'OK' ? 'success' : 'danger'}>{r.mes.j}</Badge> : <Muted>—</Muted>}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          ) : <Empty icon="search" title="찾은 제품 없음">다른 ID나 Shot 번호로 찾아 보세요.</Empty>}
        </Card>
        {hit ? <Detail r={hit} /> : id ? (
          <Card><Empty icon="search" title={`${id} 없음`}>화면이 들고 있는 범위를 벗어났거나 잘못된 ID입니다.</Empty></Card>
        ) : (
          <Card><Empty icon="inbox" title="고른 제품 없음">왼쪽 목록에서 제품을 고르세요.</Empty></Card>
        )}
      </Layout>
    </Stack>
  );
}

function Detail({ r }: { r: ShotRecord }) {
  const warn = r.flags.filter((f) => f.level !== 'info');
  return (
    <Card>
      <CardHead title={r.id} right={<ButtonLink href={`/work?m=${r.machine}&shot=${encodeURIComponent(r.id)}`} $size="sm" $v="secondary">설비 작업에서 보기</ButtonLink>} />
      <KV>
        <dt>호기 · Shot</dt><dd>{machineName(r.machine)} · #{r.shot}</dd>
        <dt>품목</dt><dd>{r.pc}</dd>
        <dt>Shot uid</dt><dd style={{ fontSize: 13 }}>{r.uid}</dd>
        <dt>합성 시각</dt><dd>{synthTime(r.t)}</dd>
        <dt>냉각</dt><dd>{r.th ? <>취출 가능 {fx(r.th.t_eject)} s · 형개 {fx(r.th.t_open)} s · 여유 {sg(r.th.margin)} s <JudgeBadge judge={r.th.judge} /></> : '값 없음'}</dd>
        <dt>중량</dt><dd>{r.weight.pred != null ? `${fx(r.weight.pred, 2)} kg · 기준 ${fx(r.weight.base, 2)} ± ${r.weight.tol}` : '—'}</dd>
        <dt>MES</dt><dd>{r.mes ? `${r.mes.j}${r.mes.code_ko ? ` · ${r.mes.code_ko}` : ''}` : '연결 전'}</dd>
        <dt>표시</dt><dd>{warn.length ? <Stack $gap={4}>{warn.map((f, i) => <Row key={i} $gap={6} $align="flex-start"><Badge tone={f.level === 'alarm' ? 'danger' : 'warning'}>{f.level === 'alarm' ? '이상' : '주의'}</Badge><span>{f.text}</span></Row>)}</Stack> : <Badge tone="success">정상</Badge>}</dd>
      </KV>
      <SectionTitle>이력</SectionTitle>
      <Timeline>
        {r.events.map((ev, i) => <li key={i}><time>{clock(ev.at)}</time><div><b>{ev.where}</b>{ev.note ? <> · <Muted>{ev.note}</Muted></> : null}</div></li>)}
      </Timeline>
      <Note>3D 공장 시뮬레이션을 붙이면 건조 · 조립 등 뒷공정 이력이 이 목록에 이어집니다.</Note>
    </Card>
  );
}
