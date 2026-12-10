-- =====================================================================
-- Row Level Security. Run after schema.sql.
--
-- Who can do what
--   admin            everything, including money, costs, margins, staff.
--   estimator        clients, properties, deals, BOQ (selling AND cost). Read-only on projects.
--   project_manager  projects, milestones, variations, project costs, AMCs, tickets, dispatch.
--                    Sees BOQ selling prices but NOT item costs. No deal edits.
--   technician       only their own assigned tickets, the property of those tickets,
--                    and photos for those tickets. No clients, deals, BOQ, projects, money.
-- Technicians change tickets only through the field_update_ticket() function.
-- =====================================================================

alter table profiles            enable row level security;
alter table clients             enable row level security;
alter table properties          enable row level security;
alter table property_parties    enable row level security;
alter table deals               enable row level security;
alter table boq_items           enable row level security;
alter table boq_item_costs      enable row level security;
alter table projects            enable row level security;
alter table project_milestones  enable row level security;
alter table variations          enable row level security;
alter table project_costs       enable row level security;
alter table amc_contracts       enable row level security;
alter table amc_properties      enable row level security;
alter table maintenance_tickets enable row level security;
alter table media               enable row level security;
alter table activity_logs       enable row level security;

-- ---------- profiles ----------
create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or is_office());
create policy profiles_update_self on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());          -- role/active guarded by trigger
create policy profiles_update_admin on profiles for update to authenticated
  using (is_admin()) with check (is_admin());
-- No insert or delete policy: profiles are created by the auth trigger and removed with the auth user.

-- ---------- clients ----------
create policy clients_select on clients for select to authenticated using (is_office());
create policy clients_insert on clients for insert to authenticated with check (is_office());
create policy clients_update on clients for update to authenticated using (is_office()) with check (is_office());
create policy clients_delete on clients for delete to authenticated using (is_admin());

-- ---------- properties ----------
create policy properties_select on properties for select to authenticated
  using (is_office() or field_on_property(id));
create policy properties_insert on properties for insert to authenticated with check (is_office());
create policy properties_update on properties for update to authenticated using (is_office()) with check (is_office());
create policy properties_delete on properties for delete to authenticated using (is_admin());

create policy parties_select on property_parties for select to authenticated using (is_office());
create policy parties_insert on property_parties for insert to authenticated with check (is_office());
create policy parties_update on property_parties for update to authenticated using (is_office()) with check (is_office());
create policy parties_delete on property_parties for delete to authenticated using (is_admin());

-- ---------- deals ----------
create policy deals_select on deals for select to authenticated using (is_office());
create policy deals_insert on deals for insert to authenticated with check (app_role() in ('admin','estimator'));
create policy deals_update on deals for update to authenticated
  using (app_role() in ('admin','estimator')) with check (app_role() in ('admin','estimator'));
create policy deals_delete on deals for delete to authenticated using (is_admin());

-- ---------- BOQ: selling side vs cost side ----------
create policy boq_select on boq_items for select to authenticated using (is_office());
create policy boq_insert on boq_items for insert to authenticated with check (app_role() in ('admin','estimator'));
create policy boq_update on boq_items for update to authenticated
  using (app_role() in ('admin','estimator')) with check (app_role() in ('admin','estimator'));
create policy boq_delete on boq_items for delete to authenticated using (app_role() in ('admin','estimator'));

create policy boq_cost_select on boq_item_costs for select to authenticated using (can_see_costs());
create policy boq_cost_insert on boq_item_costs for insert to authenticated with check (can_see_costs());
create policy boq_cost_update on boq_item_costs for update to authenticated using (can_see_costs()) with check (can_see_costs());
create policy boq_cost_delete on boq_item_costs for delete to authenticated using (can_see_costs());

-- ---------- projects and money around them ----------
create policy projects_select on projects for select to authenticated using (is_office());
create policy projects_insert on projects for insert to authenticated with check (is_admin());   -- normally created by the won-deal trigger
create policy projects_update on projects for update to authenticated using (is_ops()) with check (is_ops());
create policy projects_delete on projects for delete to authenticated using (is_admin());

