-- Local development seed. NEVER run against a hosted project:
-- it creates users with a shared, published password.
-- Password for every demo account: hookline-demo-123

-- ---------------------------------------------------------------- users
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('hookline-demo-123', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name), now(), now(),
       '', '', '', ''
from (values
  ('10000000-0000-4000-8000-000000000001'::uuid, 'admin@northgate.test',   'Priya Shah'),
  ('10000000-0000-4000-8000-000000000002'::uuid, 'analyst@northgate.test', 'Tom Reid'),
  ('10000000-0000-4000-8000-000000000003'::uuid, 'staff@northgate.test',   'Amelia Hart'),
  ('10000000-0000-4000-8000-000000000004'::uuid, 'staff2@northgate.test',  'Dev Patel'),
  ('10000000-0000-4000-8000-000000000005'::uuid, 'admin@harbourlaw.test',  'Grace Lin')
) as u(id, email, full_name);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u
where u.email like '%.test';

-- ---------------------------------------------------------------- tenants
insert into public.organizations (id, name) values
  ('a0000000-0000-4000-8000-000000000001', 'Northgate Finance Ltd'),
  ('a0000000-0000-4000-8000-000000000002', 'Harbour Law LLP');

insert into public.memberships (org_id, user_id, role) values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'admin'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'analyst'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'reporter'),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'reporter'),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'admin');

-- ---------------------------------------------------------------- reports
-- Scores and signals below were produced by src/lib/analysis on the
-- fixtures in tests/fixtures, so the detail page's re-check matches.
insert into public.reports (id, org_id, reporter_id, subject, sender, raw_message, risk_score, signals, created_at)
values ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'URGENT: updated bank details for completion funds', 'sarah.okafor@harrowfield-legal.co.uk',
'Return-Path: <bounce@mailer-relay.net>
Authentication-Results: mx.example.co.uk;
 spf=softfail smtp.mailfrom=mailer-relay.net;
 dkim=none;
 dmarc=fail header.from=harrowfield-legal.co.uk
From: "Sarah Okafor" <sarah.okafor@harrowfield-legal.co.uk>
Reply-To: <accounts@harrowfield-legai.com>
To: payments@example.co.uk
Subject: URGENT: updated bank details for completion funds
Date: Tue, 15 Dec 2026 09:12:44 +0000

Hi,

Please note our client account has changed. Kindly use the new bank details
below for today''s completion. This is urgent and must be actioned immediately.

Sort code: 20-00-00
Account: 41234567

Regards,
Sarah
',
95, '[{"id":"dmarc_fail","severity":"high","weight":25,"title":"DMARC failed","detail":"The visible From domain is not aligned with an authenticated domain."},{"id":"reply_to_lookalike","severity":"high","weight":25,"title":"Replies go to a lookalike of the sender''s domain","detail":"From is harrowfield-legal.co.uk but Reply-To is harrowfield-legai.com. Classic invoice-redirection setup."},{"id":"payment_change","severity":"high","weight":20,"title":"Payment or bank-detail change request","detail":"Phrases: new bank details, sort code. Verify by phone using a known number."},{"id":"spf_softfail","severity":"medium","weight":10,"title":"SPF soft-fail","detail":"The domain''s SPF record marks this server as probably not authorised."},{"id":"urgency_language","severity":"medium","weight":10,"title":"Pressure or urgency language","detail":"Phrases: urgent, immediately"},{"id":"return_path_mismatch","severity":"low","weight":5,"title":"Envelope sender differs from From","detail":"Return-Path is mailer-relay.net. Normal for many mailing services, suspicious alongside other signals."}]'::jsonb, now() - interval '35 hours');

insert into public.reports (id, org_id, reporter_id, subject, sender, raw_message, risk_score, signals, created_at)
values ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Action required: your password expires today', 'noreply@micros0ft-security.com',
'Return-Path: <noreply@micros0ft-security.com>
Authentication-Results: mx.example.co.uk; spf=fail smtp.mailfrom=micros0ft-security.com; dkim=fail; dmarc=fail
From: "it-support@example.co.uk" <noreply@micros0ft-security.com>
To: staff@example.co.uk
Subject: Action required: your password expires today
Content-Type: text/html; charset=utf-8

