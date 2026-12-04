// 화면: 내 정보 + 의료진과 메시지
let notifyOpen=false;
const NOTIFY_KEY='fitcore-notify-patient';
function me(){
 const p=patient(DEMO_PATIENT_ID),n=loadJSON(NOTIFY_KEY,{remind:true,doctor:true});
 const next=new Date();next.setDate(next.getDate()+((4-next.getDay()+7)%7||7));
 const nextTxt=next.toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'})+', 오전 10:30';
 return `<section class="card profile"><div class="avatar big">${esc(p.name[0])}</div><div class="grow"><h2 style="margin:0">${esc(p.name)}님</h2><p class="sub" style="margin:2px 0 6px">환자 번호 ${p.no}</p><span class="pill">재활 프로그램 ${p.week}주차</span></div></section>
 <section class="card"><p class="eyebrow">나의 담당 의료진</p><div class="flex between"><div class="flex"><div class="avatar">${DOCTOR_NAME[0]}</div><div><b>${DOCTOR_NAME} 의료진</b><p class="tiny muted" style="margin:0">${CLINIC_NAME}</p></div></div><button class="icon-btn mint" onclick="go('chat')" aria-label="메시지">${icon('message')}<span class="dot" id="pt-msg-dot" hidden></span></button></div><hr><div class="flex between tiny"><span class="muted">다음 상담일</span><b>${nextTxt}</b></div></section>
 ${shareCard()}
 <section class="card menu">
  <button onclick="go('plan')">${icon('clipboard')}<span class="grow">나의 재활 계획</span>${icon('chevron','muted')}</button>
  <button onclick="go('discGuide')">${icon('book')}<span class="grow">허리디스크 운동 안내</span>${icon('chevron','muted')}</button>
  <button onclick="notifyOpen=!notifyOpen;render()">${icon('bell')}<span class="grow">알림 설정</span>${icon('chevron','muted '+(notifyOpen?'rot':''))}</button>
  ${notifyOpen?`<div class="sub-menu"><label class="toggle-row"><span>운동 알림</span><input type="checkbox" ${n.remind?'checked':''} onchange="setNotify('remind',this.checked)"></label><label class="toggle-row"><span>의료진 메시지 알림</span><input type="checkbox" ${n.doctor?'checked':''} onchange="setNotify('doctor',this.checked)"></label><p class="tiny muted">시연용 설정입니다. 실제 알림은 보내지 않아요.</p></div>`:''}
  <button onclick="resetDemo()">${icon('refresh')}<span class="grow">시연 기록 초기화</span>${icon('chevron','muted')}</button>
 </section>
 <button class="text-btn" onclick="logout()">${icon('logout')} 로그아웃</button>`;
}
// 기록 공유 동의: 실제 계정(AWS 로그인)에서만 표시. 시연 모드(demo.html)에는 fcCloud가 없다.
let shareMsg='';
function shareCard(){
 const c=window.fcCloud;if(!c||c.role!=='patient')return '';
 const pending=(()=>{try{return sessionStorage.getItem('fitcore-pending-care')||''}catch{return ''}})();
 const now=c.sharedWith(),pr=c.profile||{};
 const assigned=pr.severity||pr.treatment?`<div class="notice" style="margin:6px 0">담당 의료진 배정 정보 · ${pr.severity?'중증도 <b>'+esc(pr.severity)+'</b>':''}${pr.treatment?' · 필요한 처치 <b>'+esc(pr.treatment)+'</b>':''}</div>`:'';
 if(now.length)return `<section class="card"><p class="eyebrow">의료진과 기록 공유</p><p style="margin:0 0 6px"><b class="teal">공유 중</b> · 담당 의료진 코드 <b>${esc(now.join(', '))}</b></p>${assigned}<p class="tiny muted">담당 의료진은 증상의 중증도와 필요한 처치에 따라 다른 의료진으로 바꿀 수 있어요.</p><p class="tiny muted">이 코드의 담당 의료진만 내 운동 기록·통증 변화를 볼 수 있어요. 다른 의료진에게는 보이지 않아요.</p>${shareMsg?`<p class="tiny warn-txt">${esc(shareMsg)}</p>`:''}<button class="btn alt" onclick="stopSharing()">공유 중단하기</button></section>`;
 return `<section class="card"><p class="eyebrow">의료진과 기록 공유</p><p class="tiny muted" style="margin:0 0 8px">담당 의료진에게 받은 연결 코드를 입력하면, 그 의료진만 내 운동 기록과 통증 변화를 볼 수 있어요. 언제든 중단할 수 있어요.</p>${pending?`<div class="soft tiny" style="margin:0 0 8px">QR로 받은 연결 코드가 입력되었어요. 동의 후 공유를 시작해 주세요.</div>`:''}<input id="care-code" class="search" placeholder="연결 코드 (예: CARE_DEMO)" autocomplete="off" style="width:100%;margin-bottom:8px" value="${esc(pending)}"><label class="toggle-row" style="margin-bottom:8px"><span class="tiny">위 의료진에게 내 운동 기록·통증·증상·메모를 공유하는 데 동의합니다.</span><input type="checkbox" id="care-agree"></label>${shareMsg?`<p class="tiny warn-txt">${esc(shareMsg)}</p>`:''}<button class="btn" onclick="startSharing()">공유 시작하기</button></section>`;
}
async function startSharing(){
 const code=($('#care-code')?.value||'').trim().toUpperCase();
 if(!/^CARE_[A-Z0-9_]{1,40}$/.test(code)){shareMsg='연결 코드를 확인해 주세요. CARE_로 시작해요.';render();return}
 if(!$('#care-agree')?.checked){shareMsg='공유에 동의해야 시작할 수 있어요.';render();return}
 try{await fcCloud.setSharing([code]);shareMsg='';try{sessionStorage.removeItem('fitcore-pending-care')}catch{}}catch(e){console.error(e);shareMsg='공유 설정을 저장하지 못했어요. 다시 시도해 주세요.'}
 render();
}
async function stopSharing(){
 if(!confirm('기록 공유를 중단할까요? 담당 의료진이 더 이상 내 기록을 볼 수 없어요.'))return;
 try{await fcCloud.setSharing([]);shareMsg=''}catch(e){console.error(e);shareMsg='공유 중단을 저장하지 못했어요. 다시 시도해 주세요.'}
 render();
}
function setNotify(k,v){const n=loadJSON(NOTIFY_KEY,{remind:true,doctor:true});n[k]=v;saveJSON(NOTIFY_KEY,n)}

function chat(){
 msgMarkRead(DEMO_PATIENT_ID,'patient');
 return `<div class="page-head chat-head"><button class="icon-back" onclick="go('me')" aria-label="뒤로 가기">${icon('back')}</button><div class="flex"><div class="avatar">${DOCTOR_NAME[0]}</div><div><b>${DOCTOR_NAME} 의료진</b><small class="muted">${CLINIC_NAME}</small></div></div><span></span></div>${chatView(DEMO_PATIENT_ID,'patient')}`;
}

const PATIENT_EXTRA_VIEWS={me,chat};
