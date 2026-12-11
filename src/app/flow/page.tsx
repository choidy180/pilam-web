import { Suspense } from 'react';
import { FlowView } from '@/views/FlowView';

export const metadata = { title: '흐름 · PI-LAM 공정 관제' };

export default function Page() {
  return <Suspense><FlowView /></Suspense>;
}
