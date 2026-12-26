-- =============================================================================
-- منصة إدارة الورش والمؤسسات — الصلاحيات الديناميكية + طرق الدفع والإيصالات
-- Migration: 20261226000004_permissions_and_payments_schema
--
-- 1) كتالوج الصلاحيات (permissions) + صلاحيات الأدوار (role_permissions)
--    مع حماية خاصة تمنع تعطيل/حذف صلاحية إدارة الصلاحيات عن دور الإدارة.
-- 2) أعمدة الدفعات: طريقة الدفع (method) ومسار إيصال الدفع (receipt_path)
--    مع قيود التحقق، وحاوية تخزين خاصة payment-receipts.
-- ملاحظة: سياسات RLS الخاصة بالجداول الجديدة تُنشأ في الترحيل 0005.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) كتالوج الصلاحيات
-- -----------------------------------------------------------------------------
create table if not exists public.permissions (
  key         text primary key check (length(btrim(key)) between 1 and 80),
  label       text not null check (length(btrim(label)) between 1 and 160),
  description text,
  category    text not null default 'general',
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2) صلاحيات الأدوار (مصفوفة دور × صلاحية)
-- -----------------------------------------------------------------------------
create table if not exists public.role_permissions (
  role            text not null
                  check (role in ('sales', 'technician', 'supervisor', 'admin')),
  permission_key  text not null references public.permissions(key) on delete cascade,
  allowed         boolean not null default false,
  updated_at      timestamptz not null default now(),
  primary key (role, permission_key)
);

create index if not exists role_permissions_permission_idx
  on public.role_permissions (permission_key);

-- تحديث updated_at تلقائياً عند تعديل الصلاحيات
drop trigger if exists role_permissions_set_updated_at on public.role_permissions;
create trigger role_permissions_set_updated_at
  before update on public.role_permissions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- حماية (admin, permissions.manage): تمنع الإغلاق الذاتي للنظام
-- لا يمكن تعطيل الصلاحية لدور الإدارة، ولا حذف صفّها، ولا تغيير دوره/صلاحيتها.
-- (تُطبَّق على جميع الأدوار بما فيها service_role؛ للتعديل يُعدَّل الترحيل.)
-- -----------------------------------------------------------------------------
create or replace function public.protect_admin_permissions_manage()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'admin' and old.permission_key = 'permissions.manage' then
      raise exception 'لا يمكن حذف صلاحية إدارة الصلاحيات عن دور الإدارة'
        using errcode = '42501';
    end if;
    return old;
  end if;

  if new.role = 'admin' and new.permission_key = 'permissions.manage' then
    if tg_op = 'UPDATE'
       and (old.role is distinct from new.role
            or old.permission_key is distinct from new.permission_key) then
      raise exception 'لا يمكن تغيير صلاحية إدارة الصلاحيات عن دور الإدارة'
        using errcode = '42501';
    end if;

    if new.allowed is not true then
      raise exception 'لا يمكن تعطيل صلاحية إدارة الصلاحيات عن دور الإدارة'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists role_permissions_protect_admin on public.role_permissions;
create trigger role_permissions_protect_admin
  before insert or update or delete on public.role_permissions
  for each row execute function public.protect_admin_permissions_manage();

-- -----------------------------------------------------------------------------
-- 3) زرع كتالوج الصلاحيات (21 صلاحية)
-- -----------------------------------------------------------------------------
insert into public.permissions (key, label, description, category, sort_order)
values
  ('jobs.create', 'إنشاء طلبات جديدة', 'إنشاء طلب جديد وتسجيل بيانات العميل والمقاسات الأولية ورفع صور الموقع.', 'jobs', 10),
  ('jobs.view_own', 'عرض الطلبات الخاصة', 'رؤية الطلبات التي أنشأها المستخدم أو التي أُسندت إليه.', 'jobs', 20),
  ('jobs.view_all', 'عرض جميع الطلبات', 'رؤية جميع طلبات المؤسسة بغض النظر عن منشئها أو الفني المسند إليها.', 'jobs', 30),
  ('jobs.edit', 'تعديل بيانات الطلب', 'تعديل بيانات العميل ونوع العمل والمقاسات الأولية والميزانية والملاحظات وتاريخ التسليم.', 'jobs', 40),
  ('jobs.price', 'تسعير الطلبات واعتماد السعر', 'إدخال السعر المعتمد للطلب أو تعديله واعتماد عرض السعر.', 'jobs', 50),
  ('jobs.reject', 'رفض عروض الأسعار', 'رفض الطلبات الجديدة أو الطلبات قيد التسعير.', 'jobs', 60),
  ('jobs.setup', 'اعتماد المقاسات وإسناد الفني', 'اعتماد المقاسات النهائية وإسناد الطلب لفني وبدء التنفيذ.', 'jobs', 70),
  ('jobs.request_closure', 'طلب إغلاق الطلب', 'إرسال طلب الإغلاق بعد رفع صور «قبل» و«بعد».', 'jobs', 80),
  ('jobs.approve_closure', 'اعتماد إغلاق الطلب', 'اعتماد إغلاق الطلب أو رفضه وإعادته إلى التنفيذ.', 'jobs', 90),
  ('stages.manage', 'إدارة مراحل التنفيذ', 'إضافة مراحل التنفيذ وتحديث حالتها وملاحظاتها.', 'field', 100),
  ('materials.manage', 'تسجيل صرف الخامات', 'إضافة بنود الخامات المصروفة (المقدر والفعلي والتكلفة) وحذفها.', 'field', 110),
  ('photos.upload', 'رفع صور قبل وبعد التنفيذ', 'رفع صور التنفيذ الميداني وحذفها أثناء تنفيذ الطلب.', 'field', 120),
  ('photos.site', 'رفع صور الموقع', 'رفع صور موقع العمل عند إنشاء الطلب أو بعده.', 'field', 130),
  ('finance.view', 'عرض المالية والدفعات', 'رؤية الأسعار المعتمدة والدفعات والمستحقات وإيصالات الدفع.', 'finance', 140),
  ('finance.record_payment', 'تسجيل الدفعات', 'تسجيل دفعات العملاء وإرفاق صورة إثبات الإيصال.', 'finance', 150),
  ('work_types.manage', 'إدارة أنواع الأعمال', 'إضافة أنواع الأعمال وتعديلها وتفعيلها أو تعطيلها أو حذفها.', 'admin', 160),
  ('settings.manage', 'إدارة إعدادات المؤسسة', 'تعديل بيانات المؤسسة واسمها وشعارها.', 'admin', 170),
  ('users.manage', 'إدارة المستخدمين والأدوار', 'إنشاء المستخدمين وتعديل بياناتهم وأدوارهم.', 'admin', 180),
  ('permissions.manage', 'إدارة الصلاحيات', 'منح أو منع أي صلاحية لأي دور. تبقى هذه الصلاحية مفعّلة دائماً لدور الإدارة.', 'admin', 190),
  ('reports.view', 'عرض التقارير والهدر', 'الوصول إلى تقارير استهلاك الخامات والهدر والملخصات.', 'admin', 200),
  ('audit.view', 'عرض سجل التدقيق', 'الاطلاع على سجل الأحداث والتغييرات على الطلبات.', 'admin', 210)
