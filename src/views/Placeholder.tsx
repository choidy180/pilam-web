'use client';

import { Card, Empty, Note, PageHead, PageTitle, Text } from '@/components/ui/primitives';
import { useUiContext } from '@/components/ui/common';
import type { IconName } from '@/components/ui/Icon';

// 3D 공장 화면 · 현장 영상 자리. 이번 범위에서 빼고 자리만 둔다(원본 sim3d 의 3D · 영상 탭).
export function Placeholder({ view, title, icon, body, note }: { view: string; title: string; icon: IconName; body: string; note: string }) {
  useUiContext({ view });
  return (
    <>
      <PageHead><PageTitle>{title}</PageTitle></PageHead>
      <Card>
        <Empty icon={icon} title="다음 단계에서 붙일 화면">
          <Text style={{ maxWidth: 520 }}>{body}</Text>
        </Empty>
        <Note>{note}</Note>
      </Card>
    </>
  );
}
