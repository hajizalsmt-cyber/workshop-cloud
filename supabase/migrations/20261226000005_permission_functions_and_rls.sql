-- =============================================================================
-- منصة إدارة الورش والمؤسسات — دوال الصلاحيات الديناميكية وسياسات RLS
-- Migration: 20261226000005_permission_functions_and_rls
--
-- يستبدل هذا الترحيل جميع السياسات القديمة المبنية على الأدوار الثابتة
-- (الترحيل 0002) بسياسات مبنية على جدول role_permissions، ويحدّث دوال حماية
-- سير العمل والمشغلات لتتحقق من الصلاحيات بدلاً من الأدوار.
--
-- ملاحظات مهمة:
--  * has_permission / can_view_job / can_edit_fieldwork / can_upload_job_photo
--    و request_job_closure و payments_guard: SECURITY DEFINER مع search_path = public.
--  * guard_job_insert / guard_job_update: SECURITY INVOKER (تعتمد على current_user
--    لتمييز طلبات المستخدمين المصادقين عن استدعاءات service_role والدوال الإدارية).
--  * سياسات RLS المتساهلة (PERMISSIVE) تُدمج بـ OR، لذا أُسقطت كل سياسات 0002
--    بأسمائها قبل إنشاء السياسات الجديدة (بما فيها سياسات storage.objects).
-- =============================================================================

-- =============================================================================
-- 1) دوال الصلاحيات
-- =============================================================================

-- هل يملك المستخدم الحالي هذه الصلاحية (عبر دوره في profiles)؟
create or replace function public.has_permission(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select rp.allowed
      from public.profiles p
      join public.role_permissions rp on rp.role = p.role
      where p.id = auth.uid()
        and rp.permission_key = p_key
    ),
    false
  );
$$;

-- هل يستطيع المستخدم الحالي رؤية الطلب؟
--   view_all: جميع الطلبات
--   المنشئ: إذا كان يملك view_own أو jobs.create (لضمان تدفق إنشاء الطلب)
--   الفني المُسند إليه: إذا كان يملك view_own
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

-- هل يستطيع المستخدم الحالي تنفيذ إجراء ميداني على الطلب؟
-- يتطلب: الصلاحية المطلوبة + رؤية الطلب + أن يكون الطلب قيد التنفيذ/جاهزاً للإغلاق
-- + أن يكون المستخدم الفني المُسند إليه أو يملك view_all.
create or replace function public.can_edit_fieldwork(p_job_id uuid, p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.has_permission(p_permission_key)
    and public.can_view_job(p_job_id)
    and exists (
      select 1
      from public.jobs j
      where j.id = p_job_id
        and j.status in ('in_workshop', 'ready_install')
        and (
          j.assigned_technician_id = auth.uid()
          or public.has_permission('jobs.view_all')
        )
    ),
    false
  );
$$;

-- صلاحية رفع صورة إلى job-photos حسب المجلد: {job_id}/{site|before|after}/{file}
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
begin
  v_job_id := public.storage_job_id(p_name);
  if v_job_id is null then
    return false;
  end if;

  v_folder := public.storage_folder(p_name, 2);

  if v_folder = 'site' then
    return public.has_permission('photos.site') and public.can_view_job(v_job_id);
  elsif v_folder in ('before', 'after') then
    return public.can_edit_fieldwork(v_job_id, 'photos.upload');
  end if;

  return false;
end;
$$;

-- =============================================================================
-- 2) حماية حقول الطلب عند الإنشاء والتعديل (SECURITY INVOKER)
-- =============================================================================

