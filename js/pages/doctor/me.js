const DOC_NOTIFY_KEY='fitcore-notify-doctor';
function doctorMe(){
 const n=loadJSON(DOC_NOTIFY_KEY,{pain:true,record:true,message:true});
 const row=(k,t,d)=>`<label class="toggle-row"><span><b>${t}</b><small class="muted">${d}</small></span><input type="checkbox" ${n[k]?'checked':''} onchange="setDocNotify('${k}',this.checked)"></label>`;
 return `<section class="card"><h2 style="margin:0 0 12px">계정 정보</h2><div class="flex between"><div class="flex"><div class="avatar big">${DOCTOR_NAME[0]}</div><div><b>${DOCTOR_NAME}</b><p class="tiny muted" style="margin:0">재활의학과 의료진 · ${CLINIC_NAME}</p></div></div></div></section>
 ${careCodeCard()}
 <section class="card"><h2 style="margin:0 0 4px">알림 설정</h2>${row('pain','환자 통증 악화 알림','운동 후 통증이 증가하면 바로 알려드려요.')}${row('record','새 운동 기록 알림','새로운 운동 기록이 등록되면 알려드려요.')}${row('message','환자 메시지 알림','새로운 메시지가 오면 알려드려요.')}<p class="tiny muted">시연용 설정입니다. 실제 알림은 보내지 않아요.</p></section>
 <section class="card menu"><button onclick="logout()">${icon('logout','warn-txt')}<span class="grow"><b class="warn-txt">로그아웃</b><small class="muted">현재 의료진 계정에서 로그아웃합니다.</small></span>${icon('chevron','muted')}</button></section>`;
}
// 연결 코드: 환자가 이 코드로 공유에 동의해야 그 환자의 기록이 보인다 (실제 계정에서만 표시).
function careCodeCard(){
 const c=window.fcCloud;if(!c||c.role!=='doctor')return '';
 if(!c.careCodes.length)return `<section class="card"><h2 style="margin:0 0 4px">환자 연결 코드</h2><p class="tiny warn-txt">이 계정에는 연결 코드가 없어 환자 기록을 볼 수 없어요. 관리자가 CARE_로 시작하는 그룹에 등록해야 해요.</p></section>`;
 const n=PATIENTS.filter(p=>p.cloud).length;
 return `<section class="card"><h2 style="margin:0 0 4px">환자 연결 코드</h2><div class="qr-box"><img id="care-qr" alt="연결 코드 QR" width="160" height="160"><div><b class="big-num teal" style="font-size:1.3rem">${esc(c.careCodes[0])}</b><p class="tiny muted" style="margin:4px 0 0">환자가 휴대폰 카메라로 QR을 찍으면 코드가 자동으로 입력돼요.</p></div></div><p class="tiny muted">QR을 찍을 수 없으면 코드를 직접 알려 주세요. 환자가 앱의 내 정보 → 의료진과 기록 공유에서 동의하면, 그 환자의 운동 기록이 환자 목록에 나타나요. 동의하지 않은 환자의 정보는 보이지 않아요.</p><p class="tiny">현재 공유 동의 환자: <b>${n}명</b></p></section>${(setTimeout(fillCareQR,0),'')}`;
}
// 연결 코드 QR: 이 사이트 주소 + ?care=코드
function fillCareQR(){
 const img=document.getElementById('care-qr'),c=window.fcCloud;if(!img||!c?.careCodes?.length||!window.fcQR)return;
 const url=location.origin+location.pathname+'?care='+encodeURIComponent(c.careCodes[0]);
 fcQR(url).then(src=>{img.src=src;img.title=url}).catch(console.error);
}
function setDocNotify(k,v){const n=loadJSON(DOC_NOTIFY_KEY,{pain:true,record:true,message:true});n[k]=v;saveJSON(DOC_NOTIFY_KEY,n)}
