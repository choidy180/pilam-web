// 디자인 토큰 — 밝은 SaaS 대시보드(연회색 배경 · 흰 카드 · 파란 강조색). 어두운 화면은 두지 않는다.
// 글자색은 흰 바탕 대비 6:1 이상(보조 글자 textMute 6.3:1, 배지 글자 6:1 이상)으로 맞춤 — 현장 모니터에서도 읽히게.

export const theme = {
  color: {
    bg: '#F4F6FA',
    surface: '#FFFFFF',
    surfaceAlt: '#F8F9FC',
    border: '#E6E9F0',
    borderStrong: '#D5DAE4',
    text: '#111827',
    textSub: '#374151',
    textMute: '#576072',
    primary: '#3563E9',
    primaryHover: '#2A52C9',
    primarySoft: '#EAF0FE',
    primaryText: '#2447B8',
    success: '#16A34A',
    successSoft: '#E7F6EC',
    successText: '#166534',
    warning: '#D97706',
    warningSoft: '#FEF3E2',
    warningText: '#92400E',
    danger: '#DC2626',
    dangerSoft: '#FDECEC',
    dangerText: '#B91C1C',
    info: '#0E7490',
    infoText: '#155E75',
    infoSoft: '#E3F4F8',
    neutralSoft: '#F0F2F6',
    neutralText: '#3F4859',
    violet: '#7C3AED',
    violetSoft: '#F1EAFE',
    violetText: '#6D28D9',
  },
  chart: {
    center: '#E8590C',
    centerBand: 'rgba(232, 89, 12, 0.16)',
    avg: '#3563E9',
    avgBand: 'rgba(53, 99, 233, 0.14)',
    v0: '#7B8799',
    gate: '#7C3AED',
    gateText: '#6D28D9',
    gateBand: 'rgba(124, 58, 237, 0.10)',
    open: '#334155',
    eject: '#16A34A',
    ejectText: '#15803D',
    ejectBand: 'rgba(22, 163, 74, 0.10)',
    grid: '#EDF0F5',
    axis: '#374151',
    /** 기준선(무유동 · 취출 기준) 글자 */
    refText: '#1F2937',
    ref: '#9AA4B5',
  },
  radius: { sm: '6px', md: '10px', lg: '14px', pill: '999px' },
  shadow: {
    card: '0 1px 2px rgba(16, 24, 40, 0.04), 0 1px 3px rgba(16, 24, 40, 0.05)',
    pop: '0 12px 32px rgba(16, 24, 40, 0.14)',
  },
  font: {
    /** 화면 전체 글꼴 — Pretendard 하나로 통일(숫자는 GlobalStyle 의 tnum 으로 자릿수 맞춤). 뒤쪽은 글꼴 파일을 못 받았을 때만 씀 */
    family: `'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', system-ui, sans-serif`,
  },
  size: { sidebar: '232px', topbar: '64px' },
} as const;

export type AppTheme = typeof theme;

/** 상태 배지 색 이름 */
export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'info' | 'violet';

export const toneColors = (t: AppTheme, tone: Tone) => {
  const c = t.color;
  switch (tone) {
    case 'primary': return { bg: c.primarySoft, fg: c.primaryText, dot: c.primary };
    case 'success': return { bg: c.successSoft, fg: c.successText, dot: c.success };
    case 'warning': return { bg: c.warningSoft, fg: c.warningText, dot: c.warning };
    case 'danger': return { bg: c.dangerSoft, fg: c.dangerText, dot: c.danger };
    case 'info': return { bg: c.infoSoft, fg: c.infoText, dot: c.info };
    case 'violet': return { bg: c.violetSoft, fg: c.violetText, dot: c.violet };
    default: return { bg: c.neutralSoft, fg: c.neutralText, dot: '#7B8799' };
  }
};
