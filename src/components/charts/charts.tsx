'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styled from 'styled-components';
import type { CoolingPinn } from '@/lib/feed/types';
import type { CoolState, P1State } from '@/lib/domain/records';
import { fx } from '@/lib/format';

// 그래프 — 원본 work.js · approval.js 의 SVG 그림을 React 로 옮김. 서버가 준 곡선 · 신뢰 범위 · 온도장을 그대로 그림(다시 계산하지 않음).

const Svg = styled.svg`
  width: 100%; height: auto; display: block; overflow: visible;
  /* 그래프 글자: 진한 색 + 흰 테두리(paint-order) — 곡선 · 범위 띠와 겹쳐도 읽히게 */
  text { font-size: 12px; font-weight: 500; fill: ${({ theme }) => theme.chart.axis}; font-family: inherit; paint-order: stroke; stroke: #fff; stroke-width: 3.5px; stroke-linejoin: round; }
  .rt { fill: ${({ theme }) => theme.chart.refText}; font-weight: 600; }
  .grid { stroke: ${({ theme }) => theme.chart.grid}; stroke-width: 1; }
  .ref { stroke: ${({ theme }) => theme.chart.ref}; stroke-dasharray: 4 4; stroke-width: 1; }
  .ln { fill: none; stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; }
  .c { stroke: ${({ theme }) => theme.chart.center}; }
  .a { stroke: ${({ theme }) => theme.chart.avg}; }
  .v0 { stroke: ${({ theme }) => theme.chart.v0}; stroke-width: 1.4; stroke-dasharray: 5 4; }
  .bc { fill: ${({ theme }) => theme.chart.centerBand}; }
  .ba { fill: ${({ theme }) => theme.chart.avgBand}; }
  .vg { stroke: ${({ theme }) => theme.chart.gate}; stroke-width: 1.5; }
  .vo { stroke: ${({ theme }) => theme.chart.open}; stroke-width: 1.5; stroke-dasharray: 3 3; }
  .ve { stroke: ${({ theme }) => theme.chart.eject}; stroke-width: 1.5; }
  .bg { fill: ${({ theme }) => theme.chart.gateBand}; }
  .be { fill: ${({ theme }) => theme.chart.ejectBand}; }
  .tg { fill: ${({ theme }) => theme.chart.gateText}; font-weight: 700; }
  .to { fill: ${({ theme }) => theme.chart.open}; font-weight: 700; }
  .te { fill: ${({ theme }) => theme.chart.ejectText}; font-weight: 700; }
  .nf { fill: none; stroke: #fff; stroke-width: 1.4; stroke-dasharray: 3 2; }
  .tr { fill: none; stroke: ${({ theme }) => theme.color.primary}; stroke-width: 2; }
  .dot { fill: ${({ theme }) => theme.color.primary}; }
  .dot.w { fill: ${({ theme }) => theme.color.warning}; }
  .hd { fill: ${({ theme }) => theme.color.borderStrong}; }
  .thr { stroke: ${({ theme }) => theme.color.warning}; stroke-dasharray: 5 4; stroke-width: 1.2; }
  .thr-t { fill: ${({ theme }) => theme.color.warningText}; font-weight: 600; }
  .dec { stroke: ${({ theme }) => theme.color.success}; stroke-width: 1.5; stroke-dasharray: 2 3; }
  .unfill { fill: ${({ theme }) => theme.color.neutralSoft}; }
  .pl { fill: none; stroke: ${({ theme }) => theme.color.primary}; stroke-width: 2.2; }
  .band { fill: ${({ theme }) => theme.chart.avgBand}; }
  .sens { stroke: ${({ theme }) => theme.chart.ref}; stroke-dasharray: 3 3; }
  .hid { fill: ${({ theme }) => theme.color.surface}; stroke: ${({ theme }) => theme.color.primary}; stroke-width: 2; }
  .front { fill: ${({ theme }) => theme.color.warning}; }
`;

