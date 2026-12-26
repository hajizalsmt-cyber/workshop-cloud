-- =============================================================================
-- منصة إدارة الورش والمؤسسات — إصلاحات بعد اختبار E2E
-- Migration: 20261226000006_fix_permission_helpers_and_protection
--
-- 1) can_view_job: تحويلها من STABLE إلى VOLATILE حتى ترى الصفوف المُدرجة
--    حديثاً داخل INSERT ... RETURNING (سياسة SELECT في جدول jobs)، وإلا فشل
--    إنشاء الطلب عبر PostgREST بـ «new row violates row-level security policy».
-- 2) protect_admin_permissions_manage: حماية الصف (admin, permissions.manage)
--    أيضاً عند تغيير عمودي role أو permission_key في UPDATE (كانت الحماية
--    تتحقق فقط من الصف الجديد، فيمكن نقل الصف المحمي إلى دور آخر وحذف
--    صلاحية الإدارة من دور الإدارة). تبقى الحماية مطبَّقة حتى مع service_role.
-- =============================================================================

create or replace function public.can_view_job(p_job_id uuid)
returns boolean
language sql
volatile
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.jobs j
    where j.id = p_job_id
      and (
        public.has_permission('jobs.view_all')
        or (
          j.created_by = auth.uid()
          and (public.has_permission('jobs.view_own') or public.has_permission('jobs.create'))
        )
        or (
          j.assigned_technician_id = auth.uid()
          and public.has_permission('jobs.view_own')
        )
      )
  );
$$;

grant execute on function public.can_view_job(uuid) to authenticated, service_role;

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

  -- لا يمكن تحويل الصف المحمي (admin, permissions.manage) إلى دور أو صلاحية أخرى
  if tg_op = 'UPDATE'
     and old.role = 'admin'
     and old.permission_key = 'permissions.manage'
     and (new.role is distinct from old.role
          or new.permission_key is distinct from old.permission_key) then
    raise exception 'لا يمكن تغيير صلاحية إدارة الصلاحيات عن دور الإدارة'
      using errcode = '42501';
  end if;

  -- أي صف يكون (admin, permissions.manage) يجب أن يبقى مفعّلاً
  if new.role = 'admin' and new.permission_key = 'permissions.manage' then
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