on conflict (key) do update
  set label = excluded.label,
      description = excluded.description,
      category = excluded.category,
      sort_order = excluded.sort_order;

-- -----------------------------------------------------------------------------
-- 4) الصلاحيات الافتراضية للأدوار
--    (ON CONFLICT DO NOTHING حتى لا تُستبدل تخصيصات المدير عند إعادة التطبيق)
-- -----------------------------------------------------------------------------
insert into public.role_permissions (role, permission_key, allowed)
select v.role, v.permission_key, true
from (values
  -- المندوب
  ('sales', 'jobs.create'),
  ('sales', 'jobs.view_own'),
  ('sales', 'photos.site'),
  ('sales', 'finance.view'),
  ('sales', 'audit.view'),
  -- الفني
  ('technician', 'jobs.view_own'),
  ('technician', 'jobs.request_closure'),
  ('technician', 'stages.manage'),
  ('technician', 'materials.manage'),
  ('technician', 'photos.upload'),
  ('technician', 'audit.view'),
  -- المشرف
  ('supervisor', 'jobs.view_all'),
  ('supervisor', 'jobs.setup'),
  ('supervisor', 'jobs.approve_closure'),
  ('supervisor', 'stages.manage'),
  ('supervisor', 'photos.upload'),
  ('supervisor', 'finance.view'),
  ('supervisor', 'audit.view'),
  -- الإدارة (كل الصلاحيات)
  ('admin', 'jobs.create'),
  ('admin', 'jobs.view_own'),
  ('admin', 'jobs.view_all'),
  ('admin', 'jobs.edit'),
  ('admin', 'jobs.price'),
  ('admin', 'jobs.reject'),
  ('admin', 'jobs.setup'),
  ('admin', 'jobs.request_closure'),
  ('admin', 'jobs.approve_closure'),
  ('admin', 'stages.manage'),
  ('admin', 'materials.manage'),
  ('admin', 'photos.upload'),
  ('admin', 'photos.site'),
  ('admin', 'finance.view'),
  ('admin', 'finance.record_payment'),
  ('admin', 'work_types.manage'),
  ('admin', 'settings.manage'),
  ('admin', 'users.manage'),
  ('admin', 'permissions.manage'),
  ('admin', 'reports.view'),
  ('admin', 'audit.view')
) as v(role, permission_key)
on conflict (role, permission_key) do nothing;

-- ضمان وجود جميع الصلاحيات لدور الإدارة (لو أُضيفت صلاحيات جديدة لاحقاً)
insert into public.role_permissions (role, permission_key, allowed)
select 'admin', p.key, true
from public.permissions p
on conflict (role, permission_key) do nothing;

-- -----------------------------------------------------------------------------
-- 5) تفعيل RLS + الصلاحيات على الجداول الجديدة (السياسات في 0005)
-- -----------------------------------------------------------------------------
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;

grant select on public.permissions to authenticated;
grant select, insert, update, delete on public.role_permissions to authenticated;
grant all on public.permissions to service_role;
grant all on public.role_permissions to service_role;

-- -----------------------------------------------------------------------------
-- 6) الدفعات: طريقة الدفع + إيصال الدفع
-- -----------------------------------------------------------------------------
alter table public.payments add column if not exists method text not null default 'cash';
alter table public.payments add column if not exists receipt_path text;

alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments
  add constraint payments_method_check check (method in ('cash', 'card', 'transfer'));

-- إيصال الدفع إلزامي للشبكة والتحويل البنكي، واختياري للكاش
alter table public.payments drop constraint if exists payments_receipt_required_check;
alter table public.payments
  add constraint payments_receipt_required_check
  check (method = 'cash' or (receipt_path is not null and length(btrim(receipt_path)) > 0));

-- يجب أن يكون مسار الإيصال داخل مجلد الطلب نفسه: {job_id}/{file}
alter table public.payments drop constraint if exists payments_receipt_path_check;
alter table public.payments
  add constraint payments_receipt_path_check
  check (receipt_path is null or split_part(receipt_path, '/', 1) = job_id::text);

create index if not exists payments_method_idx on public.payments (method);

-- -----------------------------------------------------------------------------
-- 7) حاوية التخزين الخاصة بإيصالات الدفع (5 م.ب، صور فقط)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
