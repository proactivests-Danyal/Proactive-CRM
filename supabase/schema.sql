-- =====================================================================
-- Proactive Renovations & Fitouts : core schema (Supabase / Postgres 15+)
-- Run order: 1) schema.sql  2) rls_policies.sql  3) seed_admin.sql
-- Safe to run once on an empty project. Not idempotent for tables.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists btree_gist with schema extensions;

-- ---------- enums ----------
create type user_role       as enum ('admin', 'estimator', 'project_manager', 'technician');
create type client_kind     as enum ('homeowner', 'landlord', 'commercial_tenant', 'property_manager', 'developer', 'other');
create type property_type   as enum ('villa', 'apartment', 'office', 'retail_unit', 'warehouse', 'hospitality', 'other');
create type party_relation  as enum ('owner', 'tenant', 'property_manager', 'occupant');
create type noc_status      as enum ('not_required', 'required', 'requested', 'approved', 'rejected');
create type service_line    as enum ('fitout', 'renovation', 'maintenance');
create type deal_stage      as enum ('inquiry', 'site_survey', 'boq_sent', 'negotiation', 'won', 'lost');
create type boq_kind        as enum ('material', 'labour', 'subcontract', 'equipment', 'other');
create type project_status  as enum ('planned', 'in_progress', 'snagging', 'handed_over', 'on_hold', 'cancelled');
create type milestone_status as enum ('pending', 'in_progress', 'done', 'invoiced', 'paid');
create type variation_status as enum ('draft', 'submitted', 'approved', 'rejected');
create type amc_status      as enum ('draft', 'active', 'expired', 'cancelled');
create type ticket_kind     as enum ('reactive', 'preventive');
create type ticket_priority as enum ('emergency', 'urgent', 'normal', 'low');
create type ticket_status   as enum ('logged', 'assigned', 'on_site', 'parts_needed', 'completed');
create type media_phase     as enum ('before', 'during', 'after', 'defect', 'document');

-- ---------- profiles (1:1 with auth.users) ----------
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        user_role not null default 'technician',
  full_name   text not null default '',
  phone       text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Role helpers. SECURITY DEFINER so RLS policies can call them without recursion.
create or replace function app_role() returns user_role
  language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

create or replace function is_admin()  returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(app_role() = 'admin', false) $$;
create or replace function is_office() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(app_role() in ('admin','estimator','project_manager'), false) $$;
create or replace function is_ops()    returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(app_role() in ('admin','project_manager'), false) $$;
create or replace function can_see_costs() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(app_role() in ('admin','estimator'), false) $$;

create or replace function set_updated_at() returns trigger language plpgsql set search_path = public as
$$ begin new.updated_at := now(); return new; end $$;
create trigger profiles_updated before update on profiles for each row execute function set_updated_at();

-- Auth trigger: every new auth user gets a profile.
-- Role comes from app_metadata (settable only by the service role / dashboard, never by the user).
-- The very first user in an empty system becomes admin so you can log in immediately.
create or replace function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as
$$
declare r user_role;
begin
  begin
    r := (new.raw_app_meta_data ->> 'role')::user_role;
  exception when others then r := null;
  end;
  if r is null then
    r := case when exists (select 1 from profiles) then 'technician'::user_role else 'admin'::user_role end;
  end if;
  insert into profiles (id, role, full_name, phone)
  values (new.id, r,
          coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), ''),
          new.raw_user_meta_data ->> 'phone')
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Nobody but an admin (or the service role / SQL editor) may change role or active.
create or replace function profiles_guard() returns trigger language plpgsql security definer set search_path = public as
$$
begin
  if auth.uid() is not null and not is_admin() then
    if new.role is distinct from old.role or new.active is distinct from old.active or new.id is distinct from old.id then
      raise exception 'Only an admin can change role or active status';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard_trg before update on profiles for each row execute function profiles_guard();

