import { Placeholder } from '@/views/Placeholder';

export const metadata = { title: '3D 공장 화면 · PI-LAM 공정 관제' };

export default function Page() {
  return (
    <Placeholder
      view="factory" title="3D 공장 화면" icon="factory"
      body="원본 화면의 3D 공장 시뮬레이션(설비 배치 · 제품 이동 · 건조 · 조립 흐름)이 들어갈 자리입니다. 이번 판에서는 범위에서 뺐습니다."
      note="원본: 02_화면소스/sim3d. 붙이면 제품 이력에 뒷공정이, 알림에 설비 알람 · 컨베이어 정체가 이어집니다(조치 순서는 이미 들어 있음)."
    />
  );
}
