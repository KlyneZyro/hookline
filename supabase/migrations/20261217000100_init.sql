-- Hookline: multi-tenant phishing report triage.
-- Every table in `public` has RLS enabled. Client roles get the narrowest
-- grants that the app needs; anything privileged goes through a small set of
-- SECURITY DEFINER functions in the non-exposed `private` schema.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- types
create type public.org_role as enum ('reporter', 'analyst', 'admin');
create type public.report_status as enum ('new', 'triaging', 'confirmed_phish', 'false_positive', 'closed');

-- ---------------------------------------------------------------- tables
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 120),
  created_at  timestamptz not null default now()
);

create table public.memberships (
  org_id      uuid not null references public.organizations (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.org_role not null default 'reporter',
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);

create table public.reports (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id) on delete cascade,
  reporter_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject       text not null check (char_length(subject) <= 500),
  sender        text not null check (char_length(sender) <= 320),
  raw_message   text not null check (char_length(raw_message) between 1 and 100000),
  risk_score    smallint not null check (risk_score between 0 and 100),
  risk_level    text generated always as (
                  case when risk_score >= 70 then 'high'
                       when risk_score >= 40 then 'medium'
                       else 'low' end) stored,
  signals       jsonb not null default '[]'::jsonb check (jsonb_typeof(signals) = 'array'),
  status        public.report_status not null default 'new',
  analyst_note  text check (char_length(analyst_note) <= 4000),
  triaged_by    uuid references auth.users (id) on delete set null,
  triaged_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index reports_org_created_idx on public.reports (org_id, created_at desc);
create index reports_org_status_idx  on public.reports (org_id, status);
create index reports_reporter_idx    on public.reports (reporter_id);

-- Append-only audit trail, written only by triggers.
create table public.report_events (
  id           bigint generated always as identity primary key,
  report_id    uuid not null references public.reports (id) on delete cascade,
  org_id       uuid not null references public.organizations (id) on delete cascade,
  actor_id     uuid references auth.users (id) on delete set null,
  action       text not null check (action in ('created', 'status_changed', 'note_updated')),
  from_status  public.report_status,
  to_status    public.report_status,
  created_at   timestamptz not null default now()
);
create index report_events_report_idx on public.report_events (report_id, created_at);

-- ---------------------------------------------------------------- helpers
-- SECURITY DEFINER so policies on `memberships` don't recurse into themselves.
create or replace function private.has_org_role(p_org uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.org_id = p_org
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

create or replace function private.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_org_role(p_org, array['reporter', 'analyst', 'admin']::public.org_role[]);
$$;

revoke all on function private.has_org_role(uuid, public.org_role[]) from public;
revoke all on function private.is_org_member(uuid) from public;
grant execute on function private.has_org_role(uuid, public.org_role[]) to authenticated;
grant execute on function private.is_org_member(uuid) to authenticated;

-- ---------------------------------------------------------------- grants
-- Supabase grants broad table privileges to anon/authenticated by default.
-- Take them all back and grant only what the app uses.
revoke all on public.organizations, public.memberships, public.reports, public.report_events
  from anon, authenticated;

grant select on public.organizations to authenticated;
grant select on public.memberships   to authenticated;
grant select on public.report_events to authenticated;
grant select on public.reports       to authenticated;
-- Reporters can only supply content; status/triage fields come from defaults.
grant insert (org_id, subject, sender, raw_message, risk_score, signals) on public.reports to authenticated;
-- Analysts can only move status and write a note; nothing else is updatable.
grant update (status, analyst_note) on public.reports to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.organizations enable row level security;
alter table public.memberships   enable row level security;
alter table public.reports       enable row level security;
alter table public.report_events enable row level security;

create policy "members read their orgs"
  on public.organizations for select to authenticated
  using ((select private.is_org_member(id)));

create policy "read own memberships"
  on public.memberships for select to authenticated
  using (user_id = (select auth.uid()));

create policy "admins read org memberships"
  on public.memberships for select to authenticated
  using ((select private.has_org_role(org_id, array['admin']::public.org_role[])));

create policy "reporters read own reports"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) and (select private.is_org_member(org_id)));

create policy "analysts read org reports"
  on public.reports for select to authenticated
  using ((select private.has_org_role(org_id, array['analyst', 'admin']::public.org_role[])));

create policy "members submit reports to their org"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (select private.is_org_member(org_id))
  );

