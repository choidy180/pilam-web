import { Suspense } from 'react';
import { AlertsView } from '@/views/AlertsView';

export const metadata = { title: '알림 · PI-LAM 공정 관제' };

export default function Page() {
  return <Suspense><AlertsView /></Suspense>;
}
