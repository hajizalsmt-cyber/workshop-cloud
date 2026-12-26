-- =============================================================================
-- منصة إدارة الورش والمؤسسات — الأمان (RLS) + التخزين + دوال سير العمل
-- Migration: 20261226000002_rls
-- =============================================================================

-- -----------------------------------------------------------------------------
-- دوال مساعدة (SECURITY DEFINER) — تُستخدم داخل سياسات RLS بدون تكرار/تعارض
-- -----------------------------------------------------------------------------
create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_sales()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'sales' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_technician()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'technician' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_supervisor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'supervisor' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_supervisor_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role in ('supervisor', 'admin') from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_assigned_technician(p_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j
    where j.id = p_job_id
      and j.assigned_technician_id = auth.uid()
  );
$$;

-- هل يستطيع المستخدم الحالي رؤية الطلب؟
create or replace function public.can_view_job(p_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.jobs j
    join public.profiles p on p.id = auth.uid()
    where j.id = p_job_id
      and (
        p.role in ('admin', 'supervisor')
        or (p.role = 'sales' and j.created_by = p.id)
        or (p.role = 'technician' and j.assigned_technician_id = p.id)
      )
  );
$$;

-- هل الفني الحالي مُسند للطلب والطلب قابل للتعديل الميداني؟
create or replace function public.can_technician_edit_job(p_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.jobs j
    join public.profiles p on p.id = auth.uid()
    where j.id = p_job_id
      and p.role = 'technician'
      and j.assigned_technician_id = p.id
      and j.status in ('in_workshop', 'ready_install')
  );
$$;

