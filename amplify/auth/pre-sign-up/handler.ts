import type { PreSignUpTriggerHandler } from 'aws-lambda';

// 모든 회원가입을 자동으로 확인하고 이메일을 인증된 것으로 표시한다.
// 실제 운영에서는 제거하고 이메일 인증을 다시 사용해야 한다.
export const handler: PreSignUpTriggerHandler = async (event) => {
  event.response.autoConfirmUser = true;
  if (event.request.userAttributes?.email) {
    event.response.autoVerifyEmail = true;
  }
  return event;
};
