function doctorPatient(){
 const p=patient(selectedPatient),rx=rxFor(p.id),logs=patientLogs(p),last=logs[0],st=patientStatus(p),ps=painSummary(logs);
 const weekLogs=logs.filter(x=>new Date(x.date)>=weekStart());
 const goal=rx.length?Math.max(...rx.map(x=>x.perWeek)):5,doneDays=new Set(weekLogs.filter(isCompletedWorkout).map(x=>new Date(x.date).toDateString())).size,pct=Math.min(100,Math.round(doneDays/goal*100));
 return `<div class="page-head"><button class="icon-back" onclick="go('doctorPatients')" aria-label="환자 목록">${icon('back')}</button><b>${esc(p.name)} 환자</b><span></span></div>
 <section class="card"><div class="flex"><div class="avatar big">${esc(p.name[0])}</div><div class="grow"><div class="flex"><h2 style="margin:0">${esc(p.name)}</h2><span class="status ${statusClass(st)}">${st}</span></div><p class="tiny muted" style="margin:2px 0">만 ${p.age}세 · ${p.sex} · 환자번호 ${p.no}</p><b class="tiny">${esc(p.diagnosis)}</b></div></div>
  <div class="pt-stats boxed"><div><small class="muted">프로그램</small><b>${p.week}주차<small class="muted"> / ${p.weeks}주</small></b></div><div><small class="muted">이번 주 수행률</small><b>${pct}%</b></div><div><small class="muted">최근 통증</small><b class="${last&&last.after>last.before?'warn-txt':''}">${last?last.after:'–'}<small class="muted"> / 10</small></b></div></div>
  <div class="two-btn"><button class="btn alt" onclick="go('doctorChat')">${icon('message')} 메시지</button><button class="btn" onclick="go('doctorPrescribe')">${icon('clipboard')} 처방 수정</button></div>
 </section>
 <section class="card"><div class="flex between"><div><h2 style="margin:0">통증 변화 추이</h2><p class="tiny muted" style="margin:2px 0 0">운동 전·후 통증 점수</p></div></div>${chart(logs)}</section>
 <section class="card"><div class="flex between"><div><h2 style="margin:0">이번 주 운동 수행</h2><p class="tiny muted" style="margin:2px 0 0">목표 ${goal}회 중 ${doneDays}회 완료</p></div><span class="big-num teal">${pct}%</span></div><div class="week-dots">${weekDots(logs)}</div><div class="progress"><i style="width:${pct}%"></i></div><p class="tiny muted" style="text-align:right">${doneDays>=goal?'이번 주 목표 달성':'목표까지 '+(goal-doneDays)+'회 남았어요'}</p></section>
 <section class="card"><div class="flex between"><div><h2 style="margin:0">처방 운동</h2><p class="tiny muted" style="margin:2px 0 0">환자 화면의 '오늘의 운동'에 표시돼요.</p></div><button class="smallbtn" onclick="go('doctorPrescribe')">+ 처방 추가</button></div>
  ${rx.length?rx.map((r,i)=>`<div class="rx-item"><div class="art sm">${photoOrIcon(ex(r.id))}</div><div class="grow"><b>${esc(ex(r.id).name)}</b><small class="muted">${esc(workoutSummary(r))} · 주 ${r.perWeek}회</small>${r.note?`<small>📝 ${esc(r.note)}</small>`:''}</div><button class="icon-btn" onclick="rxRemove(${i})" aria-label="삭제">${icon('trash')}</button></div>`).join(''):'<p class="sub">아직 처방한 운동이 없습니다.</p>'}
 </section>
 ${typeof assignCard==='function'?assignCard(p):''}
 <section class="card pain-section"><div class="flex between"><div><h2 style="margin:0" class="warn-txt">${icon('alert')} 통증 발생 기록</h2><p class="tiny muted" style="margin:2px 0 0">통증 증가·다리 저림·운동 중단이 있었던 기록이에요. 원인 파악을 위해 따로 보관해요.</p></div><span class="status st-red">${ps.count}건</span></div>
  ${ps.count?`<div class="pain-summary">${ps.ex?`<div><small class="muted">가장 많이 발생한 운동</small><b>${esc(ps.ex.name)} · ${ps.ex.n}회</b></div>`:''}${ps.loc?`<div><small class="muted">주요 부위</small><b>${esc(ps.loc.name)} · ${ps.loc.n}회</b></div>`:''}${ps.act?`<div><small class="muted">발생 동작</small><b>${esc(ps.act.name)} · ${ps.act.n}회</b></div>`:''}</div>`:''}
  ${ps.pain.slice(0,8).map(l=>`<div class="log-row pain-row"><div class="flex between"><span class="tiny muted">${dayLabel(l.date)}</span><span class="status st-red">${esc(painReasons(l))}</span></div><div class="flex between"><div><b>${esc(ex(l.exercise).name)}</b><small class="muted">${esc(workoutSummary(l))}</small></div><div style="text-align:right"><small class="muted">통증 변화</small><b class="${l.after>l.before?'warn-txt':'teal'}">${l.before} → ${l.after}</b></div></div>${detailSymptoms(l)?`<p class="tiny muted">${esc(symptomText(l.symptoms))} · ${esc(detailSymptoms(l))}</p>`:''}${l.memo?`<div class="memo"><small class="muted">환자 메모</small><p>${esc(l.memo)}</p></div>`:''}</div>`).join('')||'<p class="sub">통증이 기록된 운동이 없어요.</p>'}
 </section>
 <section class="card"><div><h2 style="margin:0">최근 운동 기록</h2><p class="tiny muted" style="margin:2px 0 0">통증 없이 마친 운동 기록이에요.</p></div>
  ${logs.filter(l=>!isPainRecord(l)).slice(0,6).map(l=>`<div class="log-row"><div class="flex between"><span class="tiny muted">${dayLabel(l.date)}</span><span class="status ${l.symptoms?.includes('tingling')?'st-red':l.symptoms?.includes('back')?'st-yellow':'st-green'}">${esc(symptomText(l.symptoms))}</span></div><div class="flex between"><div><b>${esc(ex(l.exercise).name)}</b><small class="muted">${esc(workoutSummary(l))}</small></div><div style="text-align:right"><small class="muted">통증 변화</small><b class="${l.after>l.before?'warn-txt':'teal'}">${l.before} → ${l.after}</b></div></div>${detailSymptoms(l)?`<p class="tiny muted">${esc(detailSymptoms(l))}</p>`:''}${l.memo?`<div class="memo"><small class="muted">환자 메모</small><p>${esc(l.memo)}</p></div>`:''}</div>`).join('')||'<p class="sub">아직 운동 기록이 없습니다.</p>'}
 </section>`;
}
function rxRemove(i){if(!confirm('이 처방을 삭제할까요?'))return;const all=rxLoad();(all[selectedPatient]||[]).splice(i,1);rxSave(all);render()}

