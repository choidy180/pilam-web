'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import styled from 'styled-components';
import { useEngine } from '@/state/EngineProvider';
import type { PilamEngine, UiCandidate } from '@/lib/domain/engine';
import { workCard } from '@/lib/domain/agent';
import { MARGIN_OK, decide } from '@/lib/domain/flow';
import { MACHINES, PINN_MACHINE, machineById, machineSub, type MachineDef } from '@/lib/domain/machines';
import { holdKo, type ShotRecord } from '@/lib/domain/records';
import type { CoolingPinn, PinnOutputBase, Triple } from '@/lib/feed/types';
import { clock, fx, rg, sg, synthTime } from '@/lib/format';
import { Badge, Button, ButtonLink, Card, CardHead, Empty, Grid, KV, Muted, Note, PageHead, PageTitle, Row, Segmented, SectionTitle, Stack, Table, TableWrap, Text, Timeline } from '@/components/ui/primitives';
import { JudgeBadge } from '@/components/ui/status';
import { Callout, Fold, ProductLink, Ready, Stat, useUiContext } from '@/components/ui/common';
import { AnalyticLegend, CoolChartAnalytic, CoolChartPinn, CoolLegend, HeatLegend, HeatStrip, PressureChart, ProfileBar, RangeBar, Sparkline } from '@/components/charts/charts';
import { ReplyView } from '@/components/agent/AgentChat';
import { Icon } from '@/components/ui/Icon';

const Cols = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr); gap: 16px; align-items: start;
  @media (max-width: 1280px) { grid-template-columns: 1fr; }
`;
const Flags = styled.ul`
  list-style: none; display: flex; flex-direction: column; gap: 8px; margin-top: 14px;
  li { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; line-height: 1.55; }
  li > span:first-child { flex: none; margin-top: 1px; }
