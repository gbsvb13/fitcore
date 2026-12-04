import { defineFunction } from '@aws-amplify/backend';

// 담당 의료진 배정·변경: 현재 담당 의료진만 환자를 다른 의료진 코드로 넘기거나 중증도·처치를 기록할 수 있다.
export const assignPatient = defineFunction({
  name: 'assign-patient',
  resourceGroupName: 'data',
  timeoutSeconds: 30,
});