const W = 560, H = 210, L = 46, R = 14, T = 14, B = 30, PW = W - L - R, PH = H - T - B;

/** 냉각 PINN v0: 중심 · 단면 평균 온도 P50 + P5~P95 띠, 해석식 v0 비교, 게이트 고화 · 형개 · 취출 가능 */
export function CoolChartPinn({ p, showV0 = true }: { p: CoolingPinn; showV0?: boolean }) {
  if (!p.t || !p.Tc || !p.Ta || p.t_end == null) return null;
  const q = p.inp, O3 = p.O3, O4 = p.O4, ts = p.t, tmax = p.t_end;
  const ymin = Math.floor(q.Tw / 20) * 20, ymax = Math.ceil(Math.max(q.Ti, ...p.Tc[2]) / 20) * 20;
  const X = (s: number) => L + (Math.min(s, tmax) / tmax) * PW;
  const Y = (v: number) => T + PH - ((v - ymin) / (ymax - ymin || 1)) * PH;
  const pts = (arr: number[]) => arr.map((v, i) => `${X(ts[i]).toFixed(1)},${Y(v).toFixed(1)}`);
  const band = (lo: number[], hi: number[]) => `${pts(hi).join(' ')} ${pts(lo).reverse().join(' ')}`;
  const step = tmax > 60 ? 20 : 10;
  const grid: ReactNode[] = [];
  for (let v = ymin; v <= ymax; v += 40) grid.push(<g key={`y${v}`}><line className="grid" x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{v}</text></g>);
  for (let s = 0; s <= tmax - 4; s += step) grid.push(<text key={`x${s}`} x={X(s)} y={H - 10} textAnchor="middle">{s}</text>);
  // 기준선 글자 자리: 무유동은 오른쪽 끝(곡선이 이미 아래로 내려간 곳), 취출 기준은 왼쪽(곡선이 아직 위에 있는 곳 — 오른쪽 끝은 곡선과 늘 겹침)
  const hl = (v: number, txt: string, left = false) => <g><line className="ref" x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text className="rt" x={left ? L + 6 : W - R - 2} y={Y(v) - 5} textAnchor={left ? 'start' : 'end'}>{txt}</text></g>;
  const vb = (rg: number[] | undefined, cls: string) => (rg ? <rect className={cls} x={X(rg[0])} y={T} width={Math.max(1.5, X(rg[2]) - X(rg[0]))} height={PH} /> : null);
  const vl = (s: number | undefined, txt: string, cls: string, tcls: string, dy: number) =>
    s == null ? null : <g><line className={cls} x1={X(s)} x2={X(s)} y1={T} y2={T + PH} /><text className={tcls} x={Math.min(X(s) + 3, W - R - 100)} y={T + dy}>{txt}</text></g>;
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="V/P 절환 뒤 시간에 따른 중심·단면 평균 온도(냉각 PINN v0 중앙값과 P5~P95 범위)">
      {grid}
      {vb(O4?.t, 'bg')}{vb(O3?.t, 'be')}
      {hl(q.T_noflow, `무유동 ${q.T_noflow} °C`)}{hl(q.T_eject, `취출 기준 ${q.T_eject} °C`, true)}
      <polygon className="bc" points={band(p.Tc[0], p.Tc[2])} />
      <polygon className="ba" points={band(p.Ta[0], p.Ta[2])} />
      {showV0 && p.cmp?.v0_Tc && p.cmp.v0_Ta ? <><polyline className="ln v0" points={pts(p.cmp.v0_Tc).join(' ')} /><polyline className="ln v0" points={pts(p.cmp.v0_Ta).join(' ')} /></> : null}
      {vl(O4?.t?.[1], `게이트 고화 ${fx(O4?.t?.[1])}s`, 'vg', 'tg', 10)}
      {vl(p.t_open, `형개 ${fx(p.t_open)}s`, 'vo', 'to', 24)}
      {vl(O3?.t?.[1], `취출 가능 ${fx(O3?.t?.[1])}s`, 've', 'te', 38)}
      <polyline className="ln c" points={pts(p.Tc[1]).join(' ')} />
      <polyline className="ln a" points={pts(p.Ta[1]).join(' ')} />
      <text x={L} y={T - 3}>°C</text>
      <text x={W - R} y={H - 10} textAnchor="end">V/P 뒤 s</text>
    </Svg>
  );
}