-- إنشاء طلب: يتطلب jobs.create + created_by = auth.uid() + حالة أولية مسموحة + حقول التسعير/الإسناد فارغة
create or replace function public.guard_job_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- استدعاءات service_role أو SQL المباشر لا تخضع لتقييد الحقول
  if current_user not in ('authenticated', 'anon') or auth.uid() is null then
    return new;
  end if;

  if not public.has_permission('jobs.create') then
    raise exception 'ليس لديك صلاحية لإنشاء طلب جديد' using errcode = '42501';
  end if;

  if new.created_by is distinct from auth.uid() then
    raise exception 'لا يمكن إنشاء طلب باسم مستخدم آخر' using errcode = '42501';
  end if;

  if new.status not in ('new', 'pricing') then
    raise exception 'لا يمكن إنشاء طلب بحالة غير مسموحة' using errcode = '23514';
  end if;

  if new.agreed_price is not null
     or new.assigned_technician_id is not null
     or coalesce(length(btrim(new.final_dimensions)), 0) > 0 then
    raise exception 'لا يمكن تعيين السعر أو الفني أو المقاسات النهائية عند إنشاء الطلب'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

-- تعديل الطلب: لكل مجموعة حقول صلاحية مستقلة، والانتقالات بين الحالات محدودة ومحمية
create or replace function public.guard_job_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- استدعاءات service_role أو الدوال الإدارية (SECURITY DEFINER) لا تخضع لتقييد الحقول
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

  -- حقول ثابتة لا يجوز لأي مستخدم مصادق تعديلها
  if new.id is distinct from old.id
     or new.job_code is distinct from old.job_code
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'لا يمكن تعديل رقم الطلب أو منشئه أو تاريخ إنشائه' using errcode = '42501';
  end if;

  -- السعر المعتمد
  if new.agreed_price is distinct from old.agreed_price
     and not public.has_permission('jobs.price') then
    raise exception 'ليس لديك صلاحية تعديل السعر المعتمد' using errcode = '42501';
  end if;

  -- المقاسات النهائية والفني المُسند
  if (new.final_dimensions is distinct from old.final_dimensions
      or new.assigned_technician_id is distinct from old.assigned_technician_id)
     and not public.has_permission('jobs.setup') then
    raise exception 'ليس لديك صلاحية تعديل المقاسات النهائية أو إسناد الفني' using errcode = '42501';
  end if;

  -- بيانات الطلب الأساسية
  if (new.customer_name is distinct from old.customer_name
      or new.customer_phone is distinct from old.customer_phone
      or new.work_type_id is distinct from old.work_type_id
      or new.initial_dimensions is distinct from old.initial_dimensions
      or new.budget is distinct from old.budget
      or new.notes is distinct from old.notes
      or new.due_date is distinct from old.due_date)
     and not public.has_permission('jobs.edit') then
    raise exception 'ليس لديك صلاحية تعديل بيانات الطلب' using errcode = '42501';
  end if;

  -- الانتقالات المسموحة بين حالات الطلب
  if new.status is distinct from old.status then
    if old.status in ('new', 'pricing') and new.status in ('pricing', 'approved') then
      if not public.has_permission('jobs.price') then
        raise exception 'ليس لديك صلاحية تسعير الطلبات واعتماد السعر' using errcode = '42501';
      end if;
      if new.status = 'approved' and (new.agreed_price is null or new.agreed_price <= 0) then
        raise exception 'لا يمكن اعتماد الطلب قبل إدخال السعر المعتمد' using errcode = '23514';
      end if;

    elsif old.status in ('new', 'pricing') and new.status = 'rejected' then
      if not public.has_permission('jobs.reject') then
        raise exception 'ليس لديك صلاحية رفض الطلبات' using errcode = '42501';
      end if;

    elsif old.status = 'approved' and new.status = 'in_workshop' then
      if not public.has_permission('jobs.setup') then
        raise exception 'ليس لديك صلاحية اعتماد المقاسات وإسناد الفني' using errcode = '42501';
      end if;
      if new.final_dimensions is null or length(btrim(new.final_dimensions)) = 0 then
        raise exception 'يجب اعتماد المقاسات النهائية قبل بدء التنفيذ' using errcode = '23514';
      end if;
      if new.assigned_technician_id is null then
        raise exception 'يجب إسناد الطلب إلى فني قبل بدء التنفيذ' using errcode = '23514';
      end if;

    elsif old.status = 'in_workshop' and new.status = 'ready_install' then
      if not public.has_permission('jobs.request_closure') then
        raise exception 'ليس لديك صلاحية طلب إغلاق الطلب' using errcode = '42501';
      end if;
      if not (new.assigned_technician_id = auth.uid() or public.has_permission('jobs.view_all')) then
        raise exception 'غير مصرح لك بطلب إغلاق هذا الطلب' using errcode = '42501';
      end if;

    elsif old.status = 'ready_install' and new.status in ('completed', 'in_workshop') then
      if not public.has_permission('jobs.approve_closure') then
        raise exception 'ليس لديك صلاحية اعتماد إغلاق الطلب' using errcode = '42501';
      end if;

    else
      raise exception 'لا يمكن نقل الطلب من الحالة "%" إلى الحالة "%"', old.status, new.status
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists jobs_guard_insert on public.jobs;
create trigger jobs_guard_insert
  before insert on public.jobs
  for each row execute function public.guard_job_insert();

