-- Legendary Leads: tables, access rules and account functions on Omega UI's own Supabase project.
-- Every table is locked by default (row level security). The rules follow the
-- app's own access rules in base44/entities: owners see their own rows, admins
-- see all, and only what the app shows to everyone is public.

create table public.legendary_profiles (
  id text primary key default gen_random_uuid()::text,
  user_id uuid unique,
  email text not null,
  full_name text,
  role text not null default 'user' check (role in ('user','admin')),
  data jsonb not null default '{}'::jsonb,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create unique index legendary_profiles_email on public.legendary_profiles (lower(email));
alter table public.legendary_profiles enable row level security;
revoke all on public.legendary_profiles from anon, authenticated;
grant select on public.legendary_profiles to authenticated;

-- The signed-in person's confirmed email, in lower case.
create function public.legendary_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;
create function public.legendary_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.legendary_profiles p join auth.users u on lower(u.email) = lower(p.email)
    where p.role = 'admin' and u.id = auth.uid() and u.email_confirmed_at is not null
      and (p.user_id is null or p.user_id = u.id))
$$;
create policy legendary_profiles_read on public.legendary_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.legendary_is_admin()));

-- Stamps the owner from the sign-in, so nobody can write a row as someone else.
create function public.legendary_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.created_by_id := auth.uid();
    new.created_by := public.legendary_email();
    new.created_date := now();
  else
    new.id := old.id;
    new.created_date := old.created_date;
    new.created_by := old.created_by;
    new.created_by_id := case when old.created_by_id is null and old.created_by = public.legendary_email()
      then auth.uid() else old.created_by_id end;
  end if;
  new.updated_date := now();
  return new;
end $$;

