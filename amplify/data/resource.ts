import { type ClientSchema, a, defineData } from '@aws-amplify/backend';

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
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});