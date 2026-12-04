import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { assignPatient } from '../functions/assign-patient/resource';

// 의료진이 정하는 배정 정보: 환자는 읽기만 가능, 담당 의료진도 읽기만 (변경은 assignPatient 함수로만).
const doctorSet = () =>
  a.string().authorization((allow) => [allow.owner().to(['read']), allow.groupsDefinedIn('careGroups').to(['read'])]);

const schema = a.schema({
  ExerciseRecord: a
    .model({
      id: a.id().required(),
      exerciseId: a.string().required(),
      sets: a.integer().required(),
      reps: a.integer().required(),
      painBefore: a.integer().required(),
      painAfter: a.integer().required(),
      symptoms: a.string().array(),
      memo: a.string(),
      durationMinutes: a.integer(),
      symptomLocation: a.string(),
      triggerAction: a.string(),
      stoppedEarly: a.boolean(),
      // 'pain' = 통증 증가·저림·운동 중단이 있었던 기록 (삭제하지 않고 별도 종류로 보존), 'normal' = 일반 기록
      kind: a.string(),
      recordedAt: a.datetime().required(),
      // 환자가 기록 공유에 동의한 의료진 연결 코드(Cognito 그룹 이름). 비어 있으면 본인만 볼 수 있다.
      careGroups: a.string().array(),
      owner: a.string().authorization((allow) => [
        allow.owner().to(['read', 'delete']),
        allow.groupsDefinedIn('careGroups').to(['read']),
      ]),
    })
    // 본인은 모든 권한, 공유받은 담당 의료진은 읽기만 가능.
    .authorization((allow) => [allow.owner(), allow.groupsDefinedIn('careGroups').to(['read'])]),

  // 환자 프로필: 환자 본인이 로그인할 때 만든다.
  // 환자가 공유에 동의한 담당 의료진(careGroups)만 읽을 수 있다. 다른 의료진에게는 보이지 않는다.
  PatientProfile: a
    .model({
      email: a.string().required(),
      displayName: a.string(),
      careGroups: a.string().array(),
      sharedAt: a.datetime(),
      severity: doctorSet(),
      treatment: doctorSet(),
      assignedAt: doctorSet(),
      assignedBy: doctorSet(),
      owner: a.string().authorization((allow) => [
        allow.owner().to(['read', 'delete']),
        allow.groupsDefinedIn('careGroups').to(['read']),
      ]),
    })
    .authorization((allow) => [allow.owner(), allow.groupsDefinedIn('careGroups').to(['read'])]),

  // 처방: 담당 의료진(careGroups에 속한 의료진)만 만들고 고칠 수 있다. 해당 환자(patientOwner)는 읽기만 가능.
  Prescription: a
    .model({
      patientOwner: a.string().required(),
      careGroups: a.string().array(),
      exerciseId: a.string().required(),
      sets: a.integer().required(),
      reps: a.integer().required(),
      perWeek: a.integer().required(),
      note: a.string(),
      prescribedAt: a.datetime().required(),
    })
    .authorization((allow) => [
      allow.groupsDefinedIn('careGroups'),
      allow.ownerDefinedIn('patientOwner').to(['read']),
    ]),

  // 메시지: 해당 환자와 담당 의료진만 읽고 쓸 수 있다. 읽음 표시는 update로 처리.
  Message: a
    .model({
      patientOwner: a.string().required(),
      careGroups: a.string().array(),
      sender: a.string().required(),
      text: a.string(),
      exerciseId: a.string(),
      sentAt: a.datetime().required(),
      readByDoctor: a.boolean(),
      readByPatient: a.boolean(),
    })
    .authorization((allow) => [
      allow.groupsDefinedIn('careGroups'),
      allow.ownerDefinedIn('patientOwner').to(['create', 'read', 'update']),
    ]),

  // 담당 의료진 배정·변경 (중증도·필요한 처치 포함). 현재 담당 의료진인지 함수 안에서 확인한다.
  assignPatient: a
    .mutation()
    .arguments({
      profileId: a.id().required(),
      careCode: a.string().required(),
      severity: a.string(),
      treatment: a.string(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.groups(['DOCTOR'])])
    .handler(a.handler.function(assignPatient)),
}).authorization((allow) => [allow.resource(assignPatient)]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});