create policy milestones_select on project_milestones for select to authenticated using (is_office());
create policy milestones_write  on project_milestones for all to authenticated using (is_ops()) with check (is_ops());

create policy variations_select on variations for select to authenticated using (is_office());
create policy variations_write  on variations for all to authenticated using (is_ops()) with check (is_ops());

create policy pcosts_select on project_costs for select to authenticated using (is_ops());
create policy pcosts_write  on project_costs for all to authenticated using (is_ops()) with check (is_ops());

-- ---------- AMC ----------
create policy amc_select on amc_contracts for select to authenticated using (is_office());
create policy amc_write  on amc_contracts for all to authenticated using (is_ops()) with check (is_ops());
create policy amcp_select on amc_properties for select to authenticated using (is_office());
create policy amcp_write  on amc_properties for all to authenticated using (is_ops()) with check (is_ops());

-- ---------- maintenance tickets ----------
create policy tickets_select on maintenance_tickets for select to authenticated
  using (is_office() or assigned_to = auth.uid());
create policy tickets_insert on maintenance_tickets for insert to authenticated with check (is_ops());
create policy tickets_update on maintenance_tickets for update to authenticated using (is_ops()) with check (is_ops());
create policy tickets_delete on maintenance_tickets for delete to authenticated using (is_admin());
-- Technicians have no update policy on purpose: they use field_update_ticket().

-- ---------- media index ----------
create policy media_select on media for select to authenticated
  using (is_office() or (ticket_id is not null and field_owns_ticket(ticket_id)));
create policy media_insert on media for insert to authenticated
  with check (uploaded_by = auth.uid() and (is_office() or (ticket_id is not null and field_owns_ticket(ticket_id))));
create policy media_delete on media for delete to authenticated
  using (is_admin() or uploaded_by = auth.uid());

-- ---------- timeline ----------
create policy activity_select on activity_logs for select to authenticated
  using (is_office() or (ticket_id is not null and field_owns_ticket(ticket_id)));
create policy activity_insert on activity_logs for insert to authenticated
  with check (actor_id = auth.uid() and (is_office() or (ticket_id is not null and field_owns_ticket(ticket_id))));

-- =====================================================================
-- Storage object policies (buckets are private; the browser uses signed URLs)
-- First folder is the property or deal id; second folder (site-photos) is the ticket id.
-- =====================================================================
create policy "site photos read" on storage.objects for select to authenticated
  using (bucket_id = 'site-photos' and (is_office() or field_owns_ticket(safe_uuid((storage.foldername(name))[2]))));
create policy "site photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-photos' and (is_office() or field_owns_ticket(safe_uuid((storage.foldername(name))[2]))));
create policy "site photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'site-photos' and (is_admin() or owner = auth.uid()));

create policy "boq docs read" on storage.objects for select to authenticated
  using (bucket_id = 'boq-documents' and is_office());
create policy "boq docs write" on storage.objects for insert to authenticated
  with check (bucket_id = 'boq-documents' and app_role() in ('admin','estimator'));
create policy "boq docs update" on storage.objects for update to authenticated
  using (bucket_id = 'boq-documents' and app_role() in ('admin','estimator'));
create policy "boq docs delete" on storage.objects for delete to authenticated
  using (bucket_id = 'boq-documents' and app_role() in ('admin','estimator'));

create policy "floor plans read" on storage.objects for select to authenticated
  using (bucket_id = 'floor-plans' and (is_office() or field_on_property(safe_uuid((storage.foldername(name))[1]))));
create policy "floor plans write" on storage.objects for insert to authenticated
  with check (bucket_id = 'floor-plans' and is_office());
create policy "floor plans update" on storage.objects for update to authenticated
  using (bucket_id = 'floor-plans' and is_office());
create policy "floor plans delete" on storage.objects for delete to authenticated
  using (bucket_id = 'floor-plans' and is_admin());
