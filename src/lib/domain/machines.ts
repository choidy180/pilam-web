import type { MachineKey } from '@/lib/feed/types';

// 설비 목록 — 원본 live.js PROCESS 를 옮김. 호기가 늘면 여기만 고치면 화면(설비 목록·설비 작업·모델)이 따라간다.
// feedKey 가 있는 호기는 control-feed / 재생 자료의 machines[feedKey] 로 값이 채워진다.

export type LinkState = 'pinn' | 'collect' | 'none';

export interface MachineDef {
  id: string;
  /** 現 호기 번호 */
  no: number;
  /** 舊 번호 */
  old?: number;
  product?: string;
  ton?: string;
  mes?: string;
  link: LinkState;
  feedKey?: MachineKey;
}

export const MACHINES: MachineDef[] = [
  { id: 'M20', no: 10, old: 20, product: 'Outer tub', ton: '2300T', mes: 'SD1_M34', link: 'pinn', feedKey: 'SSD-MC10' },
  { id: 'M11', no: 9, old: 11, product: 'Outer tub', link: 'none' },
  { id: 'M12', no: 8, old: 12, product: 'Cover', link: 'none' },
  { id: 'M13', no: 7, old: 13, product: 'Cover', ton: '1800T', mes: 'SD1_M28', link: 'collect', feedKey: 'SSD-MC07' },
  { id: 'M14', no: 6, old: 14, product: 'Cover', link: 'none' },
  { id: 'MN', no: 5, link: 'none' },
  { id: 'M9', no: 4, link: 'none' },
  { id: 'M7', no: 3, link: 'none' },
  { id: 'M8', no: 2, link: 'none' },
  { id: 'M6', no: 1, link: 'none' },
];

/** 후보 · 승인 흐름이 연결된 호기(지금은 10호기만) */
export const PINN_MACHINE = 'M20';

/** 데이터가 들어오는 호기(10 · 7호기) */
export const FEED_MACHINES = MACHINES.filter((m) => m.feedKey);

export const machineById = (id: string | null | undefined): MachineDef | undefined => MACHINES.find((m) => m.id === id);

export const machineName = (id: string | null | undefined): string => {
  const m = machineById(id);
  return m ? `${m.no}호기` : id || '—';
};

export const machineSub = (m: MachineDef): string => [m.old ? `舊 ${m.old}` : '', m.ton || ''].filter(Boolean).join(' · ');
