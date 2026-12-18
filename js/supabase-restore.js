(function(){
'use strict';
const K='affixo_medcontrol_standard_v3';
const clone=v=>JSON.parse(JSON.stringify(v));
function normalizeMedication(row,index){const d=clone(row.data||{});d.id=d.id||row.legacy_local_id;d.order=Number(d.order)||index+1;d.cancelled=!!row.cancelled;d.active=d.active!==false;d.times=Array.isArray(d.times)?d.times:[];d.intakeQuantity=d.intakeQuantity??d.doseQuantity??'';d.intakeUnit=d.intakeUnit||d.doseUnit||'';return d}
async function restore(){try{const b=window.MedControlSupabaseBridge;if(!b||!b.client)return false;const c=b.client(),{data:s,error:se}=await c.auth.getSession();if(se)throw se;if(!s?.session){location.replace('auth.html');return false}const local=getState(),tz=local?.settings?.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';const {data:p,error:pe}=await c.rpc('mc_get_or_create_patient',{patient_timezone:tz});if(pe)throw pe;const [{data:m,error:me},{data:i,error:ie}]=await Promise.all([c.from('mc_medications').select('id,legacy_local_id,data,cancelled,created_at').eq('patient_id',p).order('created_at'),c.from('mc_intake_events').select('legacy_event_id,event_type,planned_at,actual_at,status,metadata,medication_id,created_at').eq('patient_id',p).order('created_at')]);if(me)throw me;if(ie)throw ie;const meds=m||[],logs=i||[];const map=new Map(meds.map(r=>[r.id,r.legacy_local_id]));const next=clone(local);next.medications=meds.map(normalizeMedication);next.intakeLogs=logs.map(r=>{const x=clone(r.metadata||{});x.id=x.id||r.legacy_event_id;x.medicationId=x.medicationId||map.get(r.medication_id);x.plannedAt=x.plannedAt||r.planned_at;x.actualAt=x.actualAt||r.actual_at;x.action=x.action||r.event_type;x.status=x.status||r.status;return x});localStorage.setItem(K,JSON.stringify(next));return true}catch(e){console.error('MedControl restore failed:',e);return false}}
async function start(view) {
  if (!await restore()) {
    const root = document.getElementById('app');
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = 'Не удалось загрузить данные. Обновите страницу, чтобы повторить попытку. / Could not load data. Reload the page to retry.';
    root.replaceChildren(message);
    return;
  }
  await window.MedControlSupabaseBridge.boot();
  mount(view);
}
window.MedControlSupabaseRestore = { start };
})();