// 담당 의료진 배정: 실제 계정 환자만. 중증도·필요한 처치에 따라 다른 의료진 코드로 넘길 수 있다.
const SEVERITY_LEVELS=['경증','중등도','중증'];
const TREATMENTS=['운동 재활','물리치료 병행','약물·주사 치료 검토','수술 상담 필요'];
let assignMsg='';
function assignCard(p){
 if(!p.cloud||!window.fcCloud?.assign)return '';
 const cur=(p.careGroups||[])[0]||'';
 return `<section class="card assign-card"><div class="flex between"><div><h2 style="margin:0">담당 의료진 배정</h2><p class="tiny muted" style="margin:2px 0 0">중증도와 필요한 처치에 따라 적합한 의료진을 배정해요.</p></div><span class="pill">현재 ${esc(cur)}</span></div>
  <div class="fields" style="margin-top:8px"><div class="field"><label for="as-sev">중증도</label><select id="as-sev"><option value="">선택</option>${SEVERITY_LEVELS.map(s=>`<option ${p.severity===s?'selected':''}>${s}</option>`).join('')}</select></div><div class="field"><label for="as-tx">필요한 처치</label><select id="as-tx"><option value="">선택</option>${TREATMENTS.map(s=>`<option ${p.treatment===s?'selected':''}>${s}</option>`).join('')}</select></div></div>
  <div class="field"><label for="as-code">담당 의료진 연결 코드</label><input id="as-code" value="${esc(cur)}" autocomplete="off"></div>
  ${assignMsg?`<p class="tiny warn-txt">${esc(assignMsg)}</p>`:''}
  <button class="btn" onclick="saveAssign()">배정 저장</button>
  <p class="tiny muted">다른 코드로 바꾸면 환자의 기록·처방·메시지가 새 담당 의료진에게 옮겨지고, 이 계정에서는 더 이상 보이지 않아요.</p></section>`;
}
async function saveAssign(){
 const p=patient(selectedPatient),cur=(p.careGroups||[])[0]||'';
 const code=($('#as-code')?.value||'').trim().toUpperCase(),sev=$('#as-sev')?.value||'',tx=$('#as-tx')?.value||'';
 if(!/^CARE_[A-Z0-9_]{1,40}$/.test(code)){assignMsg='연결 코드를 확인해 주세요. CARE_로 시작해요.';render();return}
 const moving=code!==cur;
 if(moving&&!confirm(`${p.name} 환자의 담당 의료진을 ${code}(으)로 바꿀까요? 바꾸면 이 계정에서는 환자가 보이지 않아요.`))return;
 try{
  const r=await fcCloud.assign(p.id,code,sev,tx);assignMsg='';
  if(moving){await fcCloud.initDoctor();alert(`${code} 의료진에게 배정했어요. (기록 ${r?.moved?.records??0}건 · 처방 ${r?.moved?.prescriptions??0}건 · 메시지 ${r?.moved?.messages??0}건 이동)`);go('doctorPatients');return}
  Object.assign(p,{severity:sev,treatment:tx});if(sev)p.diagnosis=`중증도 ${sev}${tx?' · '+tx:''}`;alert('배정 정보를 저장했어요.');
 }catch(e){console.error(e);assignMsg=e.message||'배정을 저장하지 못했어요.'}
 render();
}