drop trigger if exists jobs_guard_update on public.jobs;
create trigger jobs_guard_update
  before update on public.jobs
  for each row execute function public.guard_job_update();

-- =============================================================================
-- 3) طلب إغلاق الطلب (RPC)
-- =============================================================================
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
    public.has_permission('jobs.request_closure')
    and (
      v_job.assigned_technician_id = auth.uid()
      or public.has_permission('jobs.view_all')
    )
  ) then
    raise exception 'غير مصرح لك بطلب إغلاق هذا الطلب' using errcode = '42501';
  end if;

  if v_job.status = 'ready_install' then
    return; -- الطلب مُقدَّم مسبقاً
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

revoke all on function public.request_job_closure(uuid) from public, anon;
grant execute on function public.request_job_closure(uuid) to authenticated, service_role;

-- =============================================================================
-- 4) حماية الدفعات (قبل الإدراج/التعديل)
--    تمنع الدفعات على طلب مرفوض/غير مسعّر، وتمنع تجاوز مجموع الدفعات للسعر المعتمد.
--    SECURITY DEFINER حتى يرى المجموع كاملاً بغض النظر عن RLS.
-- =============================================================================
create or replace function public.payments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job  public.jobs%rowtype;
  v_paid numeric(14, 2);
begin
  -- استدعاءات service_role أو SQL المباشر (بدون جلسة مستخدم) لا تخضع للحماية
  if auth.uid() is null then
    return new;
  end if;

  select * into v_job from public.jobs where id = new.job_id;
  if not found then
    raise exception 'الطلب غير موجود' using errcode = 'P0002';
  end if;

  if v_job.status = 'rejected' then
    raise exception 'لا يمكن تسجيل دفعات على طلب مرفوض' using errcode = '23514';
  end if;

  if v_job.agreed_price is null then
    raise exception 'لا يمكن تسجيل دفعات على طلب غير مسعّر' using errcode = '23514';
  end if;

  select coalesce(sum(amount), 0)
    into v_paid
    from public.payments
   where job_id = new.job_id
     and (tg_op = 'INSERT' or id <> new.id);

  if v_paid + new.amount > v_job.agreed_price then
    raise exception 'مجموع الدفعات يتجاوز السعر المعتمد للطلب (المتبقي: %)',
      to_char(greatest(v_job.agreed_price - v_paid, 0), 'FM999999990.00')
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_guard_write on public.payments;
create trigger payments_guard_write
  before insert or update on public.payments
  for each row execute function public.payments_guard();

