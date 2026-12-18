-- Keep the original patient's timezone when another device opens the schedule.
-- Concurrent first logins converge on the same patient.
create or replace function public.mc_get_or_create_patient(patient_timezone text default 'UTC')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  patient_id_result uuid;
begin
  if account_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select id into patient_id_result
  from public.mc_patients
  where owner_user_id = account_id;

  if patient_id_result is null then
    insert into public.mc_patients(owner_user_id, timezone)
    values (account_id, coalesce(nullif(patient_timezone, ''), 'UTC'))
    on conflict (owner_user_id) do nothing
    returning id into patient_id_result;

    if patient_id_result is null then
      select id into patient_id_result
      from public.mc_patients
      where owner_user_id = account_id;
    end if;
  end if;

  return patient_id_result;
end;
$$;

create function public.enforce_mc_event_medication_patient()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.mc_medications as medication
    where medication.id = new.medication_id
      and medication.patient_id = new.patient_id
  ) then
    raise exception 'Medication does not belong to patient' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger mc_intake_event_medication_patient
before insert or update of patient_id, medication_id on public.mc_intake_events
for each row execute function public.enforce_mc_event_medication_patient();

create trigger mc_medication_event_medication_patient
before insert or update of patient_id, medication_id on public.mc_medication_events
for each row execute function public.enforce_mc_event_medication_patient();

revoke all on function public.enforce_mc_event_medication_patient() from public, anon, authenticated;
revoke all on function public.mc_e2e_roundtrip() from public, anon, authenticated;