const HEAT: Array<[number, [number, number, number]]> = [[0, [52, 86, 170]], [0.35, [122, 162, 255]], [0.6, [251, 191, 36]], [1, [232, 89, 12]]];
export function heatCol(k0: number): string {
  const k = Math.max(0, Math.min(1, k0));
  let i = 0;
  while (i < HEAT.length - 2 && k > HEAT[i + 1][0]) i++;
  const [a, ca] = HEAT[i], [b, cb] = HEAT[i + 1], u = (k - a) / (b - a || 1);
  return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * u)).join(',')})`;
}
export const HEAT_CSS = `linear-gradient(90deg, ${HEAT.map(([k]) => `${heatCol(k)} ${k * 100}%`).join(', ')})`;

/** 두께(세로: 벽 → 중심 → 벽) × 시간 온도장, 흰 점선 = 무유동 온도 경계(바깥 = 고화층) */
export function HeatStrip({ p }: { p: CoolingPinn }) {
  if (!p.t || !p.Z || !p.Z.length || p.t_end == null) return null;
  const HH = 108, t = 6, b = 22, ph = HH - t - b, q = p.inp, ts = p.t, Z = p.Z, nx = Z[0].length, tend = p.t_end;
  const X = (s: number) => L + (s / tend) * PW, dy = ph / nx, half = Math.floor(nx / 2);
  const cells: ReactNode[] = [];
  for (let i = 0; i < ts.length; i++) {
    const x0 = i === 0 ? X(0) : (X(ts[i - 1]) + X(ts[i])) / 2;
    const x1 = i === ts.length - 1 ? X(tend) : (X(ts[i]) + X(ts[i + 1])) / 2;
    for (let j = 0; j < nx; j++)
      cells.push(<rect key={`${i}-${j}`} x={x0.toFixed(1)} y={(t + j * dy).toFixed(1)} width={(x1 - x0 + 0.6).toFixed(1)} height={(dy + 0.6).toFixed(1)} fill={heatCol((Z[i][j] - q.Tw) / (q.Ti - q.Tw || 1))}><title>{`${fx(ts[i])} s · ${fx(Z[i][j])} °C`}</title></rect>);
  }
  const fr = ts.map((_, i) => {
    let k = 0;
    while (k <= half && Z[i][k] <= q.T_noflow) k++;
    if (k === 0) return 0;
    if (k > half) return nx / 2;
    const a = Z[i][k - 1], c = Z[i][k];
    return k - 0.5 + (q.T_noflow - a) / ((c - a) || 1);
  });
  const top = fr.map((d, i) => `${X(ts[i]).toFixed(1)},${(t + d * dy).toFixed(1)}`).join(' ');
  const bot = fr.map((d, i) => `${X(ts[i]).toFixed(1)},${(t + ph - d * dy).toFixed(1)}`).join(' ');
  const xo = X(p.t_open), step = tend > 60 ? 20 : 10;
  const ax: ReactNode[] = [];
  for (let s = 0; s <= tend - 4; s += step) ax.push(<text key={s} x={X(s)} y={HH - 7} textAnchor="middle">{s}</text>);
  return (
    <Svg viewBox={`0 0 ${W} ${HH}`} role="img" aria-label="두께 방향 × 시간 온도장(냉각 PINN v0 중앙 표본)">
      {cells}
      <polyline className="nf" points={top} /><polyline className="nf" points={bot} />
      <line className="vo" x1={xo} x2={xo} y1={t} y2={t + ph} />
      <text x={L - 6} y={t + 9} textAnchor="end">벽</text>
      <text x={L - 6} y={t + ph / 2 + 4} textAnchor="end">중심</text>
      <text x={L - 6} y={t + ph} textAnchor="end">벽</text>
      {ax}
      <text x={W - R} y={HH - 7} textAnchor="end">V/P 뒤 s</text>
    </Svg>
  );
}

// 냉각 해석 계산 v0 곡선(1차원 판 해석해, 플랫폼 cooling.py 와 같은 식) — 냉각 PINN 값이 없을 때만
function thetaC(xf: number, t: number, h: number, a: number) { if (t <= 0) return 1; let s = 0; for (let i = 0; i < 25; i++) { const n = 2 * i + 1; s += (4 / (n * Math.PI)) * Math.sin(n * Math.PI * xf) * Math.exp(-((n * Math.PI) ** 2) * a * t / (h * h)); } return s; }
function thetaA(t: number, h: number, a: number) { if (t <= 0) return 1; let s = 0; for (let i = 0; i < 25; i++) { const n = 2 * i + 1; s += (8 / ((n * Math.PI) ** 2)) * Math.exp(-((n * Math.PI) ** 2) * a * t / (h * h)); } return s; }
export function CoolChartAnalytic({ th }: { th: CoolState }) {
  const q = th.inp, alpha = q.alpha ?? 0.0595;
  const tmax = Math.ceil((Math.max(th.t_open, th.t_eject || 0) * 1.15) / 5) * 5;
  const ymin = Math.floor(q.Tw / 20) * 20, ymax = Math.ceil(q.Ti / 20) * 20;
  const X = (s: number) => L + (s / tmax) * PW, Y = (v: number) => T + PH - ((v - ymin) / (ymax - ymin || 1)) * PH, Tm = (k: number) => q.Tw + k * (q.Ti - q.Tw);
  const ts = Array.from({ length: 81 }, (_, i) => (i / 80) * tmax);
  const pc = ts.map((s) => `${X(s).toFixed(1)},${Y(Tm(thetaC(0.5, s, q.h, alpha))).toFixed(1)}`).join(' ');
  const pa = ts.map((s) => `${X(s).toFixed(1)},${Y(Tm(thetaA(s, q.h, alpha))).toFixed(1)}`).join(' ');
  const grid: ReactNode[] = [];
  for (let v = ymin; v <= ymax; v += 40) grid.push(<g key={`y${v}`}><line className="grid" x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{v}</text></g>);
  for (let s = 0; s <= tmax - 4; s += 10) grid.push(<text key={`x${s}`} x={X(s)} y={H - 10} textAnchor="middle">{s}</text>);
  const vl = (s: number, txt: string, cls: string, tcls: string, dy: number) => <g><line className={cls} x1={X(s)} x2={X(s)} y1={T} y2={T + PH} /><text className={tcls} x={Math.min(X(s) + 3, W - R - 100)} y={T + dy}>{txt}</text></g>;
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="V/P 절환 뒤 시간에 따른 중심·단면 평균 온도(해석식 v0)">
      {grid}
      <line className="ref" x1={L} x2={W - R} y1={Y(q.T_noflow)} y2={Y(q.T_noflow)} /><text className="rt" x={W - R - 2} y={Y(q.T_noflow) - 5} textAnchor="end">무유동 {q.T_noflow} °C</text>
      <line className="ref" x1={L} x2={W - R} y1={Y(q.T_eject)} y2={Y(q.T_eject)} /><text className="rt" x={L + 6} y={Y(q.T_eject) - 5}>취출 기준 {q.T_eject} °C</text>
      {vl(th.t_gate, `게이트 고화 ${fx(th.t_gate)}s`, 'vg', 'tg', 10)}{vl(th.t_open, `형개 ${fx(th.t_open)}s`, 'vo', 'to', 24)}{vl(th.t_eject, `취출 가능 ${fx(th.t_eject)}s`, 've', 'te', 38)}
      <polyline className="ln c" points={pc} /><polyline className="ln a" points={pa} />
      <text x={L} y={T - 3}>°C</text><text x={W - R} y={H - 10} textAnchor="end">V/P 뒤 s</text>
    </Svg>
  );
}

// ── 범례 ──
const LegendBox = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; font-weight: 500; color: ${({ theme }) => theme.color.text}; margin: 10px 0 4px;
  span { display: inline-flex; align-items: center; gap: 6px; }
  i { display: inline-block; flex: none; }
  .ln { width: 16px; height: 0; border-top: 2.4px solid; }
  .ln.c { border-color: ${({ theme }) => theme.chart.center}; } .ln.a { border-color: ${({ theme }) => theme.chart.avg}; } .ln.v0 { border-top: 1.6px dashed ${({ theme }) => theme.chart.v0}; }
  .bd { width: 14px; height: 9px; border-radius: 2px; }
  .bd.c { background: ${({ theme }) => theme.chart.centerBand}; } .bd.a { background: ${({ theme }) => theme.chart.avgBand}; } .bd.g { background: ${({ theme }) => theme.chart.gateBand}; } .bd.e { background: ${({ theme }) => theme.chart.ejectBand}; }
  .dv { width: 0; height: 12px; border-left: 2px solid; }
  .dv.g { border-color: ${({ theme }) => theme.chart.gate}; } .dv.o { border-left: 2px dashed ${({ theme }) => theme.chart.open}; } .dv.e { border-color: ${({ theme }) => theme.chart.eject}; }
  .dh { width: 16px; border-top: 1.5px dashed ${({ theme }) => theme.chart.ref}; }
  .hbar { width: 90px; height: 9px; border-radius: 2px; }
  .nfk { width: 16px; height: 9px; background: #6b7fa8; border-top: 1.5px dashed #fff; }
  .dw { width: 8px; height: 8px; border-radius: 50%; background: ${({ theme }) => theme.color.warning}; }
`;
export function CoolLegend({ p }: { p: CoolingPinn }) {
  return (
    <LegendBox aria-label="냉각 그래프 범례">
      <span><i className="ln c" />중심 온도 P50</span><span><i className="bd c" />중심 P5~P95</span>
      <span><i className="ln a" />단면 평균 P50</span><span><i className="bd a" />평균 P5~P95</span>
      {p.cmp?.v0_Tc ? <span><i className="ln v0" />해석식 v0(비교)</span> : null}
      <span><i className="dv g" />게이트 고화 P50</span><span><i className="bd g" />게이트 고화 P5~P95</span>
      <span><i className="dv o" />형개 시각</span><span><i className="dv e" />취출 가능 P50</span><span><i className="bd e" />취출 가능 P5~P95</span>
      <span><i className="dh" />무유동 {p.inp.T_noflow} °C · 취출 기준 {p.inp.T_eject} °C</span>
    </LegendBox>
  );
}
export function HeatLegend({ p }: { p: CoolingPinn }) {
  return (
    <LegendBox aria-label="온도장 범례">
      <span>온도장(두께 × 시간, 중앙 표본)</span>
      <span>{fx(p.inp.Tw, 0)}<i className="hbar" style={{ background: HEAT_CSS }} />{fx(p.inp.Ti, 0)} °C</span>
      <span><i className="nfk" />무유동 {p.inp.T_noflow} °C 경계(바깥 = 고화층)</span>
      <span><i className="dv o" />형개 시각</span>
    </LegendBox>
  );
}
export function AnalyticLegend({ th }: { th: CoolState }) {
  return (
    <LegendBox>
      <span><i className="ln c" />중심 온도</span><span><i className="ln a" />단면 평균 온도</span>
      <span><i className="dv g" />게이트 고화</span><span><i className="dv o" />형개 시각</span><span><i className="dv e" />취출 가능</span>
      <span><i className="dh" />무유동 {th.inp.T_noflow} °C · 취출 기준 {th.inp.T_eject} °C</span>
    </LegendBox>
  );
}
export { LegendBox };