-- =============================================================================
-- 5) حماية الملف الشخصي: لا يمكن للمستخدم تغيير دوره بنفسه (SECURITY INVOKER)
-- =============================================================================
create or replace function public.guard_profile_role_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') or auth.uid() is null then
    return new;
  end if;

  if new.id = auth.uid() and new.role is distinct from old.role then
    raise exception 'لا يمكنك تغيير دورك بنفسك' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_role_update on public.profiles;
create trigger profiles_guard_role_update
  before update on public.profiles
  for each row execute function public.guard_profile_role_update();

-- =============================================================================
-- 6) تحديث مشغّل تدقيق الجداول التابعة (إضافة طريقة الدفع ووجود الإيصال للدفعات)
-- =============================================================================
create or replace function public.audit_job_child_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job_id  uuid;
  v_action  text;
  v_details jsonb;
  v_record  jsonb;
  v_is_new  boolean := (tg_op <> 'DELETE');
begin
  if v_is_new then
    v_job_id := new.job_id;
    v_record := to_jsonb(new);
  else
    v_job_id := old.job_id;
    v_record := to_jsonb(old);
  end if;

  if tg_table_name = 'job_stages' then
    v_action := case tg_op when 'INSERT' then 'stage_added' when 'UPDATE' then 'stage_updated' else 'stage_deleted' end;
    v_details := jsonb_build_object(
      'stage_name', v_record ->> 'stage_name',
      'status', v_record ->> 'status',
      'notes', v_record ->> 'notes'
    );
  elsif tg_table_name = 'materials_usage' then
    v_action := case tg_op when 'INSERT' then 'material_recorded' when 'UPDATE' then 'material_updated' else 'material_deleted' end;
    v_details := jsonb_build_object(
      'item_name', v_record ->> 'item_name',
      'estimated_qty', v_record ->> 'estimated_qty',
      'actual_qty', v_record ->> 'actual_qty',
      'unit', v_record ->> 'unit',
      'cost', v_record ->> 'cost'
    );
  elsif tg_table_name = 'job_photos' then
    v_action := case tg_op when 'INSERT' then 'photo_uploaded' when 'UPDATE' then 'photo_updated' else 'photo_deleted' end;
    v_details := jsonb_build_object(
      'photo_type', v_record ->> 'photo_type',
      'storage_path', v_record ->> 'storage_path'
    );
  elsif tg_table_name = 'payments' then
    v_action := case tg_op when 'INSERT' then 'payment_recorded' when 'UPDATE' then 'payment_updated' else 'payment_deleted' end;
    v_details := jsonb_build_object(
      'amount', v_record ->> 'amount',
      'payment_type', v_record ->> 'payment_type',
      'method', v_record ->> 'method',
      'has_receipt', (v_record ->> 'receipt_path') is not null
    );
  else
    v_action := lower(tg_table_name) || '_' || lower(tg_op);
    v_details := jsonb_build_object('record', v_record);
  end if;

  -- حذف متسلسل من jobs: الطلب لم يعد موجوداً، فنتجنّب مخالفة المفتاح الأجنبي.
  if tg_op = 'DELETE' and not exists (select 1 from public.jobs where id = v_job_id) then
    v_details := coalesce(v_details, '{}'::jsonb) || jsonb_build_object('job_id', v_job_id);
    v_job_id := null;
  end if;

  insert into public.audit_logs (job_id, actor_id, action, details)
  values (v_job_id, auth.uid(), v_action, coalesce(v_details, '{}'::jsonb));

  if v_is_new then
    return new;
  end if;
  return old;
end;
$$;

-- =============================================================================
-- 7) إسقاط جميع سياسات RLS القديمة (0002) بأسمائها
-- =============================================================================
drop policy if exists "organization_settings_public_read" on public.organization_settings;
drop policy if exists "organization_settings_admin_all" on public.organization_settings;

drop policy if exists "work_types_read_active_or_admin" on public.work_types;
drop policy if exists "work_types_admin_all" on public.work_types;

drop policy if exists "profiles_read_authenticated" on public.profiles;
drop policy if exists "profiles_admin_all" on public.profiles;

