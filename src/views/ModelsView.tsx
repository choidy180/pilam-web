'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import styled from 'styled-components';
import { useEngine, useTick } from '@/state/EngineProvider';
import type { PilamEngine } from '@/lib/domain/engine';
import { MACHINES, PINN_MACHINE, machineById, machineSub, type MachineDef } from '@/lib/domain/machines';
import { PHASES, PROC_KO, REGISTRY, pick, type ModelDef, type ModelStatus } from '@/lib/domain/models';
import { clock } from '@/lib/format';
import { Badge, Button, Card, CardHead, Grid, Muted, Note, PageHead, PageTitle, Progress, Row, Segmented, Stack, Text, Timeline } from '@/components/ui/primitives';
import { Callout, Ready, useUiContext } from '@/components/ui/common';
import { Icon } from '@/components/ui/Icon';

const ST: Record<ModelStatus, [string, 'success' | 'primary' | 'neutral']> = { implemented: ['쓰는 중', 'success'], planned: ['예정', 'primary'], retired: ['쓰지 않음', 'neutral'] };
const GROUPS: Array<[ModelStatus, string]> = [['implemented', '쓰는 모델'], ['planned', '받을 · 만들 모델'], ['retired', '이전 충전 모델(쓰지 않음)']];

const Tags = styled.div`
  display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px;
  span { font-size: 13px; padding: 2px 8px; border-radius: 99px; background: ${({ theme }) => theme.color.neutralSoft}; color: ${({ theme }) => theme.color.neutralText}; }
  span.opt { background: transparent; border: 1px dashed ${({ theme }) => theme.color.borderStrong}; }
`;
const Group = styled.h2`
  font-size: 15px; font-weight: 700; margin: 6px 0 -4px;
`;

export function ModelsView() {
  const sp = useSearchParams();
  const router = useRouter();
  const e = useEngine();
  const mid = machineById(sp.get('m'))?.id ?? PINN_MACHINE;
  return (
    <>
      <PageHead>
        <PageTitle>모델</PageTitle>
        <Segmented label="호기 선택" value={mid} onChange={(v) => router.replace(`/models?m=${v}`, { scroll: false })}
          items={MACHINES.map((m) => ({ value: m.id, label: `${m.no}호기`, dot: e.linked(m), dim: !e.linked(m), title: machineSub(m) }))} />
      </PageHead>
      <Ready><Body mid={mid} /></Ready>
    </>
  );
}

function Body({ mid }: { mid: string }) {
  const e = useEngine();
  const m = machineById(mid)!;
  useUiContext({ view: 'models', workMid: mid });
  useTick(1000, e.models.active);
  const connected = e.linked(m);
  const usable = REGISTRY.filter((md) => pick(m, md, connected).ok);
  return (
    <Stack $gap={16}>
      <Card>
        <CardHead title={`${m.no}호기에 쓸 모델 ${usable.length}개`} />
        <Text>
          {connected
            ? `설비 신호 프로파일(PLC · 노즐 수지 · 금형 표면${m.no === 10 ? ' · MES 저울' : ''})을 모델 입력과 맞춰 고릅니다. 학습 데이터가 기준만큼 쌓이면 Cloud 학습을 요청하고, 끝나면 내려받아 Edge에 적용합니다.`
            : `${m.no}호기는 데이터 연결 전이라 설비 신호 프로파일이 없어 고를 모델이 없습니다.`}
        </Text>
        <Note>Cloud 연결 전이라 학습 · 내려받기는 시간을 줄인 화면 시연이고 지표 변화도 시연값입니다. 모델 목록은 pilam-platform catalog/model_registry_v0.1.yaml 과 같습니다.</Note>
      </Card>
      {GROUPS.map(([st, title]) => (
        <Stack key={st} $gap={12}>
          <Group>{title}</Group>
          <Grid $min={340}>
            {REGISTRY.filter((md) => md.status === st).map((md) => <ModelCard key={md.id} e={e} m={m} md={md} connected={connected} />)}
          </Grid>
        </Stack>
      ))}
    </Stack>
  );
}

