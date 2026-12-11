'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import { MARGIN_OK, OWNER_KO, STEP_KO, decide, steps, type AgentStep, type StepState } from '@/lib/domain/flow';
import { FEED_MACHINES, PINN_MACHINE, machineById } from '@/lib/domain/machines';
import { clock, fx, sg } from '@/lib/format';
import type { Tone } from '@/theme/theme';
import { Badge, Card, CardHead, Empty, Muted, Note, PageHead, PageTitle, Row, Segmented, Stack, Table, TableWrap, Text, Timeline } from '@/components/ui/primitives';
import { JudgeBadge, judgeTone } from '@/components/ui/status';
import { ProductLink, Ready, useUiContext } from '@/components/ui/common';
import { Icon } from '@/components/ui/Icon';

const ST_TONE: Record<StepState, Tone> = { done: 'success', warn: 'warning', hold: 'neutral', skip: 'neutral', wait: 'primary' };

const Pipe = styled.div`
  display: grid; grid-template-columns: repeat(11, auto); align-items: stretch; gap: 0; overflow-x: auto; padding-bottom: 4px;
  @media (max-width: 1280px) { grid-template-columns: 1fr; > .arrow { transform: rotate(90deg); justify-self: center; } }
`;
const Stage = styled.div`
  min-width: 150px; border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md}; padding: 12px; background: ${({ theme }) => theme.color.surface};
  display: flex; flex-direction: column; gap: 6px;
  h3 { font-size: 13.5px; font-weight: 700; }
  p { font-size: 13px; color: ${({ theme }) => theme.color.textSub}; line-height: 1.5; }
  p.own { color: ${({ theme }) => theme.color.textMute}; font-size: 13px; }
`;
const Arrow = styled.div`
  display: grid; place-items: center; padding: 0 6px; color: ${({ theme }) => theme.color.borderStrong};
`;
const Cols = styled.div`
  display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start;
  @media (max-width: 1200px) { grid-template-columns: 1fr; }
`;
/** 최근 Shot 칸: 연한 바탕 + 진한 글자로 냉각 여유 값을 바로 읽게 함. 카드 폭(오른쪽 좁은 칸 · 넓은 한 줄)에 맞춰 4칸 또는 8칸으로 나눔 */
const Strip = styled.div`
  container-type: inline-size;
  > div { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  @container (min-width: 560px) { > div { grid-template-columns: repeat(8, minmax(0, 1fr)); } }
  a {
    display: flex; align-items: center; justify-content: center; height: 36px; min-width: 0; overflow: hidden; border-radius: 6px;
    font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap;
    background: ${({ theme }) => theme.color.neutralSoft}; color: ${({ theme }) => theme.color.neutralText};
    border: 1px solid ${({ theme }) => theme.color.border};
  }
  a:hover { outline: 2px solid ${({ theme }) => theme.color.primary}; outline-offset: 1px; }
  a.t-success { background: ${({ theme }) => theme.color.successSoft}; color: ${({ theme }) => theme.color.successText}; border-color: #BFE5CB; }
  a.t-warning { background: ${({ theme }) => theme.color.warningSoft}; color: ${({ theme }) => theme.color.warningText}; border-color: #F6D9AE; }
  a.t-danger { background: ${({ theme }) => theme.color.dangerSoft}; color: ${({ theme }) => theme.color.dangerText}; border-color: #F3C4C4; }
`;

export function FlowView() {
  const sp = useSearchParams();
  const router = useRouter();
  const mid = FEED_MACHINES.find((m) => m.id === sp.get('m'))?.id ?? PINN_MACHINE;
  return (
    <>
      <PageHead>
        <PageTitle>PINN · WM · LAM 흐름</PageTitle>
        <Segmented label="호기 선택" value={mid} onChange={(v) => router.replace(`/flow?m=${v}`, { scroll: false })} items={FEED_MACHINES.map((m) => ({ value: m.id, label: `${m.no}호기` }))} />
      </PageHead>
      <Ready><Body mid={mid} /></Ready>
    </>
  );
}

