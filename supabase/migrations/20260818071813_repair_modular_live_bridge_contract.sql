alter table public.mc_intake_events drop constraint if exists mc_intake_events_event_type_check;
alter table public.mc_intake_events add constraint mc_intake_events_event_type_check check (event_type = any (array['taken'::text,'cancelled'::text,'correction'::text,'reversal'::text]));
create unique index if not exists mc_intake_events_patient_legacy_uidx on public.mc_intake_events(patient_id, legacy_event_id);
create index if not exists mc_intake_events_medication_idx on public.mc_intake_events(medication_id);

create or replace function public.mc_upsert_intake_event(
  target_patient_id uuid,
  target_medication_id uuid,
  target_legacy_event_id text,
  target_event_type text,
  target_planned_at timestamptz,
  target_actual_at timestamptz,
  target_status text,
  target_metadata jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_id uuid; begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.mc_owns_patient(target_patient_id) then raise exception 'Patient access denied'; end if;
  if target_event_type not in ('taken','cancelled','correction','reversal') then raise exception 'Invalid intake event type'; end if;
  insert into public.mc_intake_events(patient_id,medication_id,legacy_event_id,event_type,planned_at,actual_at,status,metadata)
  values(target_patient_id,target_medication_id,target_legacy_event_id,target_event_type,target_planned_at,target_actual_at,target_status,coalesce(target_metadata,'{}'::jsonb))
  on conflict(patient_id,legacy_event_id) do update set
    medication_id=excluded.medication_id,event_type=excluded.event_type,planned_at=excluded.planned_at,
    actual_at=excluded.actual_at,status=excluded.status,metadata=excluded.metadata
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.mc_upsert_intake_event(uuid,uuid,text,text,timestamptz,timestamptz,text,jsonb) from public, anon;
grant execute on function public.mc_upsert_intake_event(uuid,uuid,text,text,timestamptz,timestamptz,text,jsonb) to authenticated;
revoke all on function public.mc_e2e_roundtrip() from public, anon;
grant execute on function public.mc_e2e_roundtrip() to authenticated;
revoke all on function public.mc_get_or_create_patient(text) from public, anon;
grant execute on function public.mc_get_or_create_patient(text) to authenticated;
revoke all on function public.mc_upsert_medication(uuid,text,jsonb,boolean) from public, anon;
grant execute on function public.mc_upsert_medication(uuid,text,jsonb,boolean) to authenticated;
revoke all on function public.mc_owns_patient(uuid) from public, anon;
grant execute on function public.mc_owns_patient(uuid) to authenticated;