drop policy if exists "jobs_select_by_role" on public.jobs;
drop policy if exists "jobs_insert_sales" on public.jobs;
drop policy if exists "jobs_update_supervisor" on public.jobs;
drop policy if exists "jobs_admin_all" on public.jobs;

drop policy if exists "job_stages_select_by_job_access" on public.job_stages;
drop policy if exists "job_stages_insert_technician" on public.job_stages;
drop policy if exists "job_stages_update_technician" on public.job_stages;
drop policy if exists "job_stages_insert_supervisor" on public.job_stages;
drop policy if exists "job_stages_update_supervisor" on public.job_stages;
drop policy if exists "job_stages_admin_all" on public.job_stages;

drop policy if exists "materials_usage_select_by_job_access" on public.materials_usage;
drop policy if exists "materials_usage_insert_technician" on public.materials_usage;
drop policy if exists "materials_usage_update_technician" on public.materials_usage;
drop policy if exists "materials_usage_delete_technician" on public.materials_usage;
drop policy if exists "materials_usage_admin_all" on public.materials_usage;

drop policy if exists "job_photos_select_by_job_access" on public.job_photos;
drop policy if exists "job_photos_insert_sales_site" on public.job_photos;
drop policy if exists "job_photos_insert_technician_before_after" on public.job_photos;
drop policy if exists "job_photos_insert_supervisor" on public.job_photos;
drop policy if exists "job_photos_admin_all" on public.job_photos;

drop policy if exists "payments_select_by_job_access" on public.payments;
drop policy if exists "payments_admin_all" on public.payments;

drop policy if exists "audit_logs_select_by_job_access" on public.audit_logs;
drop policy if exists "audit_logs_insert_supervisor_job_note" on public.audit_logs;
drop policy if exists "audit_logs_admin_all" on public.audit_logs;

drop policy if exists "storage_job_photos_read" on storage.objects;
drop policy if exists "storage_job_photos_insert" on storage.objects;
drop policy if exists "storage_job_photos_delete_admin" on storage.objects;
drop policy if exists "storage_org_assets_read" on storage.objects;
drop policy if exists "storage_org_assets_insert_admin" on storage.objects;
drop policy if exists "storage_org_assets_update_admin" on storage.objects;
drop policy if exists "storage_org_assets_delete_admin" on storage.objects;

-- =============================================================================
-- 8) سياسات RLS الجديدة (مبنية على الصلاحيات)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- organization_settings: قراءة عامة للترويسة، والإدارة بصلاحية settings.manage
-- -----------------------------------------------------------------------------
create policy "organization_settings_public_read"
  on public.organization_settings for select
  to anon, authenticated
  using (true);

create policy "organization_settings_manage_all"
  on public.organization_settings for all
  to authenticated
  using (public.has_permission('settings.manage'))
  with check (public.has_permission('settings.manage'));

-- -----------------------------------------------------------------------------
-- work_types: قراءة الأنواع النشطة، أو لمن يملك work_types.manage،
-- أو نوع مرتبط بطلب يمكن للمستخدم رؤيته. الإدارة بصلاحية work_types.manage.
-- -----------------------------------------------------------------------------
create policy "work_types_read"
  on public.work_types for select
  to authenticated
  using (
    is_active
    or public.has_permission('work_types.manage')
    or exists (
      select 1 from public.jobs j
      where j.work_type_id = work_types.id
        and public.can_view_job(j.id)
    )
  );

create policy "work_types_manage_all"
  on public.work_types for all
  to authenticated
  using (public.has_permission('work_types.manage'))
  with check (public.has_permission('work_types.manage'));

-- -----------------------------------------------------------------------------
-- profiles: قراءة دليل الفريق لكل المصادقين، والكتابة بصلاحية users.manage
-- (لا توجد سياسة حذف؛ الحذف عبر service_role فقط، مع منع تغيير الدور الذاتي بمشغّل)
-- -----------------------------------------------------------------------------
create policy "profiles_read_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles_insert_manage"
  on public.profiles for insert
  to authenticated
  with check (public.has_permission('users.manage'));

