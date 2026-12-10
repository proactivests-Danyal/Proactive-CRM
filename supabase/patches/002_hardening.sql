-- For a database that ran schema.sql before the hardening was added. Already applied to the live project.
alter function safe_uuid(text)   set search_path = public;
alter function set_updated_at()  set search_path = public;
alter function deals_track()     set search_path = public;
alter function tickets_set_sla() set search_path = public;
alter function tickets_track()   set search_path = public;
alter extension btree_gist set schema extensions;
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
