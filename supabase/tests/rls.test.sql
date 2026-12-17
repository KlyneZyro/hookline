-- Row-level security and privilege tests. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- Helpers: act as a given user (or anon) for the following statements.
create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create or replace function pg_temp.reset_role() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Seeded ids
\set northgate '''a0000000-0000-4000-8000-000000000001'''
\set harbour   '''a0000000-0000-4000-8000-000000000002'''
\set admin     '''10000000-0000-4000-8000-000000000001'''
\set analyst   '''10000000-0000-4000-8000-000000000002'''
\set staff     '''10000000-0000-4000-8000-000000000003'''
\set staff2    '''10000000-0000-4000-8000-000000000004'''
\set hadmin    '''10000000-0000-4000-8000-000000000005'''

-- ------------------------------------------------------------ structure
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'every public table has RLS enabled');

-- ------------------------------------------------------------ anon
select pg_temp.act_as_anon();
select throws_ok('select * from public.reports', '42501', null, 'anon cannot read reports');
select throws_ok('select * from public.organizations', '42501', null, 'anon cannot read organizations');
select throws_ok($$select public.create_organization('x')$$, '42501', null, 'anon cannot call create_organization');

-- ------------------------------------------------------------ reporter
select pg_temp.act_as(:staff);
select results_eq(
  'select id::text from public.reports order by id',
  $$values ('c0000000-0000-4000-8000-000000000001'), ('c0000000-0000-4000-8000-000000000002'), ('c0000000-0000-4000-8000-000000000005')$$,
  'reporter sees only their own reports');
select is((select count(*)::int from public.report_events), 0, 'reporter cannot read the audit trail');
select is((select count(*)::int from public.memberships), 1, 'reporter sees only their own membership');
select throws_ok(format('select * from public.list_org_members(%L)', :northgate), '42501', null, 'reporter cannot list colleagues');
select is((select count(*)::int from public.organizations), 1, 'reporter sees only their org');

select lives_ok(
  format($$insert into public.reports (org_id, subject, sender, raw_message, risk_score)
           values (%L, 'test', 'a@b.com', 'hello', 10)$$, :northgate),
  'reporter can submit to their own org');
select throws_ok(
  format($$insert into public.reports (org_id, subject, sender, raw_message, risk_score)
           values (%L, 'x', 'a@b.com', 'x', 10)$$, :harbour),
  '42501', null, 'reporter cannot submit into another tenant');
select throws_ok(
  format($$insert into public.reports (org_id, reporter_id, subject, sender, raw_message, risk_score)
           values (%L, %L, 'x', 'a@b.com', 'x', 10)$$, :northgate, :staff2),
  '42501', null, 'reporter cannot impersonate another reporter');
select throws_ok(
  format($$insert into public.reports (org_id, subject, sender, raw_message, risk_score, status)
           values (%L, 'x', 'a@b.com', 'x', 10, 'false_positive')$$, :northgate),
  '42501', null, 'reporter cannot pre-set triage status');

update public.reports set status = 'closed' where id = 'c0000000-0000-4000-8000-000000000001';
select pg_temp.reset_role();
select is((select status::text from public.reports where id = 'c0000000-0000-4000-8000-000000000001'),
  'new', 'reporter update of status is silently filtered by RLS');

-- ------------------------------------------------------------ analyst
select pg_temp.act_as(:analyst);
select is((select count(*)::int from public.reports where org_id = :northgate), 6, 'analyst sees every report in their org');
select is((select count(*)::int from public.reports where org_id = :harbour), 0, 'analyst sees nothing from another tenant');
select ok((select count(*) from public.report_events) > 0, 'analyst can read the org audit trail');
select is((select count(*)::int from public.memberships), 1, 'non-admin analyst sees only their own membership');
select is((select count(*)::int from public.list_org_members(:northgate)), 4, 'analyst can list org members to contact reporters');
select throws_ok(format('select * from public.list_org_members(%L)', :harbour), '42501', null, 'analyst cannot list another tenant''s members');

select lives_ok(
  $$update public.reports set status = 'triaging', analyst_note = 'checking headers'
    where id = 'c0000000-0000-4000-8000-000000000001'$$,
  'analyst can triage');
select pg_temp.reset_role();
select is(
  (select triaged_by::text from public.reports where id = 'c0000000-0000-4000-8000-000000000001'),
  '10000000-0000-4000-8000-000000000002', 'triaged_by is stamped by the database, not the client');
select is(
  (select count(*)::int from public.report_events
   where report_id = 'c0000000-0000-4000-8000-000000000001'
     and actor_id = '10000000-0000-4000-8000-000000000002'
     and action in ('status_changed', 'note_updated')),
  2, 'status and note changes are audited with the actor');

select pg_temp.act_as(:analyst);
select throws_ok(
  $$update public.reports set risk_score = 0 where id = 'c0000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'analyst cannot rewrite the risk score');
select throws_ok(
  $$update public.reports set org_id = 'a0000000-0000-4000-8000-000000000002' where id = 'c0000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'analyst cannot move a report to another tenant');
select throws_ok(
  $$delete from public.reports where id = 'c0000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'nobody can delete reports through the API');
select throws_ok(
  $$insert into public.report_events (report_id, org_id, action) values ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'created')$$,
  '42501', null, 'audit trail cannot be forged');
select throws_ok(
  format($$select public.set_member_role(%L, 'staff2@northgate.test', 'analyst')$$, :northgate),
  '42501', null, 'analyst cannot manage members');

update public.reports set status = 'closed' where id = 'c0000000-0000-4000-8000-000000000099';
select pg_temp.reset_role();
select is((select status::text from public.reports where id = 'c0000000-0000-4000-8000-000000000099'),
  'new', 'analyst cannot triage another tenant''s report');

-- ------------------------------------------------------------ admin
select pg_temp.act_as(:admin);
select is((select count(*)::int from public.memberships where org_id = :northgate), 4, 'admin sees all org memberships');
select lives_ok(
  format($$select public.set_member_role(%L, 'staff2@northgate.test', 'analyst')$$, :northgate),
  'admin can promote a member');
select throws_ok(
  format($$select public.set_member_role(%L, 'admin@northgate.test', 'reporter')$$, :northgate),
  'P0001', null, 'the last admin cannot demote themselves');
select throws_ok(
  format($$select public.set_member_role(%L, 'staff@northgate.test', 'admin')$$, :harbour),
  '42501', null, 'admin of one tenant cannot manage another');

-- ------------------------------------------------------------ abuse control
select pg_temp.act_as(:staff2);
select throws_ok(
  format($q$do $do$ begin
    for i in 1..31 loop
      insert into public.reports (org_id, subject, sender, raw_message, risk_score)
      values (%L, 'flood', 'a@b.com', 'x', 0);
    end loop;
  end $do$$q$, :northgate),
  'P0429', null, 'a user cannot submit more than 30 reports an hour');

-- ------------------------------------------------------------ onboarding
select pg_temp.act_as(:staff);
select lives_ok($$select public.create_organization('Staff Side Project Ltd')$$, 'any user can create an org');
select is(
  (select role::text from public.memberships m join public.organizations o on o.id = m.org_id
   where o.name = 'Staff Side Project Ltd'),
  'admin', 'creator becomes admin of the new org');

select pg_temp.reset_role();
select * from finish();
rollback;