create policy "profiles_update_manage"
  on public.profiles for update
  to authenticated
  using (public.has_permission('users.manage'))
  with check (public.has_permission('users.manage'));

-- -----------------------------------------------------------------------------
-- jobs: الرؤية عبر can_view_job، الإنشاء بصلاحية jobs.create،
-- والتحديث بصلاحية من صلاحيات سير العمل (والتفاصيل في guard_job_update).
-- لا توجد سياسة حذف للمستخدمين المصادقين.
-- -----------------------------------------------------------------------------
create policy "jobs_select_visible"
  on public.jobs for select
  to authenticated
  using (public.can_view_job(id));

create policy "jobs_insert_create"
  on public.jobs for insert
  to authenticated
  with check (
    public.has_permission('jobs.create')
    and created_by = auth.uid()
    and status in ('new', 'pricing')
  );

create policy "jobs_update_workflow"
  on public.jobs for update
  to authenticated
  using (
    public.can_view_job(id)
    and (
      public.has_permission('jobs.price')
      or public.has_permission('jobs.reject')
      or public.has_permission('jobs.setup')
      or public.has_permission('jobs.edit')
      or public.has_permission('jobs.request_closure')
      or public.has_permission('jobs.approve_closure')
    )
  )
  with check (
    public.can_view_job(id)
    and (
      public.has_permission('jobs.price')
      or public.has_permission('jobs.reject')
      or public.has_permission('jobs.setup')
      or public.has_permission('jobs.edit')
      or public.has_permission('jobs.request_closure')
      or public.has_permission('jobs.approve_closure')
    )
  );

-- -----------------------------------------------------------------------------
-- job_stages: القراءة لمن يرى الطلب، والكتابة بصلاحية stages.manage
-- -----------------------------------------------------------------------------
create policy "job_stages_select_visible"
  on public.job_stages for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "job_stages_insert_fieldwork"
  on public.job_stages for insert
  to authenticated
  with check (
    public.can_edit_fieldwork(job_id, 'stages.manage')
    and updated_by = auth.uid()
  );

create policy "job_stages_update_fieldwork"
  on public.job_stages for update
  to authenticated
  using (public.can_edit_fieldwork(job_id, 'stages.manage'))
  with check (
    public.can_edit_fieldwork(job_id, 'stages.manage')
    and updated_by = auth.uid()
  );

create policy "job_stages_delete_fieldwork"
  on public.job_stages for delete
  to authenticated
  using (public.can_edit_fieldwork(job_id, 'stages.manage'));

-- -----------------------------------------------------------------------------
-- materials_usage: القراءة لمن يرى الطلب، والكتابة بصلاحية materials.manage
-- -----------------------------------------------------------------------------
create policy "materials_usage_select_visible"
  on public.materials_usage for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "materials_usage_insert_fieldwork"
  on public.materials_usage for insert
  to authenticated
  with check (
    public.can_edit_fieldwork(job_id, 'materials.manage')
    and recorded_by = auth.uid()
  );

create policy "materials_usage_update_fieldwork"
  on public.materials_usage for update
  to authenticated
  using (public.can_edit_fieldwork(job_id, 'materials.manage'))
  with check (public.can_edit_fieldwork(job_id, 'materials.manage'));

create policy "materials_usage_delete_fieldwork"
  on public.materials_usage for delete
  to authenticated
  using (public.can_edit_fieldwork(job_id, 'materials.manage'));

-- -----------------------------------------------------------------------------
-- job_photos: القراءة لمن يرى الطلب.
--   site: photos.site + رؤية الطلب
--   before/after: can_edit_fieldwork(..., 'photos.upload')
-- -----------------------------------------------------------------------------
create policy "job_photos_select_visible"
  on public.job_photos for select
  to authenticated
  using (public.can_view_job(job_id));