function ModelCard({ e, m, md, connected }: { e: PilamEngine; m: MachineDef; md: ModelDef; connected: boolean }) {
  const pk = pick(m, md, connected);
  const k = `${m.id}:${md.id}`;
  const job = e.models.jobs[k];
  const dep = pk.ok ? e.models.deployed(m, md) : null;
  const n = pk.ok ? e.models.accum(m, md, e.modelCounts(m.id)) : 0;
  const min = md.learn?.min ?? 0;
  const enough = !!md.learn && n >= min;
  const act = () => { e.models.startTrain(m, md, n); e.emit(); };

  return (
    <Card $pad={18} style={{ opacity: md.status === 'retired' ? 0.75 : 1 }}>
      <CardHead title={`${md.code} · ${md.name}`} right={<Badge tone={ST[md.status][1]}>{ST[md.status][0]}</Badge>} />
      <Text>{md.task}</Text>
      <Row $gap={6} $wrap style={{ marginTop: 8 }}>
        <Badge>{PROC_KO[md.process]}</Badge><Badge>{md.kind}</Badge>
        {dep ? <Badge tone="primary">배포 v{dep.ver}</Badge> : md.ver ? <Badge>v{md.ver}</Badge> : null}
      </Row>
      {md.req.length ? <Tags>{md.req.map((x) => <span key={x}>{x}</span>)}{md.opt.map((x) => <span key={x} className="opt">{x}</span>)}</Tags> : null}

      <Callout $tone={pk.ok ? 'ok' : 'info'} style={{ marginTop: 12 }}>{pk.ok ? '고름 · ' : '고르지 않음 · '}{pk.why}</Callout>

      {pk.ok && md.learn ? (
        <div style={{ marginTop: 12 }}>
          {!job ? (
            <>
              <Row $justify="space-between" style={{ fontSize: 13, marginBottom: 6 }}>
                <span>쌓인 {md.learn.what} <b>{n.toLocaleString()}</b> / {min.toLocaleString()}</span>
                <Muted>{enough ? '학습 가능' : `${(min - n).toLocaleString()} 남음`}</Muted>
              </Row>
              <Progress $pct={(n / (min || 1)) * 100} $tone={enough ? 'success' : 'primary'} />
              <Muted style={{ display: 'block', fontSize: 13, marginTop: 6 }}>학습 목적 · {md.learn.why}</Muted>
              <Row $gap={6} style={{ marginTop: 10 }}>
                <Button $size="sm" $v={enough ? 'primary' : 'secondary'} disabled={!enough} onClick={act}><Icon name="refresh" size={14} />Cloud 학습 요청</Button>
                {dep?.prev ? <Button $size="sm" $v="ghost" onClick={() => { e.models.rollback(m, md); e.emit(); }}>v{dep.prev}로 되돌리기</Button> : null}
              </Row>
            </>
          ) : job.state === 'train' ? (
            <>
              <Row $justify="space-between" style={{ fontSize: 13, marginBottom: 6 }}>
                <span>{PHASES[Math.min(job.ph, PHASES.length - 1)][1]}</span><Muted>v{job.from} → v{job.to}</Muted>
              </Row>
              <Progress $pct={((job.ph + job.p) / PHASES.length) * 100} />
            </>
          ) : job.state === 'ready' ? (
            <>
              <Callout $tone="ok">v{job.to} 학습 완료 · {job.metric?.[0]} {job.metric?.[1]} → {job.metric?.[2]}</Callout>
              <Row $gap={6} style={{ marginTop: 10 }}>
                <Button $size="sm" $v="primary" onClick={() => { e.models.download(k); e.emit(); }}>내려받아 적용</Button>
                <Button $size="sm" $v="ghost" onClick={() => { e.models.skip(k); e.emit(); }}>보류</Button>
              </Row>
            </>
          ) : (
            <>
              <Row $justify="space-between" style={{ fontSize: 13, marginBottom: 6 }}><span>Edge 적용 중</span><Muted>v{job.from} → v{job.to}</Muted></Row>
              <Progress $pct={job.p * 100} $tone="success" />
            </>
          )}
        </div>
      ) : null}

      {dep ? (
        <Timeline style={{ marginTop: 12 }}>
          {dep.history.slice(0, 3).map((h, i) => <li key={i}><time>{h.at ? clock(h.at) : '처음'}</time><div>v{h.ver} · {h.text}</div></li>)}
        </Timeline>
      ) : null}
      {md.inner ? <Note>{md.inner}</Note> : null}
    </Card>
  );
}
