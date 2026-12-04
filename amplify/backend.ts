import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { assignPatient } from './functions/assign-patient/resource';

/**
 * @see https://docs.amplify.aws/react/build-a-backend/ to add storage, functions, and more
 */
const backend = defineBackend({
  auth,
  data,
  assignPatient,
});

// 배정 함수: 대상 연결 코드(Cognito 그룹)가 실제로 있는지만 확인할 수 있게 GetGroup 권한만 준다.
const userPool = backend.auth.resources.userPool;
backend.assignPatient.addEnvironment('USER_POOL_ID', userPool.userPoolId);
backend.assignPatient.resources.lambda.addToRolePolicy(
  new PolicyStatement({ actions: ['cognito-idp:GetGroup'], resources: [userPool.userPoolArn] }),
);