create table public.legendary_call_log (
  id text primary key default gen_random_uuid()::text,
  lead_id text,
  lead_name text,
  lead_username text,
  lead_phone text,
  lead_category text,
  voice_profile text,
  script_template text,
  script_text text,
  status text default 'queued',
  duration_seconds double precision,
  outcome text default 'unknown',
  sentiment text,
  sentiment_score double precision,
  sentiment_summary text,
  call_notes text,
  follow_up_scheduled boolean default false,
  follow_up_date text,
  follow_up_task_id text,
  assigned_to text,
  called_at text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_call_log_owner on public.legendary_call_log (created_by_id);
create index legendary_call_log_copied on public.legendary_call_log (created_by) where created_by_id is null;
create index legendary_call_log_newest on public.legendary_call_log (created_date desc, id);
alter table public.legendary_call_log enable row level security;
revoke all on public.legendary_call_log from anon, authenticated;
grant select, insert, update, delete on public.legendary_call_log to authenticated;
create trigger legendary_call_log_stamp before insert or update on public.legendary_call_log
  for each row execute function public.legendary_stamp();
create policy legendary_call_log_read on public.legendary_call_log for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_call_log_insert on public.legendary_call_log for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_call_log_update on public.legendary_call_log for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_call_log_delete on public.legendary_call_log for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_client_portal_asset (
  id text primary key default gen_random_uuid()::text,
  lead_id text,
  lead_username text,
  title text,
  description text,
  file_url text,
  file_type text default 'document',
  is_visible boolean default true,
  uploaded_by text,
  uploaded_by_name text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_client_portal_asset_owner on public.legendary_client_portal_asset (created_by_id);
create index legendary_client_portal_asset_copied on public.legendary_client_portal_asset (created_by) where created_by_id is null;
create index legendary_client_portal_asset_newest on public.legendary_client_portal_asset (created_date desc, id);
alter table public.legendary_client_portal_asset enable row level security;
revoke all on public.legendary_client_portal_asset from anon, authenticated;
grant select, insert, update, delete on public.legendary_client_portal_asset to authenticated;
create trigger legendary_client_portal_asset_stamp before insert or update on public.legendary_client_portal_asset
  for each row execute function public.legendary_stamp();
create policy legendary_client_portal_asset_read on public.legendary_client_portal_asset for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_client_portal_asset_insert on public.legendary_client_portal_asset for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_client_portal_asset_update on public.legendary_client_portal_asset for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_client_portal_asset_delete on public.legendary_client_portal_asset for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_email_campaign (
  id text primary key default gen_random_uuid()::text,
  name text,
  subject text,
  body text,
  status text default 'draft',
  scheduled_at text,
  sent_at text,
  target_filter text,
  total_recipients double precision default 0,
  sent_count double precision default 0,
  opened_count double precision default 0,
  clicked_count double precision default 0,
  failed_count double precision default 0,
  from_name text,
  reply_to text,
  sequence_step double precision default 1,
  parent_campaign_id text,
  tags jsonb,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_email_campaign_owner on public.legendary_email_campaign (created_by_id);
create index legendary_email_campaign_copied on public.legendary_email_campaign (created_by) where created_by_id is null;
create index legendary_email_campaign_newest on public.legendary_email_campaign (created_date desc, id);
alter table public.legendary_email_campaign enable row level security;
revoke all on public.legendary_email_campaign from anon, authenticated;
grant select, insert, update, delete on public.legendary_email_campaign to authenticated;
create trigger legendary_email_campaign_stamp before insert or update on public.legendary_email_campaign
  for each row execute function public.legendary_stamp();
create policy legendary_email_campaign_read on public.legendary_email_campaign for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_email_campaign_insert on public.legendary_email_campaign for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_email_campaign_update on public.legendary_email_campaign for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_email_campaign_delete on public.legendary_email_campaign for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_follow_up_log (
  id text primary key default gen_random_uuid()::text,
  lead_id text,
  lead_username text,
  lead_email text,
  lead_phone text,
  sequence_id text,
  sequence_name text,
  template_id text,
  channel text,
  status text default 'pending',
  subject text,
  body text,
  error text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_follow_up_log_owner on public.legendary_follow_up_log (created_by_id);
create index legendary_follow_up_log_copied on public.legendary_follow_up_log (created_by) where created_by_id is null;
create index legendary_follow_up_log_newest on public.legendary_follow_up_log (created_date desc, id);
alter table public.legendary_follow_up_log enable row level security;
revoke all on public.legendary_follow_up_log from anon, authenticated;
grant select, insert, update, delete on public.legendary_follow_up_log to authenticated;
create trigger legendary_follow_up_log_stamp before insert or update on public.legendary_follow_up_log
  for each row execute function public.legendary_stamp();
create policy legendary_follow_up_log_read on public.legendary_follow_up_log for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_follow_up_log_insert on public.legendary_follow_up_log for insert to authenticated
  with check (created_by_id = (select auth.uid()) and ((select public.legendary_is_admin())
      or true));
create policy legendary_follow_up_log_update on public.legendary_follow_up_log for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_follow_up_log_delete on public.legendary_follow_up_log for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_follow_up_sequence (
  id text primary key default gen_random_uuid()::text,
  name text,
  description text,
  trigger_type text default 'status_change',
  trigger_status text,
  delay_days double precision default 0,
  template_id text,
  template_name text,
  is_active boolean default true,
  filter_has_email boolean default false,
  filter_has_phone boolean default false,
  filter_category text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_follow_up_sequence_owner on public.legendary_follow_up_sequence (created_by_id);
create index legendary_follow_up_sequence_copied on public.legendary_follow_up_sequence (created_by) where created_by_id is null;
create index legendary_follow_up_sequence_newest on public.legendary_follow_up_sequence (created_date desc, id);
alter table public.legendary_follow_up_sequence enable row level security;
revoke all on public.legendary_follow_up_sequence from anon, authenticated;
grant select, insert, update, delete on public.legendary_follow_up_sequence to authenticated;
create trigger legendary_follow_up_sequence_stamp before insert or update on public.legendary_follow_up_sequence
  for each row execute function public.legendary_stamp();
create policy legendary_follow_up_sequence_read on public.legendary_follow_up_sequence for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_follow_up_sequence_insert on public.legendary_follow_up_sequence for insert to authenticated
  with check (created_by_id = (select auth.uid()) and ((select public.legendary_is_admin())
      or true));
create policy legendary_follow_up_sequence_update on public.legendary_follow_up_sequence for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_follow_up_sequence_delete on public.legendary_follow_up_sequence for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_follow_up_template (
  id text primary key default gen_random_uuid()::text,
  name text,
  channel text default 'email',
  subject text,
  body text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_follow_up_template_owner on public.legendary_follow_up_template (created_by_id);
create index legendary_follow_up_template_copied on public.legendary_follow_up_template (created_by) where created_by_id is null;
create index legendary_follow_up_template_newest on public.legendary_follow_up_template (created_date desc, id);
alter table public.legendary_follow_up_template enable row level security;
revoke all on public.legendary_follow_up_template from anon, authenticated;
grant select, insert, update, delete on public.legendary_follow_up_template to authenticated;
create trigger legendary_follow_up_template_stamp before insert or update on public.legendary_follow_up_template
  for each row execute function public.legendary_stamp();
create policy legendary_follow_up_template_read on public.legendary_follow_up_template for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_follow_up_template_insert on public.legendary_follow_up_template for insert to authenticated
  with check (created_by_id = (select auth.uid()) and ((select public.legendary_is_admin())
      or true));
create policy legendary_follow_up_template_update on public.legendary_follow_up_template for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_follow_up_template_delete on public.legendary_follow_up_template for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_lead (
  id text primary key default gen_random_uuid()::text,
  username text,
  name text,
  bio text,
  category text,
  "followerCount" double precision,
  "followingCount" double precision,
  website text,
  email text,
  phone text,
  tag text,
  status text default 'new',
  assigned_to text,
  assigned_name text,
  platform_source text,
  sentiment text,
  sentiment_score double precision,
  sentiment_summary text,
  sentiment_analyzed_at text,
  lead_score double precision,
  lead_grade text,
  lead_score_summary text,
  lead_score_at text,
  churn_risk text,
  churn_reason text,
  churn_risk_at text,
  days_since_contact double precision,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_lead_owner on public.legendary_lead (created_by_id);
create index legendary_lead_copied on public.legendary_lead (created_by) where created_by_id is null;
create index legendary_lead_newest on public.legendary_lead (created_date desc, id);
alter table public.legendary_lead enable row level security;
revoke all on public.legendary_lead from anon, authenticated;
grant select, insert, update, delete on public.legendary_lead to authenticated;
create trigger legendary_lead_stamp before insert or update on public.legendary_lead
  for each row execute function public.legendary_stamp();
create policy legendary_lead_read on public.legendary_lead for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_lead_insert on public.legendary_lead for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_lead_update on public.legendary_lead for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_lead_delete on public.legendary_lead for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_lead_assignment (
  id text primary key default gen_random_uuid()::text,
  assignee_email text,
  assignee_name text,
  description text,
  category_expertise jsonb,
  active_lead_count double precision default 0,
  is_active boolean default true,
  last_assigned_at text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_lead_assignment_owner on public.legendary_lead_assignment (created_by_id);
create index legendary_lead_assignment_copied on public.legendary_lead_assignment (created_by) where created_by_id is null;
create index legendary_lead_assignment_newest on public.legendary_lead_assignment (created_date desc, id);
alter table public.legendary_lead_assignment enable row level security;
revoke all on public.legendary_lead_assignment from anon, authenticated;
grant select, insert, update, delete on public.legendary_lead_assignment to authenticated;
create trigger legendary_lead_assignment_stamp before insert or update on public.legendary_lead_assignment
  for each row execute function public.legendary_stamp();
create policy legendary_lead_assignment_read on public.legendary_lead_assignment for select to authenticated
  using ((lower(assignee_email) = (select public.legendary_email())
      or (select public.legendary_is_admin())));
create policy legendary_lead_assignment_insert on public.legendary_lead_assignment for insert to authenticated
  with check (created_by_id = (select auth.uid()) and (select public.legendary_is_admin()));
create policy legendary_lead_assignment_update on public.legendary_lead_assignment for update to authenticated
  using ((select public.legendary_is_admin())) with check ((select public.legendary_is_admin()));
create policy legendary_lead_assignment_delete on public.legendary_lead_assignment for delete to authenticated
  using ((select public.legendary_is_admin()));

create table public.legendary_lead_note (
  id text primary key default gen_random_uuid()::text,
  lead_id text,
  lead_name text,
  lead_username text,
  author_email text,
  author_name text,
  body text,
  is_pinned boolean default false,
  activity_type text default 'note',
  activity_meta text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_lead_note_owner on public.legendary_lead_note (created_by_id);
create index legendary_lead_note_copied on public.legendary_lead_note (created_by) where created_by_id is null;
create index legendary_lead_note_newest on public.legendary_lead_note (created_date desc, id);
alter table public.legendary_lead_note enable row level security;
revoke all on public.legendary_lead_note from anon, authenticated;
grant select, insert, update, delete on public.legendary_lead_note to authenticated;
create trigger legendary_lead_note_stamp before insert or update on public.legendary_lead_note
  for each row execute function public.legendary_stamp();
create policy legendary_lead_note_read on public.legendary_lead_note for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_lead_note_insert on public.legendary_lead_note for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_lead_note_update on public.legendary_lead_note for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_lead_note_delete on public.legendary_lead_note for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_legends_member (
  id text primary key default gen_random_uuid()::text,
  email text,
  source text,
  status text default 'active',
  paid_through text,
  wp_sale_id text,
  wp_item text,
  last_event text,
  last_event_at text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_legends_member_owner on public.legendary_legends_member (created_by_id);
create index legendary_legends_member_copied on public.legendary_legends_member (created_by) where created_by_id is null;
create index legendary_legends_member_newest on public.legendary_legends_member (created_date desc, id);
alter table public.legendary_legends_member enable row level security;
revoke all on public.legendary_legends_member from anon, authenticated;
grant select, insert, update, delete on public.legendary_legends_member to authenticated;
create trigger legendary_legends_member_stamp before insert or update on public.legendary_legends_member
  for each row execute function public.legendary_stamp();
create policy legendary_legends_member_read on public.legendary_legends_member for select to authenticated
  using ((lower(email) = (select public.legendary_email())
      or (select public.legendary_is_admin())));
create policy legendary_legends_member_insert on public.legendary_legends_member for insert to authenticated
  with check (created_by_id = (select auth.uid()) and (select public.legendary_is_admin()));
create policy legendary_legends_member_update on public.legendary_legends_member for update to authenticated
  using ((select public.legendary_is_admin())) with check ((select public.legendary_is_admin()));
create policy legendary_legends_member_delete on public.legendary_legends_member for delete to authenticated
  using ((select public.legendary_is_admin()));

create table public.legendary_message (
  id text primary key default gen_random_uuid()::text,
  sender_email text,
  sender_name text,
  recipient_email text,
  recipient_name text,
  subject text,
  body text,
  is_read boolean default false,
  thread_id text,
  parent_id text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_message_owner on public.legendary_message (created_by_id);
create index legendary_message_copied on public.legendary_message (created_by) where created_by_id is null;
create index legendary_message_newest on public.legendary_message (created_date desc, id);
alter table public.legendary_message enable row level security;
revoke all on public.legendary_message from anon, authenticated;
grant select, insert, update, delete on public.legendary_message to authenticated;
create trigger legendary_message_stamp before insert or update on public.legendary_message
  for each row execute function public.legendary_stamp();
create policy legendary_message_read on public.legendary_message for select to authenticated
  using ((lower(sender_email) = (select public.legendary_email())
      or lower(recipient_email) = (select public.legendary_email())
      or (select public.legendary_is_admin())));
create policy legendary_message_insert on public.legendary_message for insert to authenticated
  with check (created_by_id = (select auth.uid()) and lower(sender_email) = (select public.legendary_email()));
create policy legendary_message_update on public.legendary_message for update to authenticated
  using ((lower(recipient_email) = (select public.legendary_email())
      or (select public.legendary_is_admin()))) with check ((lower(recipient_email) = (select public.legendary_email())
      or (select public.legendary_is_admin())));
create policy legendary_message_delete on public.legendary_message for delete to authenticated
  using ((lower(sender_email) = (select public.legendary_email())
      or (select public.legendary_is_admin())));

create table public.legendary_niche_watch (
  id text primary key default gen_random_uuid()::text,
  name text,
  keywords jsonb,
  platforms jsonb,
  min_followers double precision default 1000,
  max_followers double precision default 5000000,
  leads_per_run double precision default 10,
  tag text,
  trigger_sequence boolean default true,
  is_active boolean default true,
  last_run_at text,
  total_leads_found double precision default 0,
  run_frequency text default 'daily',
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_niche_watch_owner on public.legendary_niche_watch (created_by_id);
create index legendary_niche_watch_copied on public.legendary_niche_watch (created_by) where created_by_id is null;
create index legendary_niche_watch_newest on public.legendary_niche_watch (created_date desc, id);
alter table public.legendary_niche_watch enable row level security;
revoke all on public.legendary_niche_watch from anon, authenticated;
grant select, insert, update, delete on public.legendary_niche_watch to authenticated;
create trigger legendary_niche_watch_stamp before insert or update on public.legendary_niche_watch
  for each row execute function public.legendary_stamp();
create policy legendary_niche_watch_read on public.legendary_niche_watch for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_niche_watch_insert on public.legendary_niche_watch for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_niche_watch_update on public.legendary_niche_watch for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_niche_watch_delete on public.legendary_niche_watch for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_task (
  id text primary key default gen_random_uuid()::text,
  title text,
  description text,
  task_type text default 'Follow Up',
  status text default 'Pending',
  priority text default 'Medium',
  assigned_to text,
  lead_id text,
  lead_name text,
  lead_username text,
  due_date text,
  completed_at text,
  notes text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_task_owner on public.legendary_task (created_by_id);
create index legendary_task_copied on public.legendary_task (created_by) where created_by_id is null;
create index legendary_task_newest on public.legendary_task (created_date desc, id);
alter table public.legendary_task enable row level security;
revoke all on public.legendary_task from anon, authenticated;
grant select, insert, update, delete on public.legendary_task to authenticated;
create trigger legendary_task_stamp before insert or update on public.legendary_task
  for each row execute function public.legendary_stamp();
create policy legendary_task_read on public.legendary_task for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or lower(assigned_to) = (select public.legendary_email())
      or (select public.legendary_is_admin())));
create policy legendary_task_insert on public.legendary_task for insert to authenticated
  with check (created_by_id = (select auth.uid()));
create policy legendary_task_update on public.legendary_task for update to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or lower(assigned_to) = (select public.legendary_email())
      or (select public.legendary_is_admin()))) with check (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or lower(assigned_to) = (select public.legendary_email())
      or (select public.legendary_is_admin())));
create policy legendary_task_delete on public.legendary_task for delete to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));

create table public.legendary_webhook_config (
  id text primary key default gen_random_uuid()::text,
  name text,
  description text,
  url text,
  events jsonb,
  secret text,
  is_active boolean default true,
  delivery_count double precision default 0,
  failure_count double precision default 0,
  last_triggered_at text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_webhook_config_owner on public.legendary_webhook_config (created_by_id);
create index legendary_webhook_config_copied on public.legendary_webhook_config (created_by) where created_by_id is null;
create index legendary_webhook_config_newest on public.legendary_webhook_config (created_date desc, id);
alter table public.legendary_webhook_config enable row level security;
revoke all on public.legendary_webhook_config from anon, authenticated;
grant select, insert, update, delete on public.legendary_webhook_config to authenticated;
create trigger legendary_webhook_config_stamp before insert or update on public.legendary_webhook_config
  for each row execute function public.legendary_stamp();
create policy legendary_webhook_config_read on public.legendary_webhook_config for select to authenticated
  using ((select public.legendary_is_admin()));
create policy legendary_webhook_config_insert on public.legendary_webhook_config for insert to authenticated
  with check (created_by_id = (select auth.uid()) and (select public.legendary_is_admin()));
create policy legendary_webhook_config_update on public.legendary_webhook_config for update to authenticated
  using ((select public.legendary_is_admin())) with check ((select public.legendary_is_admin()));
create policy legendary_webhook_config_delete on public.legendary_webhook_config for delete to authenticated
  using ((select public.legendary_is_admin()));

create table public.legendary_workflow_rule (
  id text primary key default gen_random_uuid()::text,
  name text,
  description text,
  trigger_type text default 'status_change',
  trigger_status_from text,
  trigger_status_to text,
  trigger_score_above double precision,
  trigger_score_below double precision,
  action_type text default 'trigger_sequence',
  sequence_id text,
  sequence_name text,
  assign_to_email text,
  assign_to_name text,
  add_tag_value text,
  filter_category text,
  filter_min_followers double precision,
  is_active boolean default true,
  run_count double precision default 0,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by_id uuid default auth.uid(),
  created_by text
);
create index legendary_workflow_rule_owner on public.legendary_workflow_rule (created_by_id);
create index legendary_workflow_rule_copied on public.legendary_workflow_rule (created_by) where created_by_id is null;
create index legendary_workflow_rule_newest on public.legendary_workflow_rule (created_date desc, id);
alter table public.legendary_workflow_rule enable row level security;
revoke all on public.legendary_workflow_rule from anon, authenticated;
grant select, insert, update, delete on public.legendary_workflow_rule to authenticated;
create trigger legendary_workflow_rule_stamp before insert or update on public.legendary_workflow_rule
  for each row execute function public.legendary_stamp();
create policy legendary_workflow_rule_read on public.legendary_workflow_rule for select to authenticated
  using (((created_by_id = (select auth.uid()) or (created_by_id is null and created_by = (select public.legendary_email())))
      or (select public.legendary_is_admin())));
create policy legendary_workflow_rule_insert on public.legendary_workflow_rule for insert to authenticated
  with check (created_by_id = (select auth.uid()) and (select public.legendary_is_admin()));
create policy legendary_workflow_rule_update on public.legendary_workflow_rule for update to authenticated
  using ((select public.legendary_is_admin())) with check ((select public.legendary_is_admin()));
create policy legendary_workflow_rule_delete on public.legendary_workflow_rule for delete to authenticated
  using ((select public.legendary_is_admin()));

-- Who am I: finds or makes the profile and ties rows copied from Base44 to this sign-in.
create function public.legendary_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); em text := public.legendary_email(); r public.legendary_profiles;
begin
  if uid is null or em is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  select * into r from public.legendary_profiles where user_id = uid;
  if not found then
    insert into public.legendary_profiles as p (user_id, email, full_name)
      values (uid, em, (select u.raw_user_meta_data->>'full_name' from auth.users u where u.id = uid))
      on conflict (lower(email)) do update set user_id = uid, updated_date = now()
        where p.user_id is null or not exists (select 1 from auth.users u where u.id = p.user_id)
      returning * into r;
    if r.id is null then raise exception 'This email already belongs to another account.' using errcode = '42501'; end if;
  update public.legendary_call_log set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_client_portal_asset set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_email_campaign set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_follow_up_log set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_follow_up_sequence set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_follow_up_template set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_lead_assignment set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_lead_note set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_legends_member set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_message set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_niche_watch set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_task set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_webhook_config set created_by_id = uid where created_by_id is null and created_by = em;
  update public.legendary_workflow_rule set created_by_id = uid where created_by_id is null and created_by = em;
  end if;
  return r.data || jsonb_build_object('id', uid, 'email', em, 'full_name', coalesce(r.full_name, ''),
    'role', r.role, 'created_date', r.created_date);
end $$;

-- Saves the person's own settings. Role, email and id can't be changed here.
create function public.legendary_update_me(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.legendary_me();
  if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text) > 100000 then
    raise exception 'Those settings could not be saved.' using errcode = '22023';
  end if;
  update public.legendary_profiles set
    full_name = case when p_data ? 'full_name' then left(p_data->>'full_name', 200) else full_name end,
    data = data || (p_data - array['id','user_id','email','role','full_name','created_date','updated_date','entitlement']),
    updated_date = now()
  where user_id = auth.uid();
  return public.legendary_me();
end $$;

-- Delete my account: the caller's own rows, then the profile, then the sign-in,
-- which is kept only when another Omega UI app still holds this person's data.
create function public.legendary_delete_my_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); em text := public.legendary_email(); n integer := 0; c integer := 0; keep_signin boolean;
begin
  if uid is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  delete from public.legendary_call_log r using public.legendary_lead l where r.lead_id = l.id and (l.created_by_id = uid or (l.created_by_id is null and l.created_by = em));
  delete from public.legendary_client_portal_asset r using public.legendary_lead l where r.lead_id = l.id and (l.created_by_id = uid or (l.created_by_id is null and l.created_by = em));
  delete from public.legendary_follow_up_log r using public.legendary_lead l where r.lead_id = l.id and (l.created_by_id = uid or (l.created_by_id is null and l.created_by = em));
  delete from public.legendary_lead_note r using public.legendary_lead l where r.lead_id = l.id and (l.created_by_id = uid or (l.created_by_id is null and l.created_by = em));
  delete from public.legendary_task r using public.legendary_lead l where r.lead_id = l.id and (l.created_by_id = uid or (l.created_by_id is null and l.created_by = em));
  delete from public.legendary_call_log where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_client_portal_asset where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_email_campaign where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_follow_up_log where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_follow_up_sequence where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_follow_up_template where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_lead_assignment where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_lead_note where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_legends_member where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_message where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_niche_watch where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_task where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_webhook_config where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_workflow_rule where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_lead where created_by_id = uid or (created_by_id is null and created_by = em);
  get diagnostics c = row_count; n := n + c;
  delete from public.legendary_profiles where user_id = uid or (user_id is null and lower(email) = em);
  keep_signin := public.omega_signin_used_elsewhere(uid, em, 'legendary');
  if not keep_signin then delete from auth.users where id = uid; end if;
  return jsonb_build_object('ok', true, 'deleted', n, 'signin_removed', not keep_signin);
end $$;

revoke all on function public.legendary_email() from public, anon;
grant execute on function public.legendary_email() to authenticated;
revoke all on function public.legendary_is_admin() from public, anon;
grant execute on function public.legendary_is_admin() to authenticated;
revoke all on function public.legendary_me() from public, anon;
grant execute on function public.legendary_me() to authenticated;
revoke all on function public.legendary_update_me(jsonb) from public, anon;
grant execute on function public.legendary_update_me(jsonb) to authenticated;
revoke all on function public.legendary_delete_my_account() from public, anon;
grant execute on function public.legendary_delete_my_account() to authenticated;
revoke all on function public.legendary_stamp() from public, anon, authenticated;
alter publication supabase_realtime add table public.legendary_message;

-- Hands a lead to the best-matching active teammate, then the least busy one.
-- Only for a lead the caller owns (or an admin).
create function public.legendary_round_robin(p_lead_id text, p_category text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); l public.legendary_lead; a public.legendary_lead_assignment; cat text;
begin
  select * into l from public.legendary_lead where id = p_lead_id;
  if not found or uid is null or not (public.legendary_is_admin() or l.created_by_id = uid
      or (l.created_by_id is null and l.created_by = public.legendary_email())) then
    raise exception 'Lead not found' using errcode = '22023';
  end if;
  cat := lower(coalesce(nullif(p_category, ''), l.category, ''));
  select x.* into a from public.legendary_lead_assignment x where x.is_active
    order by exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(x.category_expertise) = 'array' then x.category_expertise else '[]'::jsonb end) e
               where cat <> '' and (position(lower(e) in cat) > 0 or position(cat in lower(e)) > 0)) desc,
             coalesce(x.active_lead_count, 0), x.last_assigned_at nulls first
    limit 1 for update;
  if not found then raise exception 'No active assignees configured' using errcode = '22023'; end if;
  update public.legendary_lead set assigned_to = a.assignee_email, assigned_name = a.assignee_name where id = l.id;
  update public.legendary_lead_assignment set active_lead_count = coalesce(active_lead_count, 0) + 1,
    last_assigned_at = to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') where id = a.id;
  return jsonb_build_object('success', true, 'assigned_to', a.assignee_email, 'assigned_name', a.assignee_name,
    'message', 'Lead assigned to ' || coalesce(a.assignee_name, a.assignee_email));
end $$;
revoke all on function public.legendary_round_robin(text, text) from public, anon;
grant execute on function public.legendary_round_robin(text, text) to authenticated;

