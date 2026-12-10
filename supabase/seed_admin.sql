-- =====================================================================
-- Master admin setup. Do the dashboard steps first (see SETUP.md, step 4).
--
-- 1. Authentication > Sign In / Providers: turn OFF "Allow new users to sign up".
--    Under Email, turn OFF "Confirm email".
-- 2. Authentication > Users > Add user > Create new user:
--    email admin@yourcompany.com, a strong password, tick "Auto Confirm User".
--    Because the system is empty, the profile trigger makes this first user an admin.
-- 3. Run this to confirm (or to promote an existing user), replacing the email:
-- =====================================================================
update public.profiles
   set role = 'admin', full_name = 'Master Admin', active = true
 where id = (select id from auth.users where email = 'admin@yourcompany.com');

select p.id, u.email, p.role, p.active from public.profiles p join auth.users u on u.id = p.id;

-- Later staff: use the in-app Staff page (Admin > Staff), or create them in the dashboard and run, e.g.:
-- update public.profiles set role = 'estimator' where id = (select id from auth.users where email = 'sara@yourcompany.com');