function Body({ mid }: { mid: string }) {
  const e = useEngine();
  const m = machineById(mid)!;
  const rec = e.rec(e.head(mid));
  useUiContext({ view: 'flow', workMid: mid, workShot: rec?.id });
  if (!rec) return <Card><Empty title={`${m.no}호기 Shot 기다리는 중`} /></Card>;
  const x = decide(rec);
  const S = steps(x);
  const byTool = (t: string) => S.find((s) => s.tool === t)!;
  const stages: Array<{ name: string; step: AgentStep; body: string }> = [
    { name: 'Shot 수집', step: byTool('edge.collect'), body: `Shot #${rec.shot} · ${rec.id}` },
    { name: '냉각 PINN', step: byTool('pinn.cooling.v0'), body: rec.th ? `취출 가능 ${fx(rec.th.t_eject)} s · 여유 ${sg(rec.th.margin)} s` : '냉각 값 없음' },
    { name: '품질 예측', step: byTool('quality.predict'), body: rec.weight.pred != null ? `중량 ${fx(rec.weight.pred, 2)} kg${rec.mes ? ` · MES ${rec.mes.j}` : ''}` : '중량 값 없음' },
    { name: 'WM 다음 Shot 예측', step: byTool('wm.rollout'), body: x.d.kind === 'rec' ? `냉각 타이머 후보 ${x.rows.length - 1}개` : '호출 안 함' },
    { name: 'LAM 행동 권고', step: byTool('lam.recommend'), body: x.d.title },
    { name: '사람 확인', step: byTool('approval.request'), body: x.d.kind === 'rec' ? '공정 엔지니어 확인(정보 권고)' : x.d.kind === 'hold' ? '담당자 확인' : '확인할 것 없음' },
  ];
  const ids = e.shots(mid).slice(0, 16).reverse();
  const act = e.activity.filter((a) => a.mid === mid);
  const cnt = { rec: act.filter((a) => a.kind === 'rec').length, keep: act.filter((a) => a.kind === 'keep').length, hold: act.filter((a) => a.kind === 'hold').length };

  return (
    <Stack $gap={16}>
      <Card>
        <CardHead title={`${m.no}호기 최신 판단 · Shot #${rec.shot}`} right={<Badge tone={x.d.kind === 'rec' ? 'warning' : x.d.kind === 'hold' ? 'neutral' : 'success'} dot>{x.d.kind === 'rec' ? '권고' : x.d.kind === 'hold' ? '보류' : '유지'}</Badge>} />
        <Pipe>
          {stages.map((s, i) => (
            <FragmentPair key={s.name} last={i === stages.length - 1}>
              <Stage>
                <Row $justify="space-between" $gap={6}><h3>{s.name}</h3><Badge tone={ST_TONE[s.step.st]}>{STEP_KO[s.step.st]}</Badge></Row>
                <p>{s.body}</p>
                <p className="own">맡음 · {OWNER_KO[s.step.who]}</p>
              </Stage>
            </FragmentPair>
          ))}
        </Pipe>
        <Note>WM · LAM은 LG AI연구원 연계 전이라 가정 시연 규칙입니다. 냉각 타이머는 쓰기 허용 항목이 아니라 승인 요청을 만들지 않고 정보 권고로만 남깁니다. 냉각 여유 기준 {MARGIN_OK} s.</Note>
      </Card>

      <Cols>
        <Stack $gap={16}>
          <Card>
            <CardHead title="WM 후보별 다음 Shot 예측" />
            {x.rows.length ? (
              <TableWrap>
                <Table>
                  <thead><tr><th>후보</th><th>변경</th><th>근거</th><th className="num">다음 냉각 여유</th><th>허용 범위</th><th>LAM</th></tr></thead>
                  <tbody>
                    {x.rows.map((r) => (
                      <tr key={r.id}>
                        <td><b>{r.title}</b></td><td>{r.change}</td><td><Muted>{r.basis}</Muted></td>
                        <td className="num">{sg(r.margin)} s</td>
                        <td>{r.id === '0' ? <Muted>—</Muted> : <Badge tone={r.inside ? 'success' : 'warning'}>{r.inside ? '안' : '밖'}</Badge>}</td>
                        <td>{x.d.cand?.id === r.id ? <Badge tone="primary">권고</Badge> : x.d.kind === 'keep' && r.id === '0' ? <Badge tone="success">유지</Badge> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            ) : <Empty title="냉각 값이 없어 후보를 만들지 않음" />}
            <Text $mute style={{ marginTop: 12 }}>{x.d.why.join(' · ')}</Text>
          </Card>

          <Card>
            <CardHead title="에이전트 실행 10단계" />
            <TableWrap>
              <Table>
                <thead><tr><th>#</th><th>단계</th><th>도구</th><th>결과</th><th>상태</th><th>맡음</th></tr></thead>
                <tbody>
                  {S.map((s, i) => (
                    <tr key={i}>
                      <td className="num">{i + 1}</td>
                      <td><b>{s.name}</b></td>
                      <td><Muted style={{ fontSize: 13 }}>{s.tool}</Muted></td>
                      <td style={{ whiteSpace: 'normal', minWidth: 260, fontSize: 13 }}>{s.out}</td>
                      <td><Badge tone={ST_TONE[s.st]}>{STEP_KO[s.st]}</Badge></td>
                      <td><Muted style={{ fontSize: 13 }}>{OWNER_KO[s.who]}</Muted></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Card>
        </Stack>

        <Stack $gap={16}>
          <Card>
            <CardHead title="최근 16 Shot" />
            <Strip><div>
              {ids.map((id) => {
                const r = e.records[id];
                const tone = judgeTone(r.th?.judge);
                return <Link key={id} href={`/work?m=${mid}&shot=${encodeURIComponent(id)}`} title={`${id} · ${r.th ? `여유 ${sg(r.th.margin)} s(${r.th.judge})` : '값 없음'}`} className={`t-${tone}`} aria-label={`${id} 냉각 ${r.th?.judge || '값 없음'}`}>{r.th ? `${sg(r.th.margin)} s` : '—'}</Link>;
              })}
            </div></Strip>
            <Row $gap={10} $wrap style={{ marginTop: 12, fontSize: 13 }}>
              <span><JudgeBadge judge="여유" /></span><span><JudgeBadge judge="빠듯" /></span><span><JudgeBadge judge="부족" /></span>
            </Row>
            <Note>칸 안의 숫자는 냉각 여유(s)입니다. 왼쪽 위가 오래된 Shot, 오른쪽 아래가 최신이고, 칸을 누르면 그 Shot의 설비 작업을 엽니다.</Note>
          </Card>
          <Card>
            <CardHead title="판단 결과 횟수" />
            <Row $gap={8} $wrap>
              <Badge tone="warning">권고 {cnt.rec}</Badge><Badge tone="success">유지 {cnt.keep}</Badge><Badge tone="neutral">보류 {cnt.hold}</Badge>
            </Row>
            <Timeline style={{ marginTop: 10 }}>
              {act.slice(0, 5).map((a, i) => <li key={i}><time>{clock(a.at)}</time><div><ProductLink id={a.id} /><Text $size={13} style={{ marginTop: 2 }}>{a.text}</Text></div></li>)}
            </Timeline>
          </Card>
          <Card>
            <CardHead title="맡은 쪽" />
            <Stack $gap={8}>
              <Row $gap={8}><Icon name="cpu" size={16} /><Text>DXS 구축 · 수집, 냉각 PINN, 품질 예측, 근거 기록</Text></Row>
              <Row $gap={8}><Icon name="link" size={16} /><Text>LG AI연구원 연계 · WM 예측, LAM 권고(지금은 시연값)</Text></Row>
              <Row $gap={8}><Icon name="check" size={16} /><Text>사람 · 승인, 반려, 현장 확인</Text></Row>
            </Stack>
          </Card>
        </Stack>
      </Cols>
    </Stack>
  );
}

function FragmentPair({ children, last }: { children: ReactNode; last: boolean }) {
  return <>{children}{last ? null : <Arrow className="arrow"><Icon name="right" size={18} /></Arrow>}</>;
}
