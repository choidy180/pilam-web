import { Suspense } from 'react';
import { ProductsView } from '@/views/ProductsView';

export const metadata = { title: '제품 검색 · PI-LAM 공정 관제' };

export default function Page() {
  return <Suspense><ProductsView /></Suspense>;
}