create policy "job_photos_insert_by_permission"
  on public.job_photos for insert
  to authenticated
  with check (
    uploaded_by = auth.uid()
    and (
      (
        photo_type = 'site'
        and public.has_permission('photos.site')
        and public.can_view_job(job_id)
      )
      or (
        photo_type in ('before', 'after')
        and public.can_edit_fieldwork(job_id, 'photos.upload')
      )
    )
  );

create policy "job_photos_delete_by_permission"
  on public.job_photos for delete
  to authenticated
  using (
    (
      photo_type in ('before', 'after')
      and public.can_edit_fieldwork(job_id, 'photos.upload')
    )
    or (
      photo_type = 'site'
      and public.has_permission('photos.site')
      and public.can_view_job(job_id)
    )
  );

-- -----------------------------------------------------------------------------
-- payments: القراءة finance.view + رؤية الطلب،
-- والكتابة finance.record_payment + finance.view + رؤية الطلب
-- -----------------------------------------------------------------------------
create policy "payments_select_finance"
  on public.payments for select
  to authenticated
  using (
    public.has_permission('finance.view')
    and public.can_view_job(job_id)
  );

create policy "payments_insert_finance"
  on public.payments for insert
  to authenticated
  with check (
    public.has_permission('finance.record_payment')
    and public.has_permission('finance.view')
    and public.can_view_job(job_id)
    and recorded_by = auth.uid()
  );

create policy "payments_update_finance"
  on public.payments for update
  to authenticated
  using (
    public.has_permission('finance.record_payment')
    and public.has_permission('finance.view')
    and public.can_view_job(job_id)
  )
  with check (
    public.has_permission('finance.record_payment')
    and public.has_permission('finance.view')
    and public.can_view_job(job_id)
  );

create policy "payments_delete_finance"
  on public.payments for delete
  to authenticated
  using (
    public.has_permission('finance.record_payment')
    and public.has_permission('finance.view')
    and public.can_view_job(job_id)
  );

-- -----------------------------------------------------------------------------
-- audit_logs: القراءة audit.view + رؤية الطلب،
-- والإدراج اليدوي من الإجراءات فقط (لا تعديل ولا حذف للمستخدمين نهائياً؛
-- الكتابة التلقائية تتم عبر المشغلات SECURITY DEFINER).
-- -----------------------------------------------------------------------------
create policy "audit_logs_select_audit"
  on public.audit_logs for select
  to authenticated
  using (
    public.has_permission('audit.view')
    and job_id is not null
    and public.can_view_job(job_id)
  );

create policy "audit_logs_insert_authenticated"
  on public.audit_logs for insert
  to authenticated
  with check (
    actor_id = auth.uid()
    and (
      (
        job_id is null
        and (
          public.has_permission('settings.manage')
          or public.has_permission('work_types.manage')
          or public.has_permission('users.manage')
          or public.has_permission('permissions.manage')
          or public.has_permission('jobs.price')
          or public.has_permission('jobs.reject')
          or public.has_permission('jobs.approve_closure')
          or public.has_permission('finance.record_payment')
        )
      )
      or (
        job_id is not null
        and public.can_view_job(job_id)
        and (
          public.has_permission('jobs.approve_closure')
          or public.has_permission('jobs.reject')
          or public.has_permission('jobs.setup')
          or public.has_permission('jobs.request_closure')
          or public.has_permission('jobs.edit')
        )
      )
    )
  );

-- -----------------------------------------------------------------------------
-- permissions / role_permissions
--   القراءة لكل المصادقين، والكتابة بصلاحية permissions.manage
--   (مع بقاء مشغّل الحماية الذي يمنع تعطيل/حذف (admin, permissions.manage)).
-- -----------------------------------------------------------------------------
create policy "permissions_read_authenticated"
  on public.permissions for select
  to authenticated
  using (true);