-- ---------- clients ----------
create table clients (
  id          uuid primary key default gen_random_uuid(),
  kind        client_kind not null default 'homeowner',
  name        text not null check (length(trim(name)) > 0),
  email       text,
  phone       text,
  whatsapp_ok boolean not null default false,
  trn         text,                       -- UAE tax registration number (companies)
  notes       text,
  created_by  uuid references profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger clients_updated before update on clients for each row execute function set_updated_at();

-- ---------- properties (the physical place; independent of who owns it) ----------
create table properties (
  id             uuid primary key default gen_random_uuid(),
  label          text not null check (length(trim(label)) > 0),
  type           property_type not null default 'villa',
  community      text,
  building       text,
  unit_no        text,
  address        text,
  area_sqm       numeric(10,2) check (area_sqm is null or area_sqm > 0),
  floor_plan_path text,                  -- object path in the floor-plans bucket
  building_rules text,                   -- working hours, service lift, security deposit...
  access_notes   text,
  noc_status     noc_status not null default 'not_required',
  noc_notes      text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger properties_updated before update on properties for each row execute function set_updated_at();

-- Who owns / rents a property, with dates. History stays on the property when parties change.
create table property_parties (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  client_id   uuid not null references clients(id) on delete restrict,
  relation    party_relation not null,
  from_date   date not null default current_date,
  to_date     date,
  check (to_date is null or to_date >= from_date),
  -- one owner at a time per property
  exclude using gist (property_id with =, daterange(from_date, coalesce(to_date, 'infinity'), '[]') with &&)
    where (relation = 'owner')
);
create index on property_parties (property_id);
create index on property_parties (client_id);

-- ---------- deals (fitout / renovation opportunities) ----------
create table deals (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (length(trim(title)) > 0),
  client_id       uuid not null references clients(id) on delete restrict,
  property_id     uuid references properties(id) on delete restrict,
  service         service_line not null default 'fitout',
  stage           deal_stage not null default 'inquiry',
  estimated_value numeric(14,2) not null default 0 check (estimated_value >= 0),
  expected_close  date,
  source          text,
  owner_id        uuid references profiles(id) on delete set null default auth.uid(),  -- estimator
  survey_date     date,
  lost_reason     text,
  stage_changed_at timestamptz not null default now(),
  boq_sent_at     timestamptz,
  won_at          timestamptz,
  lost_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on deals (stage);
create index on deals (client_id);
create index on deals (property_id);
create trigger deals_updated before update on deals for each row execute function set_updated_at();

-- ---------- BOQ: selling side and cost side are separate tables so RLS can hide cost ----------
create table boq_items (
  id          uuid primary key default gen_random_uuid(),
  deal_id     uuid not null references deals(id) on delete cascade,
  section     text not null default 'General',
  description text not null check (length(trim(description)) > 0),
  kind        boq_kind not null default 'material',
  unit        text not null default 'nos',
  qty         numeric(14,3) not null default 1 check (qty >= 0),
  unit_price  numeric(14,2) not null default 0 check (unit_price >= 0),   -- selling price, AED ex VAT
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index on boq_items (deal_id);

create table boq_item_costs (
  boq_item_id uuid primary key references boq_items(id) on delete cascade,
  unit_cost   numeric(14,2) not null default 0 check (unit_cost >= 0)     -- internal cost, AED
);

create view boq_totals with (security_invoker = true) as
  select deal_id, sum(qty * unit_price)::numeric(14,2) as subtotal, count(*) as lines
  from boq_items group by deal_id;

-- ---------- projects (created automatically when a deal is won) ----------
create table projects (
  id             uuid primary key default gen_random_uuid(),
  deal_id        uuid unique references deals(id) on delete restrict,
  name           text not null,
  client_id      uuid not null references clients(id) on delete restrict,
  property_id    uuid references properties(id) on delete restrict,
  pm_id          uuid references profiles(id) on delete set null,
  status         project_status not null default 'planned',
  contract_value numeric(14,2) not null default 0 check (contract_value >= 0),   -- ex VAT
  start_date     date,
  end_date       date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger projects_updated before update on projects for each row execute function set_updated_at();

create table project_milestones (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  title       text not null,
  pct         numeric(5,2) not null default 0 check (pct between 0 and 100),
  amount      numeric(14,2) not null default 0 check (amount >= 0),
  due_date    date,
  status      milestone_status not null default 'pending',
  created_at  timestamptz not null default now()
);
create index on project_milestones (project_id);

create table variations (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  title       text not null,
  description text,
  amount      numeric(14,2) not null default 0,       -- may be negative (omission)
  status      variation_status not null default 'draft',
  created_by  uuid references profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on variations (project_id);

-- Only an admin may approve or reject a variation (enforced in the database, not just the app).
create or replace function variations_guard() returns trigger language plpgsql security definer set search_path = public as
$$
begin
  if auth.uid() is not null and new.status is distinct from old.status
     and new.status in ('approved', 'rejected') and not is_admin() then
    raise exception 'Only an admin can approve or reject a variation';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null and new.status <> 'draft' and not is_admin() then
    raise exception 'New variations must start as drafts';
  end if;
  return new;
end $$;
create trigger variations_guard_upd before update on variations for each row execute function variations_guard();
create trigger variations_guard_ins before insert on variations for each row execute function variations_guard();

create table project_costs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  description text not null,
  amount      numeric(14,2) not null check (amount >= 0),
  incurred_on date not null default current_date,
  created_by  uuid references profiles(id) on delete set null default auth.uid()
);
create index on project_costs (project_id);

-- ---------- AMC contracts ----------
create table amc_contracts (
  id            uuid primary key default gen_random_uuid(),
  ref           text not null unique,
  client_id     uuid not null references clients(id) on delete restrict,
  start_date    date not null,
  end_date      date not null,
  annual_fee    numeric(14,2) not null default 0 check (annual_fee >= 0),
  visits_per_year int not null default 4 check (visits_per_year >= 0),
  status        amc_status not null default 'draft',
  notes         text,
  created_at    timestamptz not null default now(),
  check (end_date > start_date)
);
create table amc_properties (
  amc_id      uuid not null references amc_contracts(id) on delete cascade,
  property_id uuid not null references properties(id) on delete restrict,
  primary key (amc_id, property_id)
);

-- ---------- maintenance tickets (work orders) ----------
create table maintenance_tickets (
  id              uuid primary key default gen_random_uuid(),
  ticket_no       bigint generated always as identity,
  kind            ticket_kind not null default 'reactive',
  priority        ticket_priority not null default 'normal',
  status          ticket_status not null default 'logged',
  title           text not null check (length(trim(title)) > 0),
  description     text,
  property_id     uuid not null references properties(id) on delete restrict,
  client_id       uuid references clients(id) on delete set null,
  amc_id          uuid references amc_contracts(id) on delete set null,
  project_id      uuid references projects(id) on delete set null,
  -- snapshot so technicians never need access to the clients table
  contact_name    text,
  contact_phone   text,
  assigned_to     uuid references profiles(id) on delete set null,
  scheduled_for   timestamptz,
  reported_at     timestamptz not null default now(),
  response_due    timestamptz,              -- target to be on site
  resolve_due     timestamptz,              -- target to complete
  on_site_at      timestamptz,
  completed_at    timestamptz,
  parts_note      text,
  completion_notes text,
  checklist       jsonb not null default '[]'::jsonb,   -- [{"text":"Isolate water","done":false}]
  created_by      uuid references profiles(id) on delete set null default auth.uid(),
  updated_at      timestamptz not null default now()
);
create index on maintenance_tickets (status);
create index on maintenance_tickets (assigned_to);
create index on maintenance_tickets (property_id);
create trigger tickets_updated before update on maintenance_tickets for each row execute function set_updated_at();

-- ---------- media index (files live in Storage; this row links them to a place/job) ----------
create table media (
  id          uuid primary key default gen_random_uuid(),
  bucket      text not null check (bucket in ('site-photos','boq-documents','floor-plans')),
  path        text not null,
  property_id uuid references properties(id) on delete set null,
  ticket_id   uuid references maintenance_tickets(id) on delete set null,
  deal_id     uuid references deals(id) on delete set null,
  project_id  uuid references projects(id) on delete set null,
  phase       media_phase not null default 'during',
  caption     text,
  uploaded_by uuid references profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (bucket, path)
);
create index on media (ticket_id);
create index on media (property_id);

-- ---------- unified timeline ----------
create table activity_logs (
  id          uuid primary key default gen_random_uuid(),
  text        text not null,
  client_id   uuid references clients(id) on delete cascade,
  property_id uuid references properties(id) on delete cascade,
  deal_id     uuid references deals(id) on delete cascade,
  project_id  uuid references projects(id) on delete cascade,
  ticket_id   uuid references maintenance_tickets(id) on delete cascade,
  actor_id    uuid references profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on activity_logs (client_id, created_at desc);
create index on activity_logs (property_id, created_at desc);
create index on activity_logs (deal_id, created_at desc);
create index on activity_logs (ticket_id, created_at desc);

-- =====================================================================
-- Workflow triggers
-- =====================================================================

-- Deal stage bookkeeping + rule: a lost deal needs a reason.
create or replace function deals_track() returns trigger language plpgsql set search_path = public as
$$
begin
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    if new.stage = 'boq_sent' and new.boq_sent_at is null then new.boq_sent_at := now(); end if;
    if new.stage = 'won'  then new.won_at := now();  new.lost_at := null; new.lost_reason := null; end if;
    if new.stage = 'lost' then
      if new.lost_reason is null or length(trim(new.lost_reason)) = 0 then
        raise exception 'Enter a reason before marking a deal lost';
      end if;
      new.lost_at := now(); new.won_at := null;
    end if;
  end if;
  return new;
end $$;
create trigger deals_track_trg before update on deals for each row execute function deals_track();

-- Log stage changes to the timeline (runs as owner so any role's move is recorded).
create or replace function deals_log() returns trigger language plpgsql security definer set search_path = public as
$$
begin
  if tg_op = 'INSERT' then
    insert into activity_logs (text, client_id, property_id, deal_id, actor_id)
    values ('Deal created: ' || new.title, new.client_id, new.property_id, new.id, auth.uid());
  elsif new.stage is distinct from old.stage then
    insert into activity_logs (text, client_id, property_id, deal_id, actor_id)
    values ('Deal "' || new.title || '" moved from ' || replace(old.stage::text,'_',' ') || ' to ' || replace(new.stage::text,'_',' '),
            new.client_id, new.property_id, new.id, auth.uid());
  end if;
  return null;
end $$;
create trigger deals_log_ins after insert on deals for each row execute function deals_log();
create trigger deals_log_upd after update of stage on deals for each row execute function deals_log();

-- Won deal -> project (one project per deal; safe to fire twice).
create or replace function deals_to_project() returns trigger language plpgsql security definer set search_path = public as
$$
declare v numeric(14,2); pid uuid;
begin
  if new.stage = 'won' and old.stage is distinct from 'won' then
    select nullif(sum(qty * unit_price), 0) into v from boq_items where deal_id = new.id;
    insert into projects (deal_id, name, client_id, property_id, contract_value)
    values (new.id, new.title, new.client_id, new.property_id, coalesce(v, new.estimated_value, 0))
    on conflict (deal_id) do nothing
    returning id into pid;
    if pid is not null then
      insert into project_milestones (project_id, title, pct, amount, due_date)
      select pid, m.t, m.p, round(coalesce(v, new.estimated_value, 0) * m.p / 100, 2), null
      from (values ('Deposit', 30), ('Progress payment', 60), ('Retention release', 10)) as m(t, p);
      insert into activity_logs (text, client_id, property_id, deal_id, project_id, actor_id)
      values ('Project created from won deal: ' || new.title, new.client_id, new.property_id, new.id, pid, auth.uid());
    end if;
  end if;
  return null;
end $$;
create trigger deals_to_project_trg after update of stage on deals for each row execute function deals_to_project();

-- Ticket SLA targets by priority (hours to be on site / to complete). Change here to match your contracts.
create or replace function tickets_set_sla() returns trigger language plpgsql set search_path = public as
$$
declare resp int; res int;
begin
  select case new.priority when 'emergency' then 1 when 'urgent' then 4 when 'normal' then 24 else 72 end,
         case new.priority when 'emergency' then 8 when 'urgent' then 24 when 'normal' then 72 else 168 end
    into resp, res;
  new.response_due := coalesce(new.response_due, new.reported_at + make_interval(hours => resp));
  new.resolve_due  := coalesce(new.resolve_due,  new.reported_at + make_interval(hours => res));
  return new;
end $$;
create trigger tickets_sla_trg before insert on maintenance_tickets for each row execute function tickets_set_sla();

-- Ticket status bookkeeping.
create or replace function tickets_track() returns trigger language plpgsql set search_path = public as
$$
begin
  if new.status is distinct from old.status then
    if new.status = 'on_site' and new.on_site_at is null then new.on_site_at := now(); end if;
    if new.status = 'completed' then new.completed_at := coalesce(new.completed_at, now()); else new.completed_at := null; end if;
  end if;
  if new.assigned_to is not null and old.assigned_to is null and new.status = 'logged' then new.status := 'assigned'; end if;
  return new;
end $$;
create trigger tickets_track_trg before update on maintenance_tickets for each row execute function tickets_track();

create or replace function tickets_log() returns trigger language plpgsql security definer set search_path = public as
$$
begin
  if tg_op = 'INSERT' then
    insert into activity_logs (text, client_id, property_id, ticket_id, actor_id)
    values ('Ticket WO-' || lpad(new.ticket_no::text, 4, '0') || ' logged: ' || new.title, new.client_id, new.property_id, new.id, auth.uid());
  elsif new.status is distinct from old.status then
    insert into activity_logs (text, client_id, property_id, ticket_id, actor_id)
    values ('Ticket WO-' || lpad(new.ticket_no::text, 4, '0') || ' is now ' || replace(new.status::text,'_',' '),
            new.client_id, new.property_id, new.id, auth.uid());
  end if;
  return null;
end $$;
create trigger tickets_log_ins after insert on maintenance_tickets for each row execute function tickets_log();
create trigger tickets_log_upd after update of status on maintenance_tickets for each row execute function tickets_log();

-- Technician helpers: what a technician is allowed to touch.
create or replace function field_owns_ticket(p_ticket uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (select 1 from maintenance_tickets where id = p_ticket and assigned_to = auth.uid()) $$;

create or replace function field_on_property(p_property uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (select 1 from maintenance_tickets where property_id = p_property and assigned_to = auth.uid()) $$;

create or replace function safe_uuid(p text) returns uuid language plpgsql immutable set search_path = public as
$$ begin return p::uuid; exception when others then return null; end $$;

-- The only way a technician changes a ticket: a narrow RPC (no column-level surprises).
create or replace function field_update_ticket(
  p_ticket uuid, p_status ticket_status, p_notes text default null, p_parts text default null, p_checklist jsonb default null
) returns maintenance_tickets
  language plpgsql security definer set search_path = public as
$$
declare t maintenance_tickets;
begin
  select * into t from maintenance_tickets where id = p_ticket and assigned_to = auth.uid() for update;
  if not found then raise exception 'Ticket not found or not assigned to you'; end if;
  if not (
       (t.status = 'assigned'     and p_status in ('assigned', 'on_site'))
    or (t.status = 'on_site'      and p_status in ('on_site', 'parts_needed', 'completed'))
    or (t.status = 'parts_needed' and p_status in ('parts_needed', 'on_site', 'completed'))
  ) then
    raise exception 'Cannot move a ticket from % to %', t.status, p_status;
  end if;
  if p_status = 'parts_needed' and (p_parts is null or length(trim(p_parts)) = 0) and (t.parts_note is null) then
    raise exception 'List the parts needed';
  end if;
  update maintenance_tickets set
    status = p_status,
    parts_note = coalesce(nullif(trim(p_parts), ''), parts_note),
    completion_notes = coalesce(nullif(trim(p_notes), ''), completion_notes),
    checklist = coalesce(p_checklist, checklist)
  where id = p_ticket returning * into t;
  return t;
end $$;
revoke all on function field_update_ticket(uuid, ticket_status, text, text, jsonb) from public;
grant execute on function field_update_ticket(uuid, ticket_status, text, text, jsonb) to authenticated;

-- =====================================================================
-- Reporting (RPC functions; each checks the caller's role itself)
-- =====================================================================

-- Quote win rate by month. Counts only, no money. Office roles.
create or replace function rpc_win_rate(p_months int default 12)
returns table (month date, won bigint, lost bigint, win_rate numeric)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not is_office() then raise exception 'Not allowed'; end if;
  return query
  select date_trunc('month', coalesce(d.won_at, d.lost_at))::date as month,
         count(*) filter (where d.stage = 'won'),
         count(*) filter (where d.stage = 'lost'),
         round(100.0 * count(*) filter (where d.stage = 'won') / nullif(count(*), 0), 1)
  from deals d
  where d.stage in ('won','lost') and coalesce(d.won_at, d.lost_at) >= date_trunc('month', now()) - make_interval(months => p_months - 1)
  group by 1 order by 1;
end $$;

-- Days from enquiry to BOQ sent, per estimator. Office roles.
create or replace function rpc_estimator_turnaround()
returns table (estimator_id uuid, estimator text, deals_quoted bigint, avg_days numeric)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not is_office() then raise exception 'Not allowed'; end if;
  return query
  select d.owner_id, coalesce(p.full_name, 'Unassigned'), count(*),
         round(avg(extract(epoch from (d.boq_sent_at - d.created_at)) / 86400)::numeric, 1)
  from deals d left join profiles p on p.id = d.owner_id
  where d.boq_sent_at is not null
  group by d.owner_id, p.full_name order by 4;
end $$;

-- Project margin = (contract + approved variations) - recorded costs. Admin only.
create or replace function rpc_project_margin()
returns table (project_id uuid, name text, status project_status, revenue numeric, cost numeric, margin numeric, margin_pct numeric)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  return query
  select pr.id, pr.name, pr.status,
         (pr.contract_value + coalesce(v.a, 0))::numeric,
         coalesce(c.a, 0)::numeric,
         (pr.contract_value + coalesce(v.a, 0) - coalesce(c.a, 0))::numeric,
         round(100.0 * (pr.contract_value + coalesce(v.a, 0) - coalesce(c.a, 0)) / nullif(pr.contract_value + coalesce(v.a, 0), 0), 1)
  from projects pr
  left join (select vv.project_id, sum(vv.amount) a from variations vv where vv.status = 'approved' group by 1) v on v.project_id = pr.id
  left join (select pc.project_id, sum(pc.amount) a from project_costs pc group by 1) c on c.project_id = pr.id
  order by pr.created_at desc;
end $$;

-- Technician SLA: office sees everyone, a technician sees only their own row.
create or replace function rpc_technician_sla(p_days int default 90)
returns table (technician_id uuid, technician text, completed bigint, on_site_on_time bigint, resolved_on_time bigint, resolved_on_time_pct numeric)
language plpgsql stable security definer set search_path = public as
$$
begin
  if app_role() is null then raise exception 'Not allowed'; end if;
  return query
  select t.assigned_to, p.full_name,
         count(*) filter (where t.status = 'completed'),
         count(*) filter (where t.on_site_at is not null and t.on_site_at <= t.response_due),
         count(*) filter (where t.status = 'completed' and t.completed_at <= t.resolve_due),
         round(100.0 * count(*) filter (where t.status = 'completed' and t.completed_at <= t.resolve_due)
               / nullif(count(*) filter (where t.status = 'completed'), 0), 1)
  from maintenance_tickets t join profiles p on p.id = t.assigned_to
  where t.assigned_to is not null
    and t.reported_at >= now() - make_interval(days => p_days)
    and (is_office() or t.assigned_to = auth.uid())
  group by t.assigned_to, p.full_name order by 6 nulls last;
end $$;

-- Open pipeline value by stage (money, so admin and estimator only).
create or replace function rpc_pipeline_summary()
returns table (stage deal_stage, deals bigint, value numeric)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not can_see_costs() then raise exception 'Not allowed'; end if;
  return query
  select d.stage, count(*), coalesce(sum(coalesce(nullif(b.subtotal, 0), d.estimated_value)), 0)::numeric
  from deals d left join boq_totals b on b.deal_id = d.id
  where d.stage not in ('won','lost') group by d.stage order by d.stage;
end $$;

revoke all on function rpc_win_rate(int), rpc_estimator_turnaround(), rpc_project_margin(), rpc_technician_sla(int), rpc_pipeline_summary() from public;
grant execute on function rpc_win_rate(int), rpc_estimator_turnaround(), rpc_project_margin(), rpc_technician_sla(int), rpc_pipeline_summary() to authenticated;

-- =====================================================================
-- Storage buckets (private). Object policies are in rls_policies.sql.
--   site-photos/{property_id}/{ticket_id or "general"}/{file}
--   boq-documents/{deal_id}/{file}
--   floor-plans/{property_id}/{file}
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-photos',   'site-photos',   false, 15728640, array['image/jpeg','image/png','image/webp','image/heic']),
  ('boq-documents', 'boq-documents', false, 26214400, array['application/pdf','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel','text/csv']),
  ('floor-plans',   'floor-plans',   false, 26214400, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- =====================================================================
-- Realtime: dispatchers and estimators see changes without refreshing.
-- Realtime applies RLS, so a technician only receives their own tickets.
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table deals, maintenance_tickets;
  end if;
end $$;
alter table deals replica identity full;
alter table maintenance_tickets replica identity full;

-- =====================================================================
-- Function privileges. Supabase grants EXECUTE to anon by default; take it away.
-- Signed-in users keep the helpers and reports (each checks the caller's role itself).
-- =====================================================================
revoke execute on function
  app_role(), is_admin(), is_office(), is_ops(), can_see_costs(),
  field_owns_ticket(uuid), field_on_property(uuid), safe_uuid(text),
  field_update_ticket(uuid, ticket_status, text, text, jsonb),
  rpc_win_rate(int), rpc_estimator_turnaround(), rpc_project_margin(), rpc_technician_sla(int), rpc_pipeline_summary()
  from public, anon;
grant execute on function
  app_role(), is_admin(), is_office(), is_ops(), can_see_costs(),
  field_owns_ticket(uuid), field_on_property(uuid), safe_uuid(text),
  field_update_ticket(uuid, ticket_status, text, text, jsonb),
  rpc_win_rate(int), rpc_estimator_turnaround(), rpc_project_margin(), rpc_technician_sla(int), rpc_pipeline_summary()
  to authenticated;
revoke execute on function
  handle_new_user(), profiles_guard(), variations_guard(), set_updated_at(),
  deals_track(), deals_log(), deals_to_project(), tickets_set_sla(), tickets_track(), tickets_log()
  from public, anon, authenticated;

-- =====================================================================
-- Table privileges. Newer Supabase projects do not grant these automatically;
-- without them signed-in users cannot read their own profile (login says "not active").
-- Row level security (rls_policies.sql) still decides which rows each role sees.
-- anon gets nothing.
-- =====================================================================
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
