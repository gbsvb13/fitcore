import type { Schema } from '../../data/resource';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { CognitoIdentityProviderClient, GetGroupCommand } from '@aws-sdk/client-cognito-identity-provider';
import { env } from '$amplify/env/assign-patient';

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const client = generateClient<Schema>();
const cognito = new CognitoIdentityProviderClient();

const SEVERITY = ['경증', '중등도', '중증'];
const CODE = /^CARE_[A-Z0-9_]{1,40}$/;

type Identity = { username?: string; groups?: string[] | null; claims?: Record<string, unknown> };

async function listAll(model: 'ExerciseRecord' | 'Prescription' | 'Message', filter: object) {
  const items: { id: string }[] = [];
  let nextToken: string | null | undefined = null;
  do {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res: any = await (client.models[model] as any).list({ filter, nextToken, limit: 200, selectionSet: ['id'] });
    if (res.errors?.length) throw new Error(res.errors[0].message);
    items.push(...res.data);
    nextToken = res.nextToken;
  } while (nextToken);
  return items;
}

export const handler: Schema['assignPatient']['functionHandler'] = async (event) => {
  const { profileId, careCode, severity, treatment } = event.arguments;
  const identity = (event.identity ?? {}) as Identity;
  const groups = identity.groups ?? (identity.claims?.['cognito:groups'] as string[] | undefined) ?? [];
  const myCodes = groups.filter((g) => g.startsWith('CARE_'));
  if (!groups.includes('DOCTOR')) throw new Error('의료진 계정만 배정할 수 있어요.');

  const code = String(careCode || '').trim().toUpperCase();
  if (!CODE.test(code)) throw new Error('연결 코드 형식이 올바르지 않아요.');
  if (severity && !SEVERITY.includes(severity)) throw new Error('중증도 값이 올바르지 않아요.');

  const { data: profile } = await client.models.PatientProfile.get({ id: profileId });
  if (!profile) throw new Error('환자를 찾을 수 없어요.');
  const current = (profile.careGroups ?? []).filter((g): g is string => !!g);
  // 현재 담당 의료진만 변경할 수 있다 (환자가 공유를 중단했다면 아무도 변경할 수 없음).
  if (!current.some((g) => myCodes.includes(g))) throw new Error('이 환자의 현재 담당 의료진만 배정을 바꿀 수 있어요.');

  // 존재하지 않는 코드로 넘기면 환자가 아무에게도 보이지 않게 되므로 Cognito 그룹을 확인한다.
  try {
    await cognito.send(new GetGroupCommand({ UserPoolId: process.env.USER_POOL_ID, GroupName: code }));
  } catch {
    throw new Error(`${code} 연결 코드를 가진 의료진이 없어요.`);
  }

  const careGroups = [code];
  const upd = await client.models.PatientProfile.update({
    id: profileId,
    careGroups,
    severity: severity || profile.severity || null,
    treatment: treatment ?? profile.treatment ?? null,
    assignedAt: new Date().toISOString(),
    assignedBy: identity.username ?? null,
  });
  if (upd.errors?.length) throw new Error(upd.errors[0].message);

  // 환자의 기존 기록·처방·메시지도 새 담당 의료진에게 옮긴다.
  const owner = profile.owner!;
  // ExerciseRecord.owner는 DynamoDB에 "<sub>::<username>"으로 저장되고 API에서는 sub만 보이므로 앞부분으로 찾는다.
  const recs = await listAll('ExerciseRecord', { owner: { beginsWith: owner.split('::')[0] } });
  const rxs = await listAll('Prescription', { patientOwner: { eq: owner } });
  const msgs = await listAll('Message', { patientOwner: { eq: owner } });
  await Promise.all([
    ...recs.map((r) => client.models.ExerciseRecord.update({ id: r.id, careGroups })),
    ...rxs.map((r) => client.models.Prescription.update({ id: r.id, careGroups })),
    ...msgs.map((r) => client.models.Message.update({ id: r.id, careGroups })),
  ]);

  return { ok: true, careCode: code, moved: { records: recs.length, prescriptions: rxs.length, messages: msgs.length } };
};