-- استخراج معرف الطلب من مسار التخزين: {job_id}/{photo_type}/{file}
create or replace function public.storage_job_id(p_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception
  when others then
    return null;
end;
$$;

create or replace function public.storage_folder(p_name text, p_level integer)
returns text
language sql
immutable
as $$
  select (storage.foldername(p_name))[p_level];
$$;

-- صلاحية رفع صورة للطلب حسب الدور ونوع المجلد
create or replace function public.can_upload_job_photo(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_job_id uuid;
  v_folder text;
  v_role   text;
begin
  v_job_id := public.storage_job_id(p_name);
  if v_job_id is null then
    return false;
  end if;

  v_folder := public.storage_folder(p_name, 2);
  select role into v_role from public.profiles where id = auth.uid();

  if v_role = 'admin' then
    return true;
  elsif v_role = 'supervisor' then
    return public.can_view_job(v_job_id);
  elsif v_role = 'sales' then
    return v_folder = 'site' and public.can_view_job(v_job_id);
  elsif v_role = 'technician' then
    return v_folder in ('before', 'after') and public.can_technician_edit_job(v_job_id);
  end if;

  return false;
end;
$$;

-- -----------------------------------------------------------------------------
-- حماية حقول الطلب من التعديل المباشر بواسطة المشرف
-- المشرف يعدّل فقط: المقاسات النهائية، الفني المُسند، الحالة.
-- -----------------------------------------------------------------------------
-- ملاحظة أمنية مهمة: الدالة SECURITY INVOKER (الافتراضي) وليست SECURITY DEFINER؛
-- لأن `current_user` داخل دالة SECURITY DEFINER يصبح مالك الدالة (postgres) فلا يمكن
-- تمييز المستخدم الحقيقي. مع INVOKER يبقى current_user = 'authenticated' عند التعديل
-- المباشر (فتُطبَّق القيود)، ويساوي مالك الدالة عند الاستدعاء من RPC الإداري أو service_role.
create or replace function public.guard_job_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- استدعاءات service_role أو الدوال الإدارية (RPC) لا تخضع لتقييد الحقول
  if current_user not in ('authenticated', 'anon') or auth.uid() is null then
    return new;
  end if;

  -- شرط إلزامي: لا طلب إغلاق أو اعتماد إغلاق بدون صور "قبل" و"بعد"
  if new.status in ('ready_install', 'completed') and old.status is distinct from new.status then
    if not exists (select 1 from public.job_photos where job_id = old.id and photo_type = 'before')
       or not exists (select 1 from public.job_photos where job_id = old.id and photo_type = 'after') then
      raise exception 'لا يمكن طلب الإغلاق أو اعتماده قبل رفع صورتي "قبل" و"بعد" على الأقل'
        using errcode = '23514';
    end if;
  end if;

  if public.is_admin() then
    return new;
  end if;

  if public.is_supervisor() then
    if new.id is distinct from old.id
       or new.job_code is distinct from old.job_code
       or new.customer_name is distinct from old.customer_name
       or new.customer_phone is distinct from old.customer_phone
       or new.work_type_id is distinct from old.work_type_id
       or new.initial_dimensions is distinct from old.initial_dimensions
       or new.budget is distinct from old.budget
       or new.agreed_price is distinct from old.agreed_price
       or new.created_by is distinct from old.created_by
       or new.notes is distinct from old.notes
       or new.due_date is distinct from old.due_date
       or new.created_at is distinct from old.created_at then
      raise exception 'ليس من صلاحية المشرف تعديل هذا الحقل'
        using errcode = '42501';
    end if;

    -- الانتقال إلى التنفيذ يتطلب اعتماد المقاسات النهائية وإسناد فني
    if new.status = 'in_workshop' and old.status is distinct from 'in_workshop' then
      if new.final_dimensions is null or length(btrim(new.final_dimensions)) = 0 then
        raise exception 'يجب اعتماد المقاسات النهائية قبل بدء التنفيذ' using errcode = '23514';
      end if;
      if new.assigned_technician_id is null then
        raise exception 'يجب إسناد الطلب إلى فني قبل بدء التنفيذ' using errcode = '23514';
      end if;
    end if;

    return new;
  end if;

  raise exception 'ليس لديك صلاحية لتعديل الطلب' using errcode = '42501';
end;
$$;

drop trigger if exists jobs_guard_update on public.jobs;
create trigger jobs_guard_update
  before update on public.jobs
  for each row execute function public.guard_job_update();

-- -----------------------------------------------------------------------------
-- طلب إغلاق الطلب من الفني (التحقق من الصور شرط إلزامي على مستوى قاعدة البيانات)
-- -----------------------------------------------------------------------------
create or replace function public.request_job_closure(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs%rowtype;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found then
    raise exception 'الطلب غير موجود' using errcode = 'P0002';
  end if;

  if not (
    public.is_admin()
    or (public.is_technician() and v_job.assigned_technician_id = auth.uid())
  ) then
    raise exception 'غير مصرح لك بطلب إغلاق هذا الطلب' using errcode = '42501';
  end if;

  if v_job.status = 'ready_install' then
    return; -- الطلب مُقدَّم مسباً
  end if;

  if v_job.status <> 'in_workshop' then
    raise exception 'لا يمكن طلب الإغلاق في الحالة الحالية للطلب' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.job_photos where job_id = p_job_id and photo_type = 'before') then
    raise exception 'يجب رفع صورة "قبل" واحدة على الأقل قبل طلب الإغلاق' using errcode = '23514';
  end if;

  if not exists (select 1 from public.job_photos where job_id = p_job_id and photo_type = 'after') then
    raise exception 'يجب رفع صورة "بعد" واحدة على الأقل قبل طلب الإغلاق' using errcode = '23514';
  end if;

  update public.jobs
     set status = 'ready_install', updated_at = now()
   where id = p_job_id;
end;
$$;

revoke all on function public.request_job_closure(uuid) from public;
grant execute on function public.request_job_closure(uuid) to authenticated, service_role;

-- =============================================================================
-- تفعيل Row Level Security
-- =============================================================================
alter table public.organization_settings enable row level security;
alter table public.work_types enable row level security;
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.job_stages enable row level security;
alter table public.materials_usage enable row level security;
alter table public.job_photos enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;

-- -----------------------------------------------------------------------------
-- organization_settings: قراءة عامة للترويسة، وإدارة كاملة للمدير فقط
-- -----------------------------------------------------------------------------
create policy "organization_settings_public_read"
  on public.organization_settings for select
  to anon, authenticated
  using (true);

create policy "organization_settings_admin_all"
  on public.organization_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- work_types: قراءة الأنواع النشطة للمستخدمين، والمدير يرى/يدير الكل
-- -----------------------------------------------------------------------------
create policy "work_types_read_active_or_admin"
  on public.work_types for select
  to authenticated
  using (
    is_active
    or public.is_admin()
    or exists (
      select 1 from public.jobs j
      where j.work_type_id = work_types.id
        and public.can_view_job(j.id)
    )
  );

create policy "work_types_admin_all"
  on public.work_types for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- profiles: دليل الفريق للمستخدمين، والتعديل للمدير فقط (الإدارة والأدوار)
-- -----------------------------------------------------------------------------
create policy "profiles_read_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- jobs
-- -----------------------------------------------------------------------------
create policy "jobs_select_by_role"
  on public.jobs for select
  to authenticated
  using (
    public.is_supervisor_or_admin()
    or (public.is_sales() and created_by = auth.uid())
    or (public.is_technician() and assigned_technician_id = auth.uid())
  );

-- المندوب ينشئ طلباً جديداً باسمه فقط
create policy "jobs_insert_sales"
  on public.jobs for insert
  to authenticated
  with check (
    public.is_sales()
    and created_by = auth.uid()
    and status in ('new', 'pricing')
  );

-- المشرف يحدّث الطلبات (الحقول المسموحة محمية بواسطة guard_job_update)
create policy "jobs_update_supervisor"
  on public.jobs for update
  to authenticated
  using (public.is_supervisor())
  with check (public.is_supervisor());

-- المدير: صلاحية كاملة
create policy "jobs_admin_all"
  on public.jobs for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- job_stages
-- -----------------------------------------------------------------------------
create policy "job_stages_select_by_job_access"
  on public.job_stages for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "job_stages_insert_technician"
  on public.job_stages for insert
  to authenticated
  with check (public.can_technician_edit_job(job_id) and updated_by = auth.uid());

create policy "job_stages_update_technician"
  on public.job_stages for update
  to authenticated
  using (public.can_technician_edit_job(job_id))
  with check (public.can_technician_edit_job(job_id));

create policy "job_stages_insert_supervisor"
  on public.job_stages for insert
  to authenticated
  with check (public.is_supervisor_or_admin() and public.can_view_job(job_id) and updated_by = auth.uid());

create policy "job_stages_update_supervisor"
  on public.job_stages for update
  to authenticated
  using (public.is_supervisor_or_admin())
  with check (public.is_supervisor_or_admin());

create policy "job_stages_admin_all"
  on public.job_stages for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- materials_usage
-- -----------------------------------------------------------------------------
create policy "materials_usage_select_by_job_access"
  on public.materials_usage for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "materials_usage_insert_technician"
  on public.materials_usage for insert
  to authenticated
  with check (public.can_technician_edit_job(job_id) and recorded_by = auth.uid());

create policy "materials_usage_update_technician"
  on public.materials_usage for update
  to authenticated
  using (public.can_technician_edit_job(job_id))
  with check (public.can_technician_edit_job(job_id));

create policy "materials_usage_delete_technician"
  on public.materials_usage for delete
  to authenticated
  using (public.can_technician_edit_job(job_id));

create policy "materials_usage_admin_all"
  on public.materials_usage for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- job_photos
-- -----------------------------------------------------------------------------
create policy "job_photos_select_by_job_access"
  on public.job_photos for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "job_photos_insert_sales_site"
  on public.job_photos for insert
  to authenticated
  with check (
    public.is_sales()
    and public.can_view_job(job_id)
    and photo_type = 'site'
    and uploaded_by = auth.uid()
  );

create policy "job_photos_insert_technician_before_after"
  on public.job_photos for insert
  to authenticated
  with check (
    public.can_technician_edit_job(job_id)
    and photo_type in ('before', 'after')
    and uploaded_by = auth.uid()
  );

create policy "job_photos_insert_supervisor"
  on public.job_photos for insert
  to authenticated
  with check (
    public.is_supervisor_or_admin()
    and public.can_view_job(job_id)
    and uploaded_by = auth.uid()
  );

create policy "job_photos_admin_all"
  on public.job_photos for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- payments: القراءة لمن يرى الطلب، والكتابة للمدير فقط
-- -----------------------------------------------------------------------------
create policy "payments_select_by_job_access"
  on public.payments for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "payments_admin_all"
  on public.payments for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- audit_logs: سجل غير قابل للتعديل من المستخدمين، والمدير له الصلاحية الكاملة
-- -----------------------------------------------------------------------------
create policy "audit_logs_select_by_job_access"
  on public.audit_logs for select
  to authenticated
  using (job_id is not null and public.can_view_job(job_id));

create policy "audit_logs_insert_supervisor_job_note"
  on public.audit_logs for insert
  to authenticated
  with check (
    public.is_supervisor_or_admin()
    and actor_id = auth.uid()
    and job_id is not null
    and public.can_view_job(job_id)
  );

create policy "audit_logs_admin_all"
  on public.audit_logs for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- =============================================================================
-- الصلاحيات على المخطط
-- =============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant select on public.organization_settings to anon;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function public.request_job_closure(uuid) to authenticated, service_role;

-- =============================================================================
-- Supabase Storage: حاويتا الصور والشعار
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('job-photos', 'job-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('org-assets', 'org-assets', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- job-photos: قراءة ورفع حسب صلاحية الطلب والمسار
create policy "storage_job_photos_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'job-photos'
    and public.can_view_job(public.storage_job_id(name))
  );

create policy "storage_job_photos_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'job-photos'
    and public.can_upload_job_photo(name)
  );

create policy "storage_job_photos_delete_admin"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'job-photos' and public.is_admin());

-- org-assets: قراءة عامة للشعار، ورفع/تعديل للمدير فقط
create policy "storage_org_assets_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'org-assets');

create policy "storage_org_assets_insert_admin"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'org-assets' and public.is_admin());

create policy "storage_org_assets_update_admin"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'org-assets' and public.is_admin())
  with check (bucket_id = 'org-assets' and public.is_admin());

create policy "storage_org_assets_delete_admin"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'org-assets' and public.is_admin());
