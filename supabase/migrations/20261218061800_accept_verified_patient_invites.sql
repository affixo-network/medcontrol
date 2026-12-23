-- A verified account may see and accept its own caregiver invitations.
-- The client never supplies the email address used for authorization.
create function public.list_my_patient_invitations()
returns table (invitation_id uuid, patient_name text, invited_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select membership.id, patient.display_name, membership.created_at
  from auth.users as account
  join public.patient_memberships as membership
    on lower(btrim(membership.invited_email)) = lower(btrim(account.email))
  join public.patients as patient on patient.id = membership.patient_id
  where account.id = auth.uid()
    and account.email_confirmed_at is not null
    and membership.status = 'invited'
    and membership.role = 'caregiver'
    and membership.user_id is null
    and not exists (
      select 1 from public.patient_memberships as accepted
      where accepted.patient_id = membership.patient_id
        and accepted.user_id = account.id
        and accepted.status = 'accepted'
    )
  order by membership.created_at desc;
$$;

create function public.accept_patient_invitation(target_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  patient_id_result uuid;
begin
  update public.patient_memberships as membership
  set user_id = account_id, status = 'accepted', accepted_at = now()
  from auth.users as account
  where membership.id = target_invitation_id
    and membership.status = 'invited'
    and membership.role = 'caregiver'
    and membership.user_id is null
    and account.id = account_id
    and account.email_confirmed_at is not null
    and lower(btrim(membership.invited_email)) = lower(btrim(account.email))
  returning membership.patient_id into patient_id_result;

  if patient_id_result is null then
    select membership.patient_id into patient_id_result
    from public.patient_memberships as membership
    where membership.id = target_invitation_id
      and membership.user_id = account_id
      and membership.status = 'accepted';
  end if;

  if patient_id_result is null then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  return patient_id_result;
end;
$$;

revoke all on function public.list_my_patient_invitations() from public, anon;
revoke all on function public.accept_patient_invitation(uuid) from public, anon;
grant execute on function public.list_my_patient_invitations() to authenticated;
grant execute on function public.accept_patient_invitation(uuid) to authenticated;