/** 형개 때 두께 방향 온도 11점(벽 → 중심 → 벽) */
const Prof = styled.div`
  display: flex; align-items: flex-end; gap: 3px; height: 50px; margin-top: 8px;
  i { flex: 1; border-radius: 2px 2px 0 0; min-width: 4px; }
`;
const ProfL = styled.div`
  display: flex; justify-content: space-between; font-size: 12.5px; color: ${({ theme }) => theme.color.textSub}; margin-top: 3px;
`;
export function ProfileBar({ prof, inp }: { prof: number[]; inp: { Tw: number; T_noflow: number; T_eject: number } }) {
  if (!prof.length) return null;
  const lo = inp.Tw, hi = Math.max(inp.T_noflow, ...prof);
  const col = (v: number) => (v > inp.T_noflow ? '#DC2626' : v > inp.T_eject ? '#D97706' : '#3563E9');
  return (
    <>
      <Prof>{prof.map((v, i) => <i key={i} title={`${fx(v)} °C`} style={{ height: `${8 + ((v - lo) / (hi - lo || 1)) * 40}px`, background: col(v) }} />)}</Prof>
      <ProfL><span>벽</span><span>두께 방향</span><span>벽</span></ProfL>
    </>
  );
}

/** 허용 범위 막대: 초록 = 허용 범위, 회색 점 = 현재, 파랑/빨강 점 = 추천(범위 안/밖) */
const RBar = styled.div<{ $big?: boolean }>`
  position: relative; height: ${({ $big }) => ($big ? 44 : 34)}px; margin: 6px 0 4px;
  .track { position: absolute; left: 0; right: 0; top: 10px; height: 8px; border-radius: 99px; background: ${({ theme }) => theme.color.neutralSoft}; }
  .ok { position: absolute; top: 10px; height: 8px; border-radius: 99px; background: ${({ theme }) => theme.color.successSoft}; border: 1px solid #BFE5CB; }
  b { position: absolute; top: 6px; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 1px ${({ theme }) => theme.color.borderStrong}; }
  .cur { background: ${({ theme }) => theme.color.textMute}; }
  .to { background: ${({ theme }) => theme.color.primary}; }
  .to.out { background: ${({ theme }) => theme.color.danger}; }
  span { position: absolute; top: 22px; font-size: 12.5px; font-weight: 500; color: ${({ theme }) => theme.color.textSub}; transform: translateX(-50%); white-space: nowrap; }
  span.tag { top: ${({ $big }) => ($big ? 28 : 22)}px; font-weight: 600; color: ${({ theme }) => theme.color.textSub}; }
`;
export function RangeBar({ range, from, to, inside, d = 1, big }: { range: [number, number]; from: number; to: number; inside: boolean; d?: number; big?: boolean }) {
  const [lo, hi] = range, span = hi - lo || 1, a = Math.min(lo - span * 0.35, from, to), z = Math.max(hi + span * 0.35, from, to);
  const P = (v: number) => Math.max(0, Math.min(100, ((v - a) / (z - a || 1)) * 100));
  return (
    <RBar $big={big} role="img" aria-label={`허용 범위 ${fx(lo, d)}~${fx(hi, d)}, 현재 ${fx(from, d)}, 추천 ${fx(to, d)}`}>
      <div className="track" />
      <div className="ok" style={{ left: `${P(lo)}%`, width: `${P(hi) - P(lo)}%` }} />
      <b className="cur" style={{ left: `${P(from)}%` }} title="현재" />
      <b className={`to ${inside ? '' : 'out'}`} style={{ left: `${P(to)}%` }} title="추천" />
      {big ? (
        <><span className="tag" style={{ left: `${P(from)}%` }}>현재 {fx(from, d)}</span><span className="tag" style={{ left: `${P(to)}%` }}>추천 {fx(to, d)}</span>
          <span style={{ left: `${P(lo)}%`, top: 0 }}>하한 {fx(lo, d)}</span><span style={{ left: `${P(hi)}%`, top: 0 }}>상한 {fx(hi, d)}</span></>
      ) : (
        <><span style={{ left: `${P(lo)}%` }}>{fx(lo, d)}</span><span style={{ left: `${P(hi)}%` }}>{fx(hi, d)}</span></>
      )}
    </RBar>
  );
}

