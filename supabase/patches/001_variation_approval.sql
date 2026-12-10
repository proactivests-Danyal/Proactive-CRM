-- For databases that already ran an earlier schema.sql: makes variation approval admin-only in the database.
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
drop trigger if exists variations_guard_upd on variations;
drop trigger if exists variations_guard_ins on variations;
create trigger variations_guard_upd before update on variations for each row execute function variations_guard();
create trigger variations_guard_ins before insert on variations for each row execute function variations_guard();
