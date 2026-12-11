import { Suspense } from 'react';
import { WorkView } from '@/views/WorkView';

export const metadata = { title: '설비 작업 · PI-LAM 공정 관제' };

export default function Page() {
  return <Suspense><WorkView /></Suspense>;
}