/** 작은 추이선(최근 20개, 오래된 것 → 최신) */
const Spk = styled.svg`
  width: 100%; height: 26px; display: block;
  polyline { fill: none; stroke: ${({ theme }) => theme.color.primary}; stroke-width: 1.6; vector-effect: non-scaling-stroke; }
  circle { fill: ${({ theme }) => theme.color.primary}; }
`;
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <Spk viewBox="0 0 100 24" />;
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${22 - ((v - lo) / r) * 18}`).join(' ');
  return (
    <Spk viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} />
    </Spk>
  );
}

/** 그림이 들어간 칸의 실제 폭(px). 그림을 그 폭으로 그려 글자가 줄거나 커지지 않게 함 */
function useBoxWidth(fallback: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([en]) => { const v = Math.round(en.contentRect.width); if (v > 0) setW(v); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** 최근 Shot 추이(냉각 여유 · 충전 비율): 기준선, 기준 미만 점, 값 없음 네모, 기준 Shot 큰 점, 결정 시점.
 *  칸 폭에 맞춰 그대로 그림(좁은 칸에서 900 폭 그림을 줄이면 글자가 7px 안팎으로 작아졌음) */
export function TrendChart({ values, thr, thrLabel, zero, zeroLabel, unit, highlight, decisionIndex, fixed }: {
  values: Array<number | null>; thr: number; thrLabel: string; zero?: number; zeroLabel?: string; unit: string; highlight?: number; decisionIndex?: number; fixed?: [number, number];
}) {
  const [box, boxW] = useBoxWidth(600);
  const WW = Math.max(280, boxW), HH = 200, l = 44, rr = 10, t = 18, b = 26, pw = WW - l - rr, ph = HH - t - b;
  const fv = values.filter((v): v is number => v != null).concat([thr, ...(zero != null ? [zero] : [])]);
  const lo = fixed ? fixed[0] : Math.floor(Math.min(...fv) - 1), hi = fixed ? fixed[1] : Math.ceil(Math.max(...fv) + 1);
  const n = values.length;
  const X = (i: number) => l + (n < 2 ? pw / 2 : (i / (n - 1)) * pw);
  const Y = (v: number) => t + ph - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo || 1)) * ph;
  let path = '';
  const dots: ReactNode[] = [];
  values.forEach((v, i) => {
    if (v == null) { dots.push(<rect key={i} className="hd" x={X(i) - 3} y={t + ph - 8} width={6} height={8} />); return; }
    path += `${path ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
    dots.push(<circle key={i} className={`dot ${v < thr ? 'w' : ''}`} cx={X(i)} cy={Y(v)} r={i === highlight ? 5.5 : 3.2} />);
  });
  const ticks = [lo, lo + (hi - lo) / 3, lo + (2 * (hi - lo)) / 3, hi].map((x) => +x.toFixed(1));
  const dx = n > 1 ? pw / (n - 1) / 2 : 0;
  return (
    <div ref={box}>
    <Svg viewBox={`0 0 ${WW} ${HH}`} role="img" aria-label="최근 Shot 추이">
      {ticks.map((v) => <g key={v}><line className="grid" x1={l} x2={WW - rr} y1={Y(v)} y2={Y(v)} /><text x={l - 5} y={Y(v) + 4} textAnchor="end">{v}</text></g>)}
      <line className="thr" x1={l} x2={WW - rr} y1={Y(thr)} y2={Y(thr)} /><text className="thr-t" x={WW - rr} y={Y(thr) - 4} textAnchor="end">{thrLabel}</text>
      {zero != null ? <><line className="ref" x1={l} x2={WW - rr} y1={Y(zero)} y2={Y(zero)} /><text x={WW - rr} y={Y(zero) + 15} textAnchor="end">{zeroLabel}</text></> : null}
      {decisionIndex != null && decisionIndex > 0 ? <><line className="dec" x1={X(decisionIndex) - dx} x2={X(decisionIndex) - dx} y1={t} y2={t + ph} /><text x={X(decisionIndex) - dx - 4} y={t + 10} textAnchor="end">적용</text></> : null}
      <path className="tr" d={path} />
      {dots}
      <text x={l} y={t - 3}>{unit}</text>
      <text x={l} y={HH - 5}>이전</text><text x={WW - rr} y={HH - 5} textAnchor="end">최신 Shot</text>
    </Svg>
    </div>
  );
}

