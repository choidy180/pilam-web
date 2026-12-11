import { Suspense } from 'react';
import { ApprovalView } from '@/views/ApprovalView';

export const metadata = { title: '승인·조치 · PI-LAM 공정 관제' };

export default function Page() {
  return <Suspense><ApprovalView /></Suspense>;
}
