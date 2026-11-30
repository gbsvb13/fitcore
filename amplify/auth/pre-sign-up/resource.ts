import { defineFunction } from '@aws-amplify/backend';

// 회원가입 직후 자동 확인: 시연용으로 이메일 인증 코드 없이 바로 로그인할 수 있게 한다.
// 의료진 권한(DOCTOR 그룹)은 여전히 관리자가 직접 등록해야 한다.
export const preSignUp = defineFunction({
  name: 'pre-sign-up',
  resourceGroupName: 'auth',
});