<p>We detected unusual sign-in activity. Your password expires today.</p>
<p><a href="http://185.22.14.9/owa/login">https://outlook.office.com/owa</a></p>
<p>Or use <a href="https://bit.ly/3xYz">this link</a> within 24 hours to avoid disruption.</p>
',
100, '[{"id":"dmarc_fail","severity":"high","weight":25,"title":"DMARC failed","detail":"The visible From domain is not aligned with an authenticated domain."},{"id":"lookalike_domain","severity":"high","weight":25,"title":"Lookalike domain","detail":"micros0ft-security.com imitates microsoft.com."},{"id":"link_text_mismatch","severity":"high","weight":25,"title":"Link text and destination differ","detail":"Shows outlook.office.com but opens 185.22.14.9."},{"id":"spf_fail","severity":"high","weight":20,"title":"SPF failed","detail":"The sending server is not authorised to send for this domain."},{"id":"display_name_spoof","severity":"high","weight":20,"title":"Display name shows a different address","detail":"The name says \"it-support@example.co.uk\" but the real sender is noreply@micros0ft-security.com."},{"id":"ip_link","severity":"high","weight":20,"title":"Link points to a raw IP address","detail":"http://185.22.14.9/owa/login"},{"id":"dkim_fail","severity":"high","weight":15,"title":"DKIM failed","detail":"The DKIM signature did not verify, so content or sender may have been altered."},{"id":"urgency_language","severity":"medium","weight":15,"title":"Pressure or urgency language","detail":"Phrases: within 24 hours, unusual sign-in, password expires, avoid disruption"},{"id":"credential_request","severity":"medium","weight":15,"title":"Asks you to sign in via a link","detail":"Mentions password and contains 3 links."},{"id":"shortened_link","severity":"medium","weight":10,"title":"Shortened link hides the destination","detail":"https://bit.ly/3xYz"},{"id":"insecure_link","severity":"low","weight":5,"title":"Unencrypted http:// link","detail":"http://185.22.14.9/owa/login"}]'::jsonb, now() - interval '28 hours');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', false);
update public.reports set status = 'confirmed_phish', analyst_note = 'Blocked micros0ft-security.com and 185.22.14.9 at the gateway. Two other recipients notified.' where id = 'c0000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims', '', false);

insert into public.reports (id, org_id, reporter_id, subject, sender, raw_message, risk_score, signals, created_at)
values ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'Invoice INV-20931', 'accounts@supplier-invoices.com',
'Authentication-Results: mx.example.co.uk; spf=pass; dkim=pass; dmarc=pass
From: Accounts <accounts@supplier-invoices.com>
To: finance@example.co.uk
Subject: Invoice INV-20931
Content-Type: multipart/mixed; boundary="b1"

--b1
Content-Type: text/plain

Please find attached the overdue invoice. Payment overdue.

--b1
Content-Type: text/html; name="INV-20931.pdf.html"
Content-Disposition: attachment; filename="INV-20931.pdf.html"

<html>...</html>
--b1--
',
45, '[{"id":"risky_attachment","severity":"high","weight":40,"title":"Attachment disguised with a double extension","detail":"Attachment: INV-20931.pdf.html"},{"id":"urgency_language","severity":"low","weight":5,"title":"Pressure or urgency language","detail":"Phrases: payment overdue"}]'::jsonb, now() - interval '21 hours');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', false);
update public.reports set status = 'triaging', analyst_note = null where id = 'c0000000-0000-4000-8000-000000000003';
select set_config('request.jwt.claims', '', false);

insert into public.reports (id, org_id, reporter_id, subject, sender, raw_message, risk_score, signals, created_at)
values ('c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'December practice note roundup', 'updates@lawsociety-news.org.uk',
'Return-Path: <bounces@send.lawsociety-news.org.uk>
Authentication-Results: mx.example.co.uk; spf=pass smtp.mailfrom=send.lawsociety-news.org.uk; dkim=pass header.d=lawsociety-news.org.uk; dmarc=pass
From: "Practice Updates" <updates@lawsociety-news.org.uk>
To: partner@example.co.uk
Subject: December practice note roundup
Content-Type: text/html

<p>This month: AML guidance changes and a new conveyancing protocol.</p>
<p><a href="https://www.lawsociety-news.org.uk/notes/december">Read the roundup</a></p>
',
0, '[]'::jsonb, now() - interval '14 hours');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', false);
update public.reports set status = 'false_positive', analyst_note = 'Genuine Law Society newsletter, sender authenticated.' where id = 'c0000000-0000-4000-8000-000000000004';
select set_config('request.jwt.claims', '', false);

insert into public.reports (id, org_id, reporter_id, subject, sender, raw_message, risk_score, signals, created_at)
values ('c0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Quick favour', 'james.whitcombe.office@gmail.com',
'Authentication-Results: mx.example.co.uk; spf=pass smtp.mailfrom=gmail.com; dkim=pass header.d=gmail.com; dmarc=pass
From: "James Whitcombe (CEO)" <james.whitcombe.office@gmail.com>
To: pa@example.co.uk
Subject: Quick favour
Date: Wed, 16 Dec 2026 15:40:02 +0000

Are you at your desk? I need you to buy some gift card codes for a client
thank-you today. It''s urgent, I''m in meetings so just reply by email.
',
45, '[{"id":"payment_change","severity":"high","weight":20,"title":"Payment or bank-detail change request","detail":"Phrases: gift card. Verify by phone using a known number."},{"id":"freemail_executive","severity":"medium","weight":20,"title":"Executive name on a personal mailbox","detail":"\"James Whitcombe (CEO)\" is sending from gmail.com. Typical of CEO-fraud and gift-card scams."},{"id":"urgency_language","severity":"low","weight":5,"title":"Pressure or urgency language","detail":"Phrases: urgent"}]'::jsonb, now() - interval '7 hours');

-- A report in the second tenant, used to show that Northgate can never see it.
insert into public.reports (id, org_id, reporter_id, subject, sender, raw_message, risk_score, signals)
values ('c0000000-0000-4000-8000-000000000099', 'a0000000-0000-4000-8000-000000000002',
        '10000000-0000-4000-8000-000000000005', 'Harbour-only report', 'someone@example.com',
        'Subject: Harbour-only report' || chr(10) || chr(10) || 'internal', 0, '[]'::jsonb);