`;
const SensorGrid = styled.div`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px;
`;
const WBar = styled.div`
  position: relative; height: 34px; margin: 10px 0 4px;
  .track { position: absolute; left: 0; right: 0; top: 12px; height: 8px; border-radius: 99px; background: ${({ theme }) => theme.color.neutralSoft}; }
  .ok { position: absolute; top: 12px; height: 8px; background: ${({ theme }) => theme.color.successSoft}; border: 1px solid #BFE5CB; border-radius: 99px; }
  .base { position: absolute; top: 6px; height: 20px; width: 2px; background: ${({ theme }) => theme.color.textMute}; margin-left: -1px; }
  b { position: absolute; top: 8px; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 1px ${({ theme }) => theme.color.borderStrong}; }
`;

/** 센서 관측 항목: [키, 이름, 단위, 소수] */
const OBS: Array<[keyof ShotRecord['obs'], string, string, number]> = [
  ['cycle', '사이클', 's', 1], ['fillT', '충전 시간', 's', 2], ['vp', 'V/P 절환 위치', 'mm', 1], ['sp3', '사출 3단 속도', 'mm/s', 1],
  ['pmax', '최대 사출 압력', 'MPa', 1], ['cushion', '쿠션', 'mm', 1], ['nozzle', '노즐 온도', '℃', 1], ['melt', '노즐 수지 온도', '℃', 1],
  ['surf', '금형 표면 온도', '℃', 1], ['water', '냉각수 온도', '℃', 1], ['hp1', '캐비티 압력 P1', 'MPa', 1], ['cool', '냉각 타이머', 's', 1],
];

const O_NAME: Record<string, string> = {
  O1: '벽 이탈 시각', O2: '두께 방향 온도장', O3: '취출 가능 시각', O4: '게이트 고화 시각', O5: '중량 · 수축', O6: '위치별 냉각 편차', O7: '조정 후보',
};
const S_KO: Record<string, [string, 'success' | 'neutral' | 'warning']> = { estimated: ['추정', 'success'], unsupported: ['연결 전', 'neutral'], hold: ['보류', 'warning'] };
const COEF_KO: Record<string, string> = { Bi: '금형 접촉 비오 수 Bi', dTi: '초기 수지 온도 오프셋 ℃', dTw: '금형 온도 오프셋 ℃', alpha: '열확산 계수 mm²/s', h: '반두께 mm' };

export function WorkView() {
  const sp = useSearchParams();
  const mid = machineById(sp.get('m'))?.id ?? PINN_MACHINE;
  return <WorkBody mid={mid} shotQ={sp.get('shot')} />;
}

function WorkBody({ mid, shotQ }: { mid: string; shotQ: string | null }) {
  const e = useEngine();
  const router = useRouter();
  const m = machineById(mid)!;
  const go = (q: { m?: string; shot?: string | null }) => {
    const p = new URLSearchParams();
    p.set('m', q.m ?? mid);
    if (q.shot) p.set('shot', q.shot);
    router.replace(`/work?${p.toString()}`, { scroll: false });
  };
  return (
    <>
      <PageHead>
        <PageTitle>설비 작업</PageTitle>
        <Segmented
          label="호기 선택" value={mid} onChange={(v) => go({ m: v })}
          items={MACHINES.map((x) => ({ value: x.id, label: `${x.no}호기`, dot: e.hasData(x.id), dim: !e.hasData(x.id), title: machineSub(x) }))}
        />
      </PageHead>
      <Ready>
        <Machine m={m} shotQ={shotQ} go={go} />
      </Ready>
    </>
  );
}

function Machine({ m, shotQ, go }: { m: MachineDef; shotQ: string | null; go: (q: { m?: string; shot?: string | null }) => void }) {
  const e = useEngine();
  const ids = e.shots(m.id);
  const head = e.head(m.id);
  const sid = shotQ && e.records[shotQ]?.machine === m.id ? shotQ : head;
  const rec = e.rec(sid);
  useUiContext({ view: 'work', workMid: m.id, workShot: rec?.id });

  if (!e.linked(m) || !rec) {
    return (
      <Card>
        <Empty icon="link" title={`${m.no}호기 데이터 연결 전`}>
          <Text>지금 Shot 데이터가 들어오는 설비는 10호기 · 7호기입니다. 이 호기는 수집(Edge) 연결 뒤 같은 화면으로 채워집니다.</Text>
          <Row $justify="center" style={{ marginTop: 12 }}>
            <Button $v="secondary" $size="sm" onClick={() => go({ m: 'M20' })}>10호기 보기</Button>
            <Button $v="secondary" $size="sm" onClick={() => go({ m: 'M13' })}>7호기 보기</Button>
          </Row>
        </Empty>
      </Card>
    );
  }

  const idx = ids.indexOf(rec.id);
  const older = ids[idx + 1], newer = idx > 0 ? ids[idx - 1] : undefined;
  const following = !shotQ || shotQ === head;

  return (
    <Stack $gap={16}>
      <Card>
        <CardHead
          title={`${m.no}호기 · Shot #${rec.shot}`}
          right={<>
            <Button $size="sm" $v="secondary" disabled={!older} onClick={() => go({ shot: older })}><Icon name="left" size={14} />이전</Button>
            <Button $size="sm" $v="secondary" disabled={!newer} onClick={() => go({ shot: newer })}>다음<Icon name="right" size={14} /></Button>
            <Button $size="sm" $v={following ? 'ghost' : 'primary'} disabled={following} onClick={() => go({ shot: null })}>최신 따라가기</Button>
          </>}
        />
        <Grid $min={170} $gap={10}>
          <Stat><span>제품 ID</span><b style={{ fontSize: 15 }}><ProductLink id={rec.id} /></b></Stat>
          <Stat><span>품목</span><b style={{ fontSize: 15 }}>{rec.pc}</b><em>{e.products[rec.pc]?.weight_kg != null ? `기준 중량 ${e.products[rec.pc].weight_kg} kg` : ''}</em></Stat>
          <Stat><span>합성 시각</span><b style={{ fontSize: 15 }}>{synthTime(rec.t)}</b><em>받은 시각 {clock(rec.receivedAt)}</em></Stat>
          <Stat><span>냉각 여유</span><b>{rec.th ? <>{sg(rec.th.margin)}<small>s</small></> : '—'}</b><em>{rec.th ? <JudgeBadge judge={rec.th.judge} /> : '값 없음'}</em></Stat>
          <Stat><span>{rec.live ? '데이터' : '재생 위치'}</span><b style={{ fontSize: 15 }}>{rec.pos ? `${rec.pos.k + 1} / ${rec.pos.n}` : '실시간'}</b><em>{rec.pos ? `${rec.pos.loop + 1}회째 재생` : 'control-feed'}</em></Stat>
        </Grid>
        <Todo rec={rec} />
      </Card>

      <Cols>
        <Stack $gap={16}>
          <Cooling rec={rec} />
          <Outputs rec={rec} />
          <NextShot e={e} m={m} rec={rec} canAct={following || rec.id === head} />
        </Stack>
        <Stack $gap={16}>
          <Sensors e={e} m={m} rec={rec} ids={ids} idx={idx} />
          <Quality rec={rec} />
          <Truth rec={rec} />
          <Card>
            <CardHead title="조치 이력" />
            {(() => {
              const logs = e.pinn.log.filter((l) => l.machine === m.id).slice(0, 10);
              return logs.length ? (
                <Timeline>{logs.map((l, i) => <li key={i}><time>{l.hm || clock(l.at)}</time><div>{l.text}{l.who ? <span className="who">{l.who}</span> : null}</div></li>)}</Timeline>
              ) : <Empty title="이 호기 조치 기록 없음" />;
            })()}
          </Card>
        </Stack>
      </Cols>

      <Card>
        <CardHead title="최근 Shot" />
        <TableWrap>
          <Table>
            <thead><tr><th>제품 ID</th><th className="num">Shot</th><th>합성 시각</th><th className="num">취출 가능</th><th className="num">냉각 여유</th><th>판정</th><th>P1</th><th>MES</th><th>표시</th></tr></thead>
            <tbody>
              {ids.slice(0, 12).map((id) => {
                const x = e.records[id];
                const warn = x.flags.filter((f) => f.level !== 'info');
                return (
                  <tr key={id} data-click data-on={id === rec.id ? '1' : undefined} onClick={() => go({ shot: id === head ? null : id })}>
                    <td><ProductLink id={x.id} /></td>
                    <td className="num">#{x.shot}</td>
                    <td>{synthTime(x.t)}</td>
                    <td className="num">{x.th ? `${fx(x.th.t_eject)} s` : '—'}</td>
                    <td className="num">{x.th ? `${sg(x.th.margin)} s` : '—'}</td>
                    <td>{x.th ? <JudgeBadge judge={x.th.judge} /> : <Muted>—</Muted>}</td>
                    <td>{x.p1.status === 'estimated' ? `${fx(x.p1.fill)}%` : <Muted>{x.p1.status === 'hold' ? '보류' : x.p1.status === 'pending' ? '대기' : '없음'}</Muted>}</td>
                    <td>{x.mes ? <Badge tone={x.mes.j === 'OK' ? 'success' : 'danger'}>{x.mes.j}{x.mes.code_ko ? ` · ${x.mes.code_ko}` : ''}</Badge> : <Muted>—</Muted>}</td>
                    <td>{warn.length ? <Badge tone={warn.some((f) => f.level === 'alarm') ? 'danger' : 'warning'}>{warn.length}건</Badge> : <Muted>—</Muted>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
        <Note>행을 누르면 그 Shot을 봅니다. 최신 Shot을 누르거나 ‘최신 따라가기’를 누르면 새 Shot이 들어올 때마다 따라갑니다.</Note>
      </Card>
    </Stack>
  );
}

function Todo({ rec }: { rec: ShotRecord }) {
  const items: Array<[ReactNode, string]> = [];
  for (const f of rec.flags) {
    if (f.level === 'alarm') items.push([<Badge key="a" tone="danger" dot>이상</Badge>, `${f.text} → 제품 격리 · 실측 중량 확인(품질 담당)`]);
    else if (f.src === 'cool') items.push([<Badge key="c" tone="warning" dot>주의</Badge>, `${f.text} · 냉각 타이머 변경은 공정 엔지니어 판단`]);
    else items.push([<Badge key="i" tone="neutral">참고</Badge>, f.text]);
  }
  if (!items.length) items.push([<Badge key="ok" tone="success" dot>정상</Badge>, '할 일 없음 · 현재 조건 유지']);
  return <Flags>{items.map(([b, t], i) => <li key={i}><span>{b}</span><span>{t}</span></li>)}</Flags>;
}

function Cooling({ rec }: { rec: ShotRecord }) {
  const th = rec.th, p = rec.thp;
  const pinnGraph = p && p.s === 'estimated' && p.t && p.Tc ? p : null;
  const O3 = p?.O3, O4 = p?.O4;
  return (
    <Card>
      <CardHead title={th?.src === 'pinn' ? '냉각 PINN v0' : '냉각 계산(해석식 v0)'} right={p ? <><Badge tone={S_KO[p.s]?.[1] ?? 'neutral'}>{S_KO[p.s]?.[0] ?? p.s}</Badge>{p.calib === 'prior' ? <Badge tone="neutral">미보정</Badge> : null}</> : null} />
      {th ? (
        <>
          <Grid $min={130} $gap={10}>
            <Stat><span>취출 가능</span><b>{fx(th.t_eject)}<small>s</small></b><em>{O3?.t ? `P5~P95 ${rg(O3.t)} s` : th.inp.criterion || '단면 평균'}</em></Stat>
            <Stat><span>형개 시각</span><b>{fx(th.t_open)}<small>s</small></b><em>보압 {fx(th.hold)} + 냉각 {fx(th.cool)}</em></Stat>
            <Stat><span>냉각 여유</span><b>{sg(th.margin)}<small>s</small></b><em>{O3?.margin ? `P5~P95 ${rg(O3.margin)} s` : <JudgeBadge judge={th.judge} />}</em></Stat>
            <Stat><span>게이트 고화</span><b>{fx(th.t_gate)}<small>s</small></b><em>{O4?.t ? `P5~P95 ${rg(O4.t)} s` : '—'}</em></Stat>
            <Stat><span>필요 냉각 타이머</span><b>{fx(th.need_cool)}<small>s</small></b><em>지금 {fx(th.cool)} s</em></Stat>
            <Stat><span>형개 때 온도</span><b>{fx(th.Tavg)}<small>℃</small></b><em>중심 {fx(th.Tc)} ℃</em></Stat>
          </Grid>
          {pinnGraph ? (
            <>
              <SectionTitle>V/P 절환 뒤 온도 변화</SectionTitle>
              <CoolChartPinn p={pinnGraph} />
              <CoolLegend p={pinnGraph} />
              <SectionTitle>두께 방향 온도장</SectionTitle>
              <HeatStrip p={pinnGraph} />
              <HeatLegend p={pinnGraph} />
            </>
          ) : th.src === 'analytic' || rec.th0 ? (
            <>
              <SectionTitle>V/P 절환 뒤 온도 변화</SectionTitle>
              <CoolChartAnalytic th={th.src === 'analytic' ? th : { ...th, inp: { ...th.inp, alpha: rec.th0?.inp.alpha } }} />
              <AnalyticLegend th={th} />
              {th.src === 'pinn' ? <Text $mute>이 Shot에는 냉각 PINN 곡선이 실리지 않아(실시간 공급은 최근 몇 Shot만 곡선을 보냄) 해석식 v0 곡선을 대신 그렸습니다.</Text> : null}
            </>
          ) : null}
          {th.prof.length ? (
            <>
              <SectionTitle>형개 때 두께 방향 온도</SectionTitle>
              <ProfileBar prof={th.prof} inp={th.inp} />
            </>
          ) : null}
          {p?.cmp && p.cmp.dTc != null ? (
            <Callout style={{ marginTop: 14 }}>
              해석식 v0 대비 · 중심 온도 {sg(p.cmp.dTc)} ℃ · 단면 평균 {sg(p.cmp.dTa)} ℃ · 취출 가능 {sg(p.cmp.dt_eject, 2)} s · 게이트 고화 {sg(p.cmp.dt_gate, 2)} s
            </Callout>
          ) : null}
          <Note>
            {p ? `${p.label} · v${p.v}${p.sha ? ` · 가중치 ${p.sha}` : ''}${p.ms != null ? ` · 계산 ${Math.round(p.ms)} ms` : ''}${p.r ? ` · ${p.r}` : ''}. ` : ''}
            가정 물성 · 미보정 계수 기반 시험판 값이라 판단 참고용입니다. 냉각 여유 기준은 {MARGIN_OK} s입니다.
          </Note>
        </>
      ) : (
        <Empty icon="thermo" title="냉각 값 없음">{p?.s === 'hold' ? `냉각 PINN 보류 · ${p.r || ''}` : '냉각 계산 입력(노즐 수지 · 금형 표면 온도 · 냉각 타이머)이 없습니다.'}</Empty>
      )}
    </Card>
  );
}

function Outputs({ rec }: { rec: ShotRecord }) {
  const p = rec.thp, th0 = rec.th0;
  if (!p && !th0) return null;
  type OutRow = { o: string; name: string; s?: string; v?: Triple; unit?: string; note?: string; sub?: boolean };
  const rows: OutRow[] = [];
  if (p) {
    for (const k of ['O1', 'O2', 'O3', 'O4', 'O5', 'O6', 'O7'] as const) {
      const o = p[k] as (PinnOutputBase & { t?: Triple }) | undefined;
      if (!o) { rows.push({ o: k, name: O_NAME[k], s: 'unsupported', note: '응답에 없음' }); continue; }
      rows.push({ o: k, name: O_NAME[k], s: o.s, v: o.t, unit: o.t ? 's' : undefined, note: o.what || o.r || (k === 'O3' && p.O3?.crit ? `기준 ${p.O3.crit} ${p.O3.T_eject ?? ''} ℃` : k === 'O4' && p.O4?.crit ? `기준 ${p.O4.crit} ${p.O4.T_noflow ?? ''} ℃` : '') });
      if (k === 'O3' && p.O3) {
        if (p.O3.margin) rows.push({ o: '', name: '냉각 여유', s: p.O3.s, v: p.O3.margin, unit: 's', note: p.O3.judge ? `판정 ${p.O3.judge}` : '', sub: true });
        if (p.O3.need_cool) rows.push({ o: '', name: '필요 냉각 타이머', s: p.O3.s, v: p.O3.need_cool, unit: 's', sub: true });
        if (p.O3.t_center) rows.push({ o: '', name: '중심 기준 취출 가능', s: p.O3.s, v: p.O3.t_center, unit: 's', sub: true });
      }
      if (k === 'O4' && p.O4?.t_avg) rows.push({ o: '', name: '단면 평균 기준 고화', s: p.O4.s, v: p.O4.t_avg, unit: 's', sub: true });
    }
  }
  return (
    <Card>
      <CardHead title="냉각 PINN 출력 O1~O7" />
      {p ? (
        <TableWrap>
          <Table>
            <thead><tr><th>출력</th><th>항목</th><th>상태</th><th className="num">P5</th><th className="num">P50</th><th className="num">P95</th><th>비고</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td><b>{r.o}</b></td>
                  <td style={r.sub ? { paddingLeft: 22, color: 'inherit' } : undefined}>{r.sub ? '└ ' : ''}{r.name}</td>
                  <td>{r.sub ? null : <Badge tone={S_KO[r.s || '']?.[1] ?? 'neutral'}>{S_KO[r.s || '']?.[0] ?? r.s}</Badge>}</td>
                  {r.v ? r.v.map((v, j) => <td key={j} className="num">{fx(v, 2)}{j === 1 && r.unit ? ` ${r.unit}` : ''}</td>) : <><td className="num"><Muted>—</Muted></td><td className="num"><Muted>—</Muted></td><td className="num"><Muted>—</Muted></td></>}
                  <td style={{ whiteSpace: 'normal', minWidth: 180, fontSize: 13 }}><Muted>{r.note}</Muted></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : <Text $mute>이 Shot은 냉각 PINN 결과 없이 해석식 v0만 있습니다.</Text>}

      <SectionTitle>판정 비교</SectionTitle>
      <TableWrap>
        <Table>
          <thead><tr><th>계산</th><th className="num">취출 가능</th><th className="num">형개</th><th className="num">냉각 여유</th><th className="num">게이트 고화</th><th>판정</th></tr></thead>
          <tbody>
            {p?.O3?.t ? (
              <tr><td>냉각 PINN v0 (P50)</td><td className="num">{fx(p.O3.t[1])} s</td><td className="num">{fx(p.t_open)} s</td><td className="num">{sg(p.O3.margin?.[1])} s</td><td className="num">{fx(p.O4?.t?.[1])} s</td><td><JudgeBadge judge={p.O3.judge} /></td></tr>
            ) : null}
            {th0 ? (
              <tr><td>해석식 v0</td><td className="num">{fx(th0.t_eject)} s</td><td className="num">{fx(th0.t_open)} s</td><td className="num">{sg(th0.margin)} s</td><td className="num">{fx(th0.t_gate)} s</td><td><JudgeBadge judge={th0.judge} /></td></tr>
            ) : null}
          </tbody>
        </Table>
      </TableWrap>
      {p?.coef ? <CoefFold p={p} /> : null}
      <Note>화면 판단은 냉각 PINN 추정이 있으면 P50을, 없으면 해석식 v0을 씁니다. ‘연결 전’ 출력은 서울대 냉각 PINN 정식판과 추가 센서를 붙인 뒤 채워집니다.</Note>
    </Card>
  );
}

function CoefFold({ p }: { p: CoolingPinn }) {
  return (
    <Fold>
      <summary>미지 계수 범위 (P5 · P50 · P95)</summary>
      <div>
        <Table>
          <thead><tr><th>계수</th><th className="num">P5</th><th className="num">P50</th><th className="num">P95</th></tr></thead>
          <tbody>
            {Object.entries(p.coef || {}).map(([k, v]) => (
              <tr key={k}><td>{COEF_KO[k] || k}</td>{v.map((x, j) => <td key={j} className="num">{x}</td>)}</tr>
            ))}
          </tbody>
        </Table>
      </div>
    </Fold>
  );
}

function Sensors({ e, m, rec, ids, idx }: { e: PilamEngine; m: MachineDef; rec: ShotRecord; ids: string[]; idx: number }) {
  const hist = ids.slice(idx, idx + 20).reverse().map((id) => e.records[id]);
  return (
    <Card>
      <CardHead title="센서 관측" />
      <SensorGrid>
        {OBS.map(([k, name, unit, d]) => {
          const v = rec.obs[k];
          if (v == null) return null;
          const vals = hist.map((x) => x.obs[k]).filter((x): x is number => x != null);
          return (
            <Stat key={k}>
              <span>{name}</span>
              <b>{fx(v, d)}<small>{unit}</small></b>
              <Sparkline values={vals} />
            </Stat>
          );
        })}
      </SensorGrid>
      <Note>작은 선은 이 Shot까지 최근 20 Shot 추이입니다. {m.no}호기 사출기 · 추가 센서(노즐 수지 · 금형 표면) 값입니다.</Note>
    </Card>
  );
}

function Quality({ rec }: { rec: ShotRecord }) {
  const w = rec.weight;
  const has = w.pred != null && w.base != null;
  const lo = has ? w.base! - w.tol * 3 : 0, hi = has ? w.base! + w.tol * 3 : 1;
  const P = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100));
  const out = has && Math.abs(w.pred! - w.base!) > w.tol;
  return (
    <Card>
      <CardHead title="품질" right={rec.mes ? <Badge tone={rec.mes.j === 'OK' ? 'success' : 'danger'} dot>MES {rec.mes.j}</Badge> : null} />
      {has ? (
        <>
          <Row $justify="space-between"><b style={{ fontSize: 20 }}>{fx(w.pred, 2)} <Muted style={{ fontSize: 13 }}>kg</Muted></b><Muted style={{ fontSize: 13 }}>기준 {fx(w.base, 2)} ± {w.tol}</Muted></Row>
          <WBar role="img" aria-label={`중량 ${fx(w.pred, 2)} kg, 기준 ${fx(w.base, 2)} ± ${w.tol}`}>
            <div className="track" />
            <div className="ok" style={{ left: `${P(w.base! - w.tol)}%`, width: `${P(w.base! + w.tol) - P(w.base! - w.tol)}%` }} />
            <div className="base" style={{ left: `${P(w.base!)}%` }} />
            <b style={{ left: `${P(w.pred!)}%`, background: out ? '#DC2626' : '#3563E9' }} />
          </WBar>
        </>
      ) : <Text $mute>중량 값이 없습니다.</Text>}
      <KV style={{ marginTop: 10 }}>
        {rec.mes ? <><dt>MES 검사</dt><dd>중량 {rec.mes.wj || '—'} · 비전 {rec.mes.vj || '—'} · 종합 {rec.mes.j || '—'}{rec.mes.code_ko ? ` · ${rec.mes.code_ko}` : ''}</dd></> : <><dt>MES 검사</dt><dd><Muted>이 호기는 MES 저울 연결 전</Muted></dd></>}
        <dt>냉각 → 수축</dt><dd>{rec.thp?.O5?.s === 'estimated' ? '추정' : <Muted>{rec.thp?.O5?.r || '중량 · 수축 예측 연결 전'}</Muted>}</dd>
      </KV>
      <Note>{w.src}</Note>
    </Card>
  );
}

function Truth({ rec }: { rec: ShotRecord }) {
  const tr = rec.truth;
  if (!tr) return null;
  const tp = rec.thp, th = rec.th;
  // 정답 게이트 고화는 사출 시작 기준 → 관측 충전 시간을 빼서 V/P 뒤 기준으로 맞춤(원본 work.js 와 같음)
  const gt = tr.gf != null && rec.obs.fillT != null ? tr.gf - rec.obs.fillT : null;
  const rows: Array<[string, string, number, number | null | undefined, number | null | undefined, number]> = [
    ['초기 수지 온도(노즐 수지 관측)', '℃', 1, tp?.inp?.Ti ?? th?.inp?.Ti, tr.melt, 2],
    ['금형 벽 온도(금형 표면 관측)', '℃', 1, tp?.inp?.Tw ?? th?.inp?.Tw, tr.wall, 2],
    ['게이트 고화 · 게이트 중심 기준', 's', 1, tp?.O4?.t?.[1] ?? th?.t_gate, gt, 0.5],
    ['게이트 고화 · 단면 평균 기준', 's', 1, tp?.O4?.t_avg?.[1], gt, 0.5],
    ['제품 중량', 'kg', 3, rec.weight.pred, tr.w, 0.15],
    ['(이전 충전 모델) V/P 충전', '%', 1, rec.p1.fill, tr.fill != null ? tr.fill * 100 : null, 2],
  ];
  return (
    <Card>
      <CardHead title="합성 정답 비교" />
      <Table>
        <thead><tr><th>항목</th><th className="num">추정 · 관측</th><th className="num">합성 정답</th><th className="num">차이</th></tr></thead>
        <tbody>
          {rows.map(([name, unit, d, est, ans, tol]) => {
            const diff = est != null && ans != null ? est - ans : null;
            return (
              <tr key={name}>
                <td style={{ whiteSpace: 'normal' }}>{name}</td>
                <td className="num">{est != null ? `${fx(est, d)} ${unit}` : '—'}</td>
                <td className="num">{ans != null ? `${fx(ans, d)} ${unit}` : '—'}</td>
                <td className="num" style={diff != null && Math.abs(diff) > tol ? { color: '#B45309', fontWeight: 600 } : undefined}>{diff != null ? sg(diff, d) : '—'}</td>
              </tr>
            );
          })}
          <tr><td>미성형</td><td className="num">{rec.mes ? (rec.mes.code === 'S' ? '검사 미성형' : `검사 ${rec.mes.j}`) : '—'}</td><td className="num">{tr.short == null ? '—' : tr.short ? '미성형' : '양품'}</td><td /></tr>
        </tbody>
      </Table>
      <Note>합성 DB(L0)가 만든 정답이라 현장에서는 알 수 없는 값이며 모델 검증용입니다. 게이트 고화 정답은 사출 시작 기준에서 관측 충전 시간을 빼 V/P 뒤 기준으로 맞췄고, 단면 평균 1차 모드 기준이라 게이트 중심 기준 값과는 정의 차이가 있습니다. 취출 가능 시각 정답은 없습니다.</Note>
    </Card>
  );
}

function NextShot({ e, m, rec, canAct }: { e: PilamEngine; m: MachineDef; rec: ShotRecord; canAct: boolean }) {
  const router = useRouter();
  const x = decide(rec);
  const card = workCard(e, m.id, rec);
  const cands = e.candidatesFor(rec);
  const pendKey = new Set(e.pendingRequests().map((r) => r.key));
  const request = (c: UiCandidate) => {
    const r = e.requestApproval(c, rec.id, '허용 범위 밖 후보 · 엔지니어 판단 요청');
    if (r) router.push(`/approval?id=${r.id}`);
  };
  return (
    <Card>
      <CardHead title="다음 Shot 조건" />
      <Callout $tone={x.d.kind === 'rec' ? 'warn' : x.d.kind === 'hold' ? 'info' : 'ok'}>
        <b>{x.d.title}</b>
        <ul style={{ paddingLeft: 18, marginTop: 4 }}>{x.d.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
      </Callout>
      {x.rows.length > 1 ? (
        <>
          <SectionTitle>냉각 타이머 후보</SectionTitle>
          <TableWrap>
            <Table>
              <thead><tr><th>후보</th><th>변경</th><th>근거</th><th className="num">다음 냉각 여유</th><th>허용 범위</th></tr></thead>
              <tbody>
                {x.rows.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.label}</b></td><td>{r.change}</td><td><Muted>{r.basis}</Muted></td>
                    <td className="num">{sg(r.margin)} s</td>
                    <td>{r.id === '0' ? <Muted>—</Muted> : <Badge tone={r.inside ? 'success' : 'warning'}>{r.inside ? '안' : '밖'}</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </>
      ) : null}
      {card ? <div style={{ marginTop: 14 }}><ReplyView parts={[card]} /></div> : null}
      <Text $mute style={{ marginTop: 12 }}>
        금형 온도는 금형 표면 {fx(rec.obs.surf)} ℃ · 냉각수 {fx(rec.obs.water)} ℃입니다. 금형 온도 조정 후보(O7)는 냉각 PINN 정식판 연결 뒤 나옵니다.
      </Text>

      <Fold>
        <summary>(이전 충전 모델) P1 충전 상태 · V/P 조건 후보</summary>
        <div>
          {rec.p1.status === 'estimated' ? (
            <>
              <Text>V/P 시점 충전 {fx(rec.p1.fill)}%{rec.ref != null ? ` · 품목 기준 ${fx(rec.ref)}%` : ''} · 선단 {fx(rec.p1.front, 0)} mm · 선단 온도 {fx(rec.p1.frontC)} ℃</Text>
              {rec.geo ? <PressureChart p1={rec.p1} len={rec.geo.L} sensors={rec.geo.sensors.filter((s): s is number => s != null)} /> : null}
            </>
          ) : <Text $mute>P1 {rec.p1.status === 'hold' ? `보류 · ${holdKo(rec.p1.code)}` : rec.p1.reason}</Text>}
          {m.id === PINN_MACHINE ? (
            cands.length ? (
              <Stack $gap={10} style={{ marginTop: 12 }}>
                {cands.map((c) => {
                  const waiting = pendKey.has(c.key);
                  return (
                    <div key={c.id} style={{ border: '1px solid #E6E9F0', borderRadius: 10, padding: 12 }}>
                      <Row $justify="space-between" $wrap>
                        <b style={{ fontSize: 13.5 }}>{c.id} · {c.title}</b>
                        <Row $gap={6}>{c.srv ? <Badge>{c.srv}</Badge> : null}<Badge tone={c.inside ? 'success' : 'warning'}>{c.inside ? '허용 범위 안' : '허용 범위 밖'}</Badge></Row>
                      </Row>
                      <Text style={{ marginTop: 4 }}>{c.label} {fx(c.from, c.d)} → {fx(c.to, c.d)} {c.unit}{c.exp.note ? ` · ${c.exp.note}` : ''}{c.exp.fill != null ? ` · 기대 충전 ${fx(c.exp.fill)}%` : ''}</Text>
                      <RangeBar range={c.range} from={c.from} to={c.to} inside={c.inside} d={c.d} />
                      <Row $gap={6} style={{ marginTop: 6 }}>
                        {c.inside ? (
                          <Button $size="sm" $v="primary" disabled={!canAct || !c.adoptable} onClick={() => e.adopt(c, rec.id)}>채택</Button>
                        ) : (
                          <Button $size="sm" $v="warning" disabled={!canAct || waiting} onClick={() => request(c)}>{waiting ? '승인 대기 중' : '엔지니어 승인 요청'}</Button>
                        )}
                        <Button $size="sm" $v="ghost" disabled={!canAct} onClick={() => e.keep(rec.id)}>이번엔 유지</Button>
                      </Row>
                    </div>
                  );
                })}
              </Stack>
            ) : <Text $mute style={{ marginTop: 10 }}>이 Shot에는 플랫폼 후보가 없습니다.</Text>
          ) : <Text $mute style={{ marginTop: 10 }}>후보 · 승인 흐름은 10호기만 연결돼 있습니다.</Text>}
          {m.id === PINN_MACHINE ? (
            <Note>
              {e.conn.mode === 'live' ? '채택은 /api/pinn/candidates/{uid}/adopt, 승인 요청은 /request 로 보냅니다. ' : '재생 모드 후보는 화면 시연값(A: V/P −1 mm, B: 3단 속도 ×1.12)이고 결과는 이 화면 기록에만 남습니다. '}
              버튼은 최신 Shot을 볼 때만 누를 수 있습니다.
              {!canAct ? ' 지금은 지난 Shot을 보고 있습니다.' : ''}
            </Note>
          ) : null}
        </div>
      </Fold>
      {canAct ? null : <ButtonLink href={`/work?m=${m.id}`} $v="ghost" $size="sm" style={{ marginTop: 10 }}>최신 Shot으로</ButtonLink>}
    </Card>
  );
}