create policy "role_permissions_read_authenticated"
  on public.role_permissions for select
  to authenticated
  using (true);

create policy "role_permissions_insert_manage"
  on public.role_permissions for insert
  to authenticated
  with check (public.has_permission('permissions.manage'));

create policy "role_permissions_update_manage"
  on public.role_permissions for update
  to authenticated
  using (public.has_permission('permissions.manage'))
  with check (public.has_permission('permissions.manage'));

create policy "role_permissions_delete_manage"
  on public.role_permissions for delete
  to authenticated
  using (public.has_permission('permissions.manage'));

-- -----------------------------------------------------------------------------
-- Storage: job-photos
-- -----------------------------------------------------------------------------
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

create policy "storage_job_photos_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'job-photos'
    and (
      (
        public.storage_folder(name, 2) in ('before', 'after')
        and public.can_edit_fieldwork(public.storage_job_id(name), 'photos.upload')
      )
      or (
        public.storage_folder(name, 2) = 'site'
        and public.has_permission('photos.site')
        and public.can_view_job(public.storage_job_id(name))
      )
    )
  );

-- -----------------------------------------------------------------------------
-- Storage: org-assets (قراءة عامة للشعار، والكتابة بصلاحية settings.manage)
-- -----------------------------------------------------------------------------
create policy "storage_org_assets_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'org-assets');

create policy "storage_org_assets_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'org-assets'
    and public.has_permission('settings.manage')
  );

create policy "storage_org_assets_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'org-assets'
    and public.has_permission('settings.manage')
  )
  with check (
    bucket_id = 'org-assets'
    and public.has_permission('settings.manage')
  );

create policy "storage_org_assets_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'org-assets'
    and public.has_permission('settings.manage')
  );

-- -----------------------------------------------------------------------------
-- Storage: payment-receipts (حاوية خاصة)
--   select: finance.view + رؤية الطلب
--   insert/delete: finance.record_payment + finance.view + رؤية الطلب
-- -----------------------------------------------------------------------------
create policy "storage_payment_receipts_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-receipts'
    and public.has_permission('finance.view')
    and public.can_view_job(public.storage_job_id(name))
  );

create policy "storage_payment_receipts_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'payment-receipts'
    and public.has_permission('finance.view')
    and public.has_permission('finance.record_payment')
    and public.can_view_job(public.storage_job_id(name))
  );

create policy "storage_payment_receipts_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'payment-receipts'
    and public.has_permission('finance.view')
    and public.has_permission('finance.record_payment')
    and public.can_view_job(public.storage_job_id(name))
  );

-- =============================================================================
-- 9) الصلاحيات على الدوال + إزالة الدوال القديمة المبنية على الأدوار
-- =============================================================================
grant execute on function public.has_permission(text) to authenticated, service_role;
grant execute on function public.can_view_job(uuid) to authenticated, service_role;
grant execute on function public.can_edit_fieldwork(uuid, text) to authenticated, service_role;
grant execute on function public.can_upload_job_photo(text) to authenticated, service_role;
grant execute on function public.payments_guard() to service_role;

revoke all on function public.guard_job_insert() from public, anon, authenticated;
revoke all on function public.guard_job_update() from public, anon, authenticated;
revoke all on function public.guard_profile_role_update() from public, anon, authenticated;
revoke all on function public.audit_job_child_changes() from public, anon, authenticated;
revoke all on function public.payments_guard() from public, anon, authenticated;

-- الدوال القديمة (0002) لم تعد مستخدمة في أي سياسة أو إجراء
drop function if exists public.can_technician_edit_job(uuid);
drop function if exists public.is_supervisor_or_admin();
drop function if exists public.is_supervisor();
drop function if exists public.is_technician();
drop function if exists public.is_sales();
drop function if exists public.is_admin();
drop function if exists public.current_app_role();
