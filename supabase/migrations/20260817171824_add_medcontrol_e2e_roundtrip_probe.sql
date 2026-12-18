create or replace function public.mc_e2e_roundtrip()
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_uid uuid;
  v_patient uuid;
  v_med uuid;
  v_read jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    return jsonb_build_object('auth_ok', false, 'patient_ok', false, 'write_ok', false, 'read_ok', false, 'error', 'Authentication required');
  end if;

  select public.mc_get_or_create_patient('UTC') into v_patient;
  if v_patient is null then
    return jsonb_build_object('auth_ok', true, 'patient_ok', false, 'write_ok', false, 'read_ok', false, 'error', 'Patient creation failed');
  end if;

  insert into public.mc_medications(patient_id, legacy_local_id, data, cancelled)
  values (v_patient, '__e2e_probe__', jsonb_build_object('kind','e2e_probe','created_at', now()), false)
  on conflict(patient_id, legacy_local_id)
  do update set data = excluded.data, cancelled = false, updated_at = now()
  returning id into v_med;

  select data into v_read
  from public.mc_medications
  where id = v_med and patient_id = v_patient;

  delete from public.mc_medications
  where id = v_med and patient_id = v_patient and legacy_local_id='__e2e_probe__';

  return jsonb_build_object(
    'auth_ok', true,
    'patient_ok', v_patient is not null,
    'write_ok', v_med is not null,
    'read_ok', coalesce(v_read->>'kind','') = 'e2e_probe',
    'patient_id', v_patient,
    'user_id', v_uid
  );
exception when others then
  return jsonb_build_object('auth_ok', v_uid is not null, 'patient_ok', v_patient is not null, 'write_ok', v_med is not null, 'read_ok', false, 'error', sqlerrm);
end
$$;
grant execute on function public.mc_e2e_roundtrip() to authenticated;
