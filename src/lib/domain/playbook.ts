// 알림 종류별 조치 방법 — 원본 main.js PLAYBOOK. 화면 구성을 보이기 위한 예시라 현장 표준 작업서(SOP)로 바꿔야 함.
// machine_alarm · conv_jam 은 3D 공장 시뮬레이션에서만 생기던 알림이라 지금은 나오지 않지만, 3D 를 붙일 때 쓰도록 남겨 둠.

export type AlertType = 'cool_warn' | 'quality' | 'p1_warn' | 'machine_alarm' | 'conv_jam';

export interface Playbook {
  name: string;
  owner: string;
  confirm: string;
  cause: string[];
  steps: string[];
  links?: Array<[string, string]>;
}

export const PLAYBOOK: Record<AlertType, Playbook> = {
  cool_warn: {
    name: '냉각 여유 주의(냉각 PINN v0 시험판 · 참고)', owner: '현장 작업자', confirm: '공정 엔지니어',
    cause: ['냉각 타이머가 계산한 취출 가능 시각보다 짧음(가정 물성 · 미보정 계수 기준)', '금형 온도(온조기) · 수지 온도 변동', '접촉 열전달 등 미지 계수 미보정으로 신뢰 범위가 넓음'],
    steps: ['설비 작업 화면에서 취출 가능 시각 · 신뢰 범위 · 필요 냉각 타이머 확인', '취출 직후 제품 변형 · 휨 · 이형 상태 확인', '금형 표면 · 온조기 물 온도 기록 확인', '냉각 타이머 변경은 공정 엔지니어 판단(쓰기 허용 항목 아님)', '다음 Shot 냉각 여유로 추이 확인'],
    links: [['10호기 설비 작업', '/work?m=M20'], ['7호기 설비 작업', '/work?m=M13']],
  },
  quality: {
    name: '제품 품질 위험 · 중량 이탈', owner: '품질 담당', confirm: '공정 엔지니어',
    cause: ['보압·계량 변동', '수지 LOT·건조 상태 변화', '금형 온도 변동'],
    steps: ['해당 제품 ID 격리(검사 대기)', '실측 중량 측정·기록', '같은 호기 앞뒤 Shot 제품 확인', '보압·계량·수지 LOT 기록 확인', '판정 결과 기록(합격·불량·재검)'],
  },
  p1_warn: {
    name: '(이전 충전 모델) P1 미충전 주의', owner: '현장 작업자', confirm: '공정 엔지니어',
    cause: ['V/P 시점 충전 부족(선단 미도달)', '사출 속도·V/P 위치가 조건 변화에 맞지 않음'],
    steps: ['설비 작업 화면에서 해당 호기의 다음 Shot 조건 후보 확인', '허용 범위 안 후보는 작업자 채택, 밖이면 엔지니어 승인 요청', '해당 제품 외관(미성형) 확인', '다음 Shot P1 결과로 개선 확인'],
    links: [['10호기 설비 작업', '/work?m=M20'], ['승인·조치', '/approval']],
  },
  machine_alarm: {
    name: '설비 알람 · 취출 불량', owner: '현장 작업자', confirm: '설비 담당',
    cause: ['금형에 제품이 남음(취출 실패)', '취출 로봇 그리퍼·흡착 이상', '이형 불량(금형 표면·이형제)'],
    steps: ['설비 정지 상태와 안전(안전문 열림·잠금) 확인', '금형을 열고 걸린 제품 제거', '취출 로봇 그리퍼·흡착 상태 확인', '금형 표면·이형 상태 확인', '시험 Shot 1~2회 후 재가동', '알람 직전 생산품 격리 검사 의뢰'],
  },
  conv_jam: {
    name: '컨베이어 정체', owner: '현장 작업자', confirm: '설비 담당',
    cause: ['제품 걸림·쓰러짐', '구동부·벨트 이상', '센서 오감지'],
    steps: ['정체 구간 확인(현장·카메라)', '걸리거나 쓰러진 제품 제거', '구동부·벨트·센서 점검', '이송 재개 후 흐름 확인', '건조 후 대기가 길어진 제품 표시'],
  },
};
