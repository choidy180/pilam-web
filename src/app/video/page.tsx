import { Placeholder } from '@/views/Placeholder';

export const metadata = { title: '현장 영상 · PI-LAM 공정 관제' };

export default function Page() {
  return (
    <Placeholder
      view="video" title="현장 영상" icon="video"
      body="현장 카메라 영상과 Shot 시각을 맞춰 보는 자리입니다. 이번 판에서는 범위에서 뺐습니다."
      note="영상 연결 방식(사내 스트림 · 녹화 파일)이 정해지면 Shot 시각 기준으로 붙입니다."
    />
  );
}