/** (이전 충전 모델) 유로 위치별 V/P 시점 압력 */
export function PressureChart({ p1, len, sensors }: { p1: P1State; len: number; sensors: number[] }) {
  const front = p1.front ?? 0;
  const pts0: Array<[number, number, number]> = Object.entries(p1.P || {})
    .map(([k, v]) => [+k, v as number, (p1.bP?.[k] as number) ?? 0] as [number, number, number])
    .filter(([x, v]) => v != null && x <= (front || 1e9)).sort((a, b) => a[0] - b[0]);
  if (!pts0.length) return null;
  const pts = pts0.concat([[front, 0, 0]]);
  const ymax = Math.ceil((Math.max(...pts.map((q) => q[1] + q[2]), 5) * 1.1) / 5) * 5;
  const X = (mm: number) => L + (mm / len) * PW, Y = (v: number) => T + PH - (v / ymax) * PH;
  const line = pts.map(([x, v]) => `${X(x).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const up = pts.map(([x, v, e]) => `${X(x).toFixed(1)},${Y(v + e).toFixed(1)}`);
  const dn = pts.slice().reverse().map(([x, v, e]) => `${X(x).toFixed(1)},${Y(Math.max(0, v - e)).toFixed(1)}`);
  const ticks: ReactNode[] = [];
  for (let v = 0; v <= ymax; v += ymax / 4) ticks.push(<g key={`y${v}`}><line className="grid" x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{v.toFixed(0)}</text></g>);
  for (const mm of [0, 300, 600, 900]) ticks.push(<text key={`x${mm}`} x={X(mm)} y={H - 10} textAnchor="middle">{mm}</text>);
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="유로 위치별 V/P 시점 압력">
      {ticks}
      <text x={X(len)} y={H - 10} textAnchor="end">{len.toFixed(0)} mm</text>
      <rect className="unfill" x={X(front)} y={T} width={Math.max(0, X(len) - X(front))} height={PH} />
      <text x={(X(front) + X(len)) / 2} y={T + 14} textAnchor="middle">미충전</text>
      <polygon className="band" points={up.concat(dn).join(' ')} />
      {sensors.map((mm, i) => <g key={i}><line className="sens" x1={X(mm)} x2={X(mm)} y1={T} y2={T + PH} /><text x={X(mm) + 4} y={T + PH - 6}>센서{i + 1}</text></g>)}
      <polyline className="pl" points={line} />
      {pts0.map(([x, v]) => <g key={x}><circle className="hid" cx={X(x)} cy={Y(v)} r={4} /><text x={X(x)} y={Y(v) - 9} textAnchor="middle">{v.toFixed(1)}</text></g>)}
      <circle className="front" cx={X(front)} cy={Y(0)} r={5} />
      <text x={X(front)} y={Y(0) - 10} textAnchor="middle">선단 {front.toFixed(0)}</text>
      <text x={L} y={T - 3}>MPa</text>
    </Svg>
  );
}
