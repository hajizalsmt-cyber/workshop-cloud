-- =============================================================================
-- بيانات تجريبية: أربعة مستخدمين فقط (مندوب، فني، مشرف، إدارة)
-- كلمة المرور الموحدة: Workshop@12345
-- ملاحظة: organization_settings و work_types تبقى فارغة تماماً لتُدخل من الواجهة.
-- شغّل هذا الملف بعد تطبيق الـ migrations (عبر SQL Editor أو supabase db reset).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- 1) مستخدمو Supabase Auth (بريد مؤكد وكلمات مرور مشفرة بـ bcrypt)
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111111',
    'authenticated', 'authenticated', 'sales@example.com',
    extensions.crypt('Workshop@12345', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"مندوب المبيعات"}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated', 'authenticated', 'technician@example.com',
    extensions.crypt('Workshop@12345', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"فني التنفيذ"}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '33333333-3333-4333-8333-333333333333',
    'authenticated', 'authenticated', 'supervisor@example.com',
    extensions.crypt('Workshop@12345', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"مشرف العمليات"}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '44444444-4444-4444-8444-444444444444',
    'authenticated', 'authenticated', 'admin@example.com',
    extensions.crypt('Workshop@12345', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"مدير النظام"}'::jsonb,
    now(), now(), '', '', '', ''
  )
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2) هويات البريد الإلكتروني (مطلوبة لتسجيل الدخول بالبريد وكلمة المرور)
-- -----------------------------------------------------------------------------
insert into auth.identities (
  id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(),
  u.id,
  jsonb_build_object(
    'sub', u.id::text,
    'email', u.email,
    'email_verified', true,
    'phone_verified', false
  ),
  'email',
  u.id::text,
  now(), now(), now()
from auth.users u
where u.id in (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444'
)
on conflict (provider_id, provider) do nothing;

-- -----------------------------------------------------------------------------
-- 3) ضبط الأدوار والأسماء في profiles (المشغّل on_auth_user_created ينشئها تلقائياً)
-- -----------------------------------------------------------------------------
update public.profiles p
set full_name = v.full_name,
    role = v.role,
    phone = null
from (
  values
    ('11111111-1111-4111-8111-111111111111'::uuid, 'مندوب المبيعات', 'sales'),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'فني التنفيذ', 'technician'),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'مشرف العمليات', 'supervisor'),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'مدير النظام', 'admin')
) as v(id, full_name, role)
where p.id = v.id;
