// 숫자·시각 표시 도우미

/** 소수 d자리, 값이 없으면 '—' */
export const fx = (v: number | null | undefined, d = 1): string =>
  v == null || Number.isNaN(+v) ? '—' : Number(v).toFixed(d);

/** 부호 붙인 값(+1.2 / -0.4) */
export const sg = (v: number | null | undefined, d = 1): string =>
  v == null || Number.isNaN(+v) ? '—' : `${v >= 0 ? '+' : ''}${Number(v).toFixed(d)}`;

/** [P5, P50, P95] → 'P5~P95' 글자 */
export const rg = (a: readonly number[] | null | undefined, d = 1): string =>
  a && a.length >= 3 ? `${fx(a[0], d)}~${fx(a[2], d)}` : '—';

const two = (n: number) => String(n).padStart(2, '0');

/** 벽시계 시각(ms) → HH:MM:SS */
export const clock = (ms: number | null | undefined): string => {
  if (ms == null) return '—';
  const d = new Date(ms);
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};

/** 합성 시각 ISO → 'MM-DD HH:MM:SS' */
export const synthTime = (iso: string | undefined): string => (iso ? iso.replace('T', ' ').slice(5) : '—');

/** 지난 시간(초 전 · 분 전) */
export const ago = (ms: number, now = Date.now()): string => {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}초 전`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}분 전`;
  return `${Math.floor(m / 60)}시간 ${m % 60}분 전`;
};

export const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
};

export const mean = (a: number[]): number | null => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
