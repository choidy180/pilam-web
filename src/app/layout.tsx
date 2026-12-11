import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
// Pretendard 가변 글꼴(OFL-1.1) — 한글 글자 묶음별로 필요한 파일만 받는 동적 서브셋. 인터넷 없이도 이 서버에서 내려줌.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import StyledComponentsRegistry from '@/lib/registry';
import { AppShell } from '@/components/shell/AppShell';

export const metadata: Metadata = {
  title: 'PI-LAM 공정 관제',
  description: '사출 10·7호기 냉각 PINN 공정 관제',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#F4F6FA' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <StyledComponentsRegistry>
          <AppShell>{children}</AppShell>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