create policy "analysts triage org reports"
  on public.reports for update to authenticated
  using ((select private.has_org_role(org_id, array['analyst', 'admin']::public.org_role[])))
  with check ((select private.has_org_role(org_id, array['analyst', 'admin']::public.org_role[])));

create policy "analysts read org audit trail"
  on public.report_events for select to authenticated
  using ((select private.has_org_role(org_id, array['analyst', 'admin']::public.org_role[])));

-- No DELETE policies anywhere: reports and audit rows are never removed by clients.

-- ---------------------------------------------------------------- triggers
create or replace function private.reports_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent int;
begin
  -- Basic abuse control: 30 reports per user per hour.
  select count(*) into recent
  from public.reports r
  where r.reporter_id = new.reporter_id
    and r.created_at > now() - interval '1 hour';
  if recent >= 30 then
    raise exception 'rate limit: too many reports in the last hour'
      using errcode = 'P0429';
  end if;
  return new;
end;
$$;

create or replace function private.reports_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.triaged_by := auth.uid();
    new.triaged_at := now();
  end if;
  return new;
end;
$$;

create or replace function private.reports_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.report_events (report_id, org_id, actor_id, action, to_status)
    values (new.id, new.org_id, new.reporter_id, 'created', new.status);
  else
    if new.status is distinct from old.status then
      insert into public.report_events (report_id, org_id, actor_id, action, from_status, to_status)
      values (new.id, new.org_id, auth.uid(), 'status_changed', old.status, new.status);
    end if;
    if new.analyst_note is distinct from old.analyst_note then
      insert into public.report_events (report_id, org_id, actor_id, action)
      values (new.id, new.org_id, auth.uid(), 'note_updated');
    end if;
  end if;
  return null;
end;
$$;

create trigger reports_before_insert before insert on public.reports
  for each row execute function private.reports_before_insert();
create trigger reports_before_update before update on public.reports
  for each row execute function private.reports_before_update();
create trigger reports_audit after insert or update on public.reports
  for each row execute function private.reports_audit();

-- ---------------------------------------------------------------- RPCs
-- Onboarding: create an org and make the caller its admin.
create or replace function public.create_organization(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  insert into public.organizations (name) values (btrim(p_name)) returning id into new_id;
  insert into public.memberships (org_id, user_id, role) values (new_id, auth.uid(), 'admin');
  return new_id;
end;
$$;

-- Admins add an existing user (by email) or change their role.
-- Refuses to demote the last admin so an org can't lock itself out.
create or replace function public.set_member_role(p_org uuid, p_email text, p_role public.org_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
  admin_count int;
begin
  if not private.has_org_role(p_org, array['admin']::public.org_role[]) then
    raise exception 'only org admins can manage members' using errcode = '42501';
  end if;

  select u.id into target from auth.users u where lower(u.email) = lower(btrim(p_email));
  if target is null then
    raise exception 'no user with that email has signed up yet' using errcode = 'P0002';
  end if;

  if p_role <> 'admin' then
    select count(*) into admin_count
    from public.memberships m
    where m.org_id = p_org and m.role = 'admin' and m.user_id <> target;
    if admin_count = 0 then
      raise exception 'an organization needs at least one admin' using errcode = 'P0001';
    end if;
  end if;

  insert into public.memberships (org_id, user_id, role)
  values (p_org, target, p_role)
  on conflict (org_id, user_id) do update set role = excluded.role;
end;
$$;

-- Analysts need to know who reported something; reporters don't get a directory.
create or replace function public.list_org_members(p_org uuid)
returns table (user_id uuid, email text, role public.org_role, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_org_role(p_org, array['analyst', 'admin']::public.org_role[]) then
    raise exception 'only analysts and admins can list members' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.role, m.created_at
    from public.memberships m
    join auth.users u on u.id = m.user_id
    where m.org_id = p_org
    order by m.role desc, u.email;
end;
$$;

revoke all on function public.list_org_members(uuid) from public, anon;
grant execute on function public.list_org_members(uuid) to authenticated;

revoke all on function public.create_organization(text) from public, anon;
revoke all on function public.set_member_role(uuid, text, public.org_role) from public, anon;
grant execute on function public.create_organization(text) to authenticated;
grant execute on function public.set_member_role(uuid, text, public.org_role) to authenticated;

-- Trigger functions must never be callable directly.
revoke all on function private.reports_before_insert() from public;
revoke all on function private.reports_before_update() from public;
revoke all on function private.reports_audit() from public;
