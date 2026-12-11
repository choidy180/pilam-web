import { Suspense } from 'react';
import { ModelsView } from '@/views/ModelsView';

export const metadata = { title: '모델 · PI-LAM 공정 관제' };

export default function Page() {
  return <Suspense><ModelsView /></Suspense>;
}
