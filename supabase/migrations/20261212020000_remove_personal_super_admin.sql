-- Remove personal testing account from admin_users so only official support admin(s) retain access
DELETE FROM public.admin_users
WHERE lower(email) = lower('jackympoka22@gmail.com');
