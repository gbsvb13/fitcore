import { Amplify } from 'aws-amplify';
import { signUp, confirmSignUp, resendSignUpCode, signIn, signOut, getCurrentUser, fetchUserAttributes, fetchAuthSession } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import outputs from '../amplify_outputs.json';
import QRCode from 'qrcode';

Amplify.configure(outputs);
const client = generateClient();

// QR로 연결: 의료진 화면의 QR을 찍으면 ?care=CARE_xxx 주소로 열린다. 코드를 보관해 두었다가 환자 공유 카드에 채운다.
try {
  const qp = new URLSearchParams(location.search);
  const care = (qp.get('care') || '').trim().toUpperCase();
  if (/^CARE_[A-Z0-9_]{1,40}$/.test(care)) {
    sessionStorage.setItem('fitcore-pending-care', care);
  }
  if (qp.has('care')) { qp.delete('care'); window.fcBrowserHistory?.replaceState(null, '', location.pathname + (qp.toString() ? '?' + qp : '') + location.hash); }
} catch (e) { console.error(e); }
window.fcQR = (text) => QRCode.toDataURL(text, { margin: 1, width: 240, color: { dark: '#0b3b37' } });

// ---------- 로그인 (Cognito) ----------
window.fcAuth = {
  signUp: (email, password) =>
    signUp({ username: email, password, options: { userAttributes: { email } } }),
  confirmSignUp: (email, code) =>
    confirmSignUp({ username: email, confirmationCode: code }),
  resendCode: (email) => resendSignUpCode({ username: email }),
  signIn: (email, password) => signIn({ username: email, password }),
  signOut: () => signOut(),
  currentUser: () => getCurrentUser(),
  email: async () => (await fetchUserAttributes()).email,
  // 의료진 여부는 브라우저에 저장된 값이 아니라 Cognito 로그인 토큰의 그룹으로 판단한다.
  // forceRefresh: 관리자가 그룹을 바꾼 뒤에도 최신 토큰으로 확인한다.
  // 의료진 연결 코드: 로그인 토큰의 그룹 중 CARE_로 시작하는 것 (관리자가 등록).
  careCodes: async () => {
    try {
      const { tokens } = await fetchAuthSession();
      const groups = tokens?.accessToken?.payload?.['cognito:groups'];
      return Array.isArray(groups) ? groups.filter((g) => /^CARE_/.test(g)) : [];
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  isDoctor: async () => {
    try {
      const { tokens } = await fetchAuthSession({ forceRefresh: true });
      const groups = tokens?.accessToken?.payload?.['cognito:groups'];
      return Array.isArray(groups) && groups.includes('DOCTOR');
    } catch (e) {
      console.error(e);
      return false;
    }
  }
};

// ---------- 운동 기록 저장 (DynamoDB) ----------
const KEY = 'fitcore-demo-records-v1';
let synced = new Map();
// 환자가 동의한 공유 대상(의료진 연결 코드). 새 기록·수정 기록에 함께 저장된다.
let shareGroups = [];

const toApp = (m) => ({ id: m.id, date: m.recordedAt, exercise: m.exerciseId, sets: m.sets, reps: m.reps,
  before: m.painBefore, after: m.painAfter, symptoms: m.symptoms || [], memo: m.memo || '', durationMinutes: m.durationMinutes ?? null, symptomLocation: m.symptomLocation || '', triggerAction: m.triggerAction || '', stoppedEarly: m.stoppedEarly || false, kind: m.kind || undefined });
const toCloud = (r) => ({ id: r.id, exerciseId: r.exercise, sets: r.sets, reps: r.reps,
  painBefore: r.before, painAfter: r.after, symptoms: r.symptoms || [], memo: r.memo || '', durationMinutes: r.durationMinutes ?? null, symptomLocation: r.symptomLocation || '', triggerAction: r.triggerAction || '', stoppedEarly: r.stoppedEarly || false, kind: r.kind || (isPainRecord(r) ? 'pain' : 'normal'), recordedAt: r.date, careGroups: shareGroups });
const same = (a, b) => JSON.stringify(toCloud(a)) === JSON.stringify(toCloud(b));

async function listAll() {
  let items = [], nextToken = null;
  do {
    const res = await client.models.ExerciseRecord.list({ nextToken, limit: 100 });
    if (res.errors?.length) throw new Error(res.errors[0].message);
    items = items.concat(res.data);
    nextToken = res.nextToken;
  } while (nextToken);
  return items;
}
// 의료진 계정은 공유받은 환자 기록도 목록에 함께 오므로, "내 기록"에는 본인 소유만 남긴다.
// owner 값은 "<sub>::<username>" 형식이다.
const isMine = (owner, userId) => typeof owner === 'string' && (owner === userId || owner.startsWith(userId + '::'));

window.fcData = {
  async load() {
    const { userId } = await getCurrentUser();
    const items = (await listAll()).filter((m) => isMine(m.owner, userId)).map(toApp).sort((a, b) => new Date(b.date) - new Date(a.date));
    synced = new Map(items.map((r) => [r.id, { ...r }]));
    localStorage.setItem(KEY, JSON.stringify(items));
    return items;
  },
  clear() {
    synced = new Map();
    shareGroups = [];
    localStorage.removeItem(KEY);
  },
  async sync(list) {
    const now = new Map(list.map((r) => [r.id, r])), jobs = [];
    for (const r of list) {
      const old = synced.get(r.id);
      if (!old) jobs.push(client.models.ExerciseRecord.create(toCloud(r)));
      else if (!same(old, r)) jobs.push(client.models.ExerciseRecord.update(toCloud(r)));
    }
    for (const id of synced.keys()) if (!now.has(id)) jobs.push(client.models.ExerciseRecord.delete({ id }));
    synced = new Map(list.map((r) => [r.id, { ...r }]));
    const results = await Promise.allSettled(jobs);
    const failed = results.filter((x) => x.status === 'rejected' || x.value?.errors?.length);
    if (failed.length) {
      console.error(failed);
      alert('일부 기록을 클라우드에 저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
  },
  setShareGroups(groups) { shareGroups = [...groups]; },
  // 공유 동의·철회: 지금까지 저장된 내 기록 전체의 공유 대상을 바꾼다.
  async reshareAll() {
    const jobs = [...synced.values()].map((r) => client.models.ExerciseRecord.update({ id: r.id, careGroups: shareGroups }));
    const results = await Promise.allSettled(jobs);
    const failed = results.filter((x) => x.status === 'rejected' || x.value?.errors?.length);
    if (failed.length) { console.error(failed); throw new Error('일부 기록의 공유 설정을 바꾸지 못했어요.'); }
  }
};

// ---------- 처방·메시지 계정 간 동기화 ----------
// 화면 코드는 그대로 두고, shared.js의 처방(fitcore-rx)·메시지(fitcore-messages) 저장소를 AWS와 맞춘다.
// 환자 계정: 자기 데이터를 데모 환자 ID 'p1' 자리에 불러온다.
// 의료진 계정: 실제 환자 계정을 'u:<프로필 id>' 환자로 목록에 추가한다.
const RX_LOCAL = 'fitcore-rx';
const MSG_LOCAL = 'fitcore-messages';
const readLocal = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fallback; } catch { return fallback; } };
const clone = (v) => JSON.parse(JSON.stringify(v));

async function listModel(model, options = {}) {
  let items = [], nextToken = null;
  do {
    const res = await client.models[model].list({ ...options, nextToken, limit: 200 });
    if (res.errors?.length) throw new Error(res.errors[0].message);
    items = items.concat(res.data);
    nextToken = res.nextToken;
  } while (nextToken);
  return items;
}
const check = (res) => { if (res?.errors?.length) throw new Error(res.errors[0].message); return res?.data; };
const cloudFail = (e) => { console.error(e); alert('클라우드에 저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); };

// 공유받은 실제 환자의 상태·이번 주 수행률을 기록으로 계산한다 (데모 환자는 고정값 사용).
function cloudSummary(logs) {
  const last = logs[0];
  const status = !last ? '관찰' : (last.after > last.before || last.symptoms?.includes('tingling') || last.stoppedEarly) ? '주의' : last.symptoms?.includes('back') ? '관찰' : '양호';
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = new Set(logs.filter((l) => new Date(l.date) >= start && l.stoppedEarly !== true).map((l) => new Date(l.date).toDateString()));
  return { status, adherence: Math.min(100, Math.round((days.size / 3) * 100)) };
}

// 데모 환자 이름: 환자 계정으로 로그인하면 바뀌므로, 로그아웃할 때 원래대로 되돌린다.
const DEMO_NAME = patient(DEMO_PATIENT_ID).name;

window.fcCloud = {
  role: null,
  selfOwner: null,
  profile: null,
  careCodes: [],
  pidOwner: new Map(),
  timer: null,

  ownerOf(pid) {
    if (this.role === 'patient') return pid === DEMO_PATIENT_ID ? this.selfOwner : null;
    return this.pidOwner.get(pid) || null;
  },

  async initPatient(email) {
    this.reset();
    let profile = (await listModel('PatientProfile'))[0];
    if (!profile) profile = check(await client.models.PatientProfile.create({ email, displayName: email.split('@')[0], careGroups: [] }));
    this.role = 'patient';
    this.selfOwner = profile.owner;
    this.profile = profile;
    window.fcData.setShareGroups((profile.careGroups || []).filter(Boolean));
    patient(DEMO_PATIENT_ID).name = profile.displayName || email.split('@')[0];
    await this.pull();
    this.startRefresh();
  },

  // 환자: 담당 의료진의 연결 코드를 입력해 기록 공유에 동의 (또는 빈 배열로 철회)
  sharedWith() { return (this.profile?.careGroups || []).filter(Boolean); },
  async setSharing(groups) {
    if (this.role !== 'patient' || !this.profile) throw new Error('환자 계정으로 로그인해야 해요.');
    const updated = check(await client.models.PatientProfile.update({ id: this.profile.id, careGroups: groups, sharedAt: groups.length ? new Date().toISOString() : null }));
    this.profile = updated || { ...this.profile, careGroups: groups };
    window.fcData.setShareGroups(groups);
    await window.fcData.reshareAll();
  },

  // 의료진: 담당 의료진 배정·변경 (서버 함수가 현재 담당 의료진인지 확인)
  async assign(pid, careCode, severity, treatment) {
    const p = PATIENTS.find((x) => x.id === pid);
    if (!p?.profileId) throw new Error('실제 계정 환자만 배정할 수 있어요.');
    const res = await client.mutations.assignPatient({ profileId: p.profileId, careCode, severity: severity || null, treatment: treatment || null });
    if (res.errors?.length) throw new Error(res.errors[0].message);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  },

  async initDoctor() {
    this.reset();
    this.role = 'doctor';
    this.careCodes = await window.fcAuth.careCodes();
    // 서버 규칙상 이 의료진의 연결 코드로 공유에 동의한 환자만 목록에 온다.
    for (const pr of await listModel('PatientProfile')) {
      const pid = 'u:' + pr.id;
      this.pidOwner.set(pid, pr.owner);
      if (!PATIENTS.some((p) => p.id === pid)) {
        PATIENTS.push({ id: pid, name: (pr.displayName || pr.email.split('@')[0]) + ' (실제 계정)', age: '-', sex: '-', no: '실제 계정', diagnosis: '기록 공유 동의 환자', week: 1, weeks: 8, status: '양호', adherence: 0, logs: [], cloud: true });
      }
      const entry = PATIENTS.find((p) => p.id === pid);
      Object.assign(entry, { profileId: pr.id, careGroups: (pr.careGroups || []).filter(Boolean), severity: pr.severity || '', treatment: pr.treatment || '', assignedAt: pr.assignedAt || '' });
      if (pr.severity) entry.diagnosis = `중증도 ${pr.severity}${pr.treatment ? ' · ' + pr.treatment : ''}`;
    }
    await this.pull();
    this.startRefresh();
  },

  // AWS → 브라우저 저장소
  async pull() {
    if (!this.role) return;
    if (this.role === 'patient' && this.profile) {
      const res = await client.models.PatientProfile.get({ id: this.profile.id });
      if (res.data) { this.profile = res.data; window.fcData.setShareGroups((res.data.careGroups || []).filter(Boolean)); }
    }
    const ownerToPid = new Map();
    if (this.role === 'patient') ownerToPid.set(this.selfOwner, DEMO_PATIENT_ID);
    else for (const [pid, owner] of this.pidOwner) ownerToPid.set(owner, pid);

    const [rxItems, msgItems, recItems] = await Promise.all([
      listModel('Prescription'), listModel('Message'),
      this.role === 'doctor' ? listModel('ExerciseRecord') : Promise.resolve([]),
    ]);

    // 의료진: 공유받은 환자의 운동 기록을 환자 상세 화면(p.logs)에 넣는다.
    if (this.role === 'doctor') {
      const byPid = new Map();
      for (const m of recItems) {
        const pid = ownerToPid.get(m.owner);
        if (!pid) continue;
        if (!byPid.has(pid)) byPid.set(pid, []);
        byPid.get(pid).push(toApp(m));
      }
      for (const pid of this.pidOwner.keys()) {
        const p = PATIENTS.find((x) => x.id === pid);
        if (!p) continue;
        p.logs = (byPid.get(pid) || []).sort((a, b) => new Date(b.date) - new Date(a.date));
        Object.assign(p, cloudSummary(p.logs));
      }
    }

    const allRx = clone(readLocal(RX_LOCAL, RX_DEFAULT));
    for (const pid of ownerToPid.values()) allRx[pid] = [];
    for (const r of rxItems) {
      const pid = ownerToPid.get(r.patientOwner);
      if (pid) allRx[pid].push({ id: r.exerciseId, sets: r.sets, reps: r.reps, perWeek: r.perWeek, note: r.note || '', date: r.prescribedAt });
    }
    localStorage.setItem(RX_LOCAL, JSON.stringify(allRx));

    const allMsg = clone(readLocal(MSG_LOCAL, MSG_DEFAULT));
    for (const pid of ownerToPid.values()) allMsg[pid] = { unreadDoctor: 0, unreadPatient: 0, msgs: [] };
    for (const m of msgItems.sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt))) {
      const pid = ownerToPid.get(m.patientOwner);
      if (!pid) continue;
      const t = allMsg[pid];
      t.msgs.push({ from: m.sender, text: m.text || '', date: m.sentAt, ...(m.exerciseId ? { ex: m.exerciseId } : {}) });
      if (m.sender === 'patient' && !m.readByDoctor) t.unreadDoctor++;
      if (m.sender === 'doctor' && !m.readByPatient) t.unreadPatient++;
    }
    localStorage.setItem(MSG_LOCAL, JSON.stringify(allMsg));
  },

  // shared.js의 rxSave()가 호출: 바뀐 실제 환자의 처방만 AWS에 다시 쓴다 (의료진만 가능).
  onRxSave(prev, all) {
    if (this.role !== 'doctor') return;
    for (const pid of this.pidOwner.keys()) {
      if (JSON.stringify(prev[pid] || []) !== JSON.stringify(all[pid] || [])) this.saveRx(pid, all[pid] || []).catch(cloudFail);
    }
  },
  async saveRx(pid, list) {
    const owner = this.ownerOf(pid);
    if (!owner) return;
    const old = await listModel('Prescription', { filter: { patientOwner: { eq: owner } } });
    for (const r of old) check(await client.models.Prescription.delete({ id: r.id }));
    for (const r of list) {
      check(await client.models.Prescription.create({ patientOwner: owner, careGroups: this.careCodes, exerciseId: r.id, sets: r.sets, reps: r.reps, perWeek: r.perWeek, note: r.note || '', prescribedAt: r.date || new Date().toISOString() }));
    }
  },

  // shared.js의 msgSend()가 호출
  sendMessage(pid, from, text, exId) {
    const owner = this.ownerOf(pid);
    if (!owner) return;
    const careGroups = this.role === 'doctor' ? this.careCodes : this.sharedWith();
    client.models.Message.create({ patientOwner: owner, careGroups, sender: from, text: text || '', exerciseId: exId || null, sentAt: new Date().toISOString(), readByDoctor: from === 'doctor', readByPatient: from === 'patient' })
      .then(check).catch(cloudFail);
  },

  // shared.js의 msgMarkRead()가 호출
  markRead(pid, who) {
    const owner = this.ownerOf(pid);
    if (!owner) return;
    const field = who === 'doctor' ? 'readByDoctor' : 'readByPatient';
    const other = who === 'doctor' ? 'patient' : 'doctor';
    listModel('Message', { filter: { patientOwner: { eq: owner } } })
      .then((items) => Promise.all(items.filter((m) => m.sender === other && !m[field]).map((m) => client.models.Message.update({ id: m.id, [field]: true }))))
      .catch(console.error);
  },

  // 다른 기기에서 온 처방·메시지를 15초마다 가져온다. 입력 중일 때는 화면을 다시 그리지 않는다.
  startRefresh() {
    clearInterval(this.timer);
    this.timer = setInterval(async () => {
      try {
        await this.pull();
        const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
        if (!typing && !document.body.classList.contains('auth') && typeof render === 'function') render();
      } catch (e) { console.error(e); }
    }, 15000);
  },

  // 로그아웃: 다른 계정의 데이터가 같은 브라우저에 남지 않게 지운다.
  reset() {
    clearInterval(this.timer);
    this.role = null;
    this.selfOwner = null;
    this.profile = null;
    this.careCodes = [];
    this.pidOwner = new Map();
    for (let i = PATIENTS.length - 1; i >= 0; i--) if (PATIENTS[i].cloud) PATIENTS.splice(i, 1);
    patient(DEMO_PATIENT_ID).name = DEMO_NAME;
    localStorage.removeItem(RX_LOCAL);
    localStorage.removeItem(MSG_LOCAL);
  }
};

// ---------- 페이지를 열 때: 로그인 상태 확인 ----------
getCurrentUser()
  .then(async () => {
    window.fcUserEmail = await window.fcAuth.email();
    window.fcIsDoctor = await window.fcAuth.isDoctor();
    try { await window.fcData.load(); } catch (e) { console.error(e); alert('기록을 불러오지 못했어요.'); }
    // 브라우저 저장값을 'doctor'로 바꿔도 DOCTOR 그룹이 아니면 환자 화면으로 되돌린다.
    if (localStorage.getItem('fitcore-role') === 'doctor' && !window.fcIsDoctor) {
      try { localStorage.setItem('fitcore-role', 'patient'); } catch {}
      try { await window.fcCloud.initPatient(window.fcUserEmail); } catch (e) { console.error(e); }
      document.body.classList.remove('doctor-mode');
      if (typeof go === 'function' && !document.body.classList.contains('auth')) go('home');
      // 환자 화면이 먼저 그려진 뒤 안내창을 띄운다.
      setTimeout(() => alert('이 계정에는 의료진 권한이 없어 환자 화면으로 이동했어요.'), 100);
      return;
    }
    try {
      if (localStorage.getItem('fitcore-role') === 'doctor') await window.fcCloud.initDoctor();
      else await window.fcCloud.initPatient(window.fcUserEmail);
    } catch (e) { console.error(e); }
    // QR로 열었고 아직 공유 전이면 공유 카드가 있는 내 정보 화면으로 이동
    const pendingCare = sessionStorage.getItem('fitcore-pending-care');
    if (pendingCare && window.fcCloud.role === 'patient' && !document.body.classList.contains('auth') && typeof go === 'function') { go('me'); return; }
    if (typeof render === 'function' && !document.body.classList.contains('auth')) render();
  })
  .catch(() => {
    window.fcData.clear();
    window.fcCloud.reset();
    try { localStorage.removeItem('fitcore-role'); } catch {}
    document.body.classList.remove('doctor-mode');
    if (typeof showLogin === 'function') showLogin();
  });

