-- =============================================================================
-- منصة إدارة الورش والمؤسسات — المخطط الأساسي
-- Migration: 20261226000001_schema
-- ملاحظة: لا يحتوي هذا الملف على أي بيانات مؤسسة أو أنواع أعمال ثابتة.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- 1) إعدادات المؤسسة (سجل واحد فقط، ويُترك فارغاً حتى يملأه المدير من الواجهة)
-- -----------------------------------------------------------------------------
create table if not exists public.organization_settings (
  id          integer primary key default 1 check (id = 1),
  org_name    text,
  logo_url    text,
  phone       text,
  address     text,
  tax_number  text,
  updated_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2) أنواع الأعمال (ديناميكية بالكامل — تُدار من لوحة الإدارة)
-- -----------------------------------------------------------------------------
create table if not exists public.work_types (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 120),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create unique index if not exists work_types_name_unique_idx
  on public.work_types (lower(btrim(name)));

-- -----------------------------------------------------------------------------
-- 3) الملفات الشخصية (مرتبطة بمستخدمي Supabase Auth)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  role        text not null default 'sales'
              check (role in ('sales', 'technician', 'supervisor', 'admin')),
  created_at  timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

-- -----------------------------------------------------------------------------
-- 4) الطلبات (Jobs)
-- -----------------------------------------------------------------------------
create sequence if not exists public.job_code_seq start with 1 increment by 1;

create or replace function public.generate_job_code()
returns text
language sql
volatile
set search_path = public
as $$
  select 'JOB-' || to_char(now(), 'YYYY') || '-' ||
         lpad(nextval('public.job_code_seq')::text, 4, '0');
$$;

create table if not exists public.jobs (
  id                      uuid primary key default gen_random_uuid(),
  job_code                text not null unique default public.generate_job_code(),
  customer_name           text not null check (length(btrim(customer_name)) > 0),
  customer_phone          text not null default '',
  work_type_id            uuid not null references public.work_types(id) on delete restrict,
  initial_dimensions      text,
  final_dimensions        text,
  budget                  numeric(12, 2) check (budget is null or budget >= 0),
  agreed_price            numeric(12, 2) check (agreed_price is null or agreed_price >= 0),
  status                  text not null default 'new'
                          check (status in (
                            'new', 'pricing', 'approved', 'in_workshop',
                            'ready_install', 'completed', 'rejected'
                          )),
  assigned_technician_id  uuid references public.profiles(id) on delete set null,
  created_by              uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  notes                   text,
  due_date                date,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists jobs_status_idx on public.jobs (status);
create index if not exists jobs_work_type_idx on public.jobs (work_type_id);
create index if not exists jobs_created_by_idx on public.jobs (created_by);
create index if not exists jobs_assigned_technician_idx on public.jobs (assigned_technician_id);
create index if not exists jobs_due_date_idx on public.jobs (due_date);
create index if not exists jobs_created_at_idx on public.jobs (created_at desc);

-- -----------------------------------------------------------------------------
-- 5) مراحل التنفيذ
-- -----------------------------------------------------------------------------
create table if not exists public.job_stages (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs(id) on delete cascade,
  stage_name  text not null check (length(btrim(stage_name)) between 1 and 160),
  status      text not null default 'pending'
              check (status in ('pending', 'in_progress', 'done')),
  updated_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  notes       text,
  updated_at  timestamptz not null default now()
);

create index if not exists job_stages_job_idx on public.job_stages (job_id);
create index if not exists job_stages_updated_by_idx on public.job_stages (updated_by);

-- -----------------------------------------------------------------------------
-- 6) صرف الخامات (التقدير مقابل الفعلي — يُستخدم في تقرير الهدر)
-- -----------------------------------------------------------------------------
create table if not exists public.materials_usage (
  id             uuid primary key default gen_random_uuid(),
  job_id         uuid not null references public.jobs(id) on delete cascade,
  item_name      text not null check (length(btrim(item_name)) between 1 and 160),
  estimated_qty  numeric(12, 2) not null default 0 check (estimated_qty >= 0),
  actual_qty     numeric(12, 2) not null default 0 check (actual_qty >= 0),
  unit           text not null default 'وحدة',
  cost           numeric(12, 2) not null default 0 check (cost >= 0),
  recorded_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);

create index if not exists materials_usage_job_idx on public.materials_usage (job_id);
create index if not exists materials_usage_recorded_by_idx on public.materials_usage (recorded_by);

-- -----------------------------------------------------------------------------
-- 7) صور الطلب (موقع / قبل / بعد)
-- -----------------------------------------------------------------------------
create table if not exists public.job_photos (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.jobs(id) on delete cascade,
  photo_type    text not null check (photo_type in ('site', 'before', 'after')),
  storage_path  text not null,
  uploaded_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists job_photos_job_idx on public.job_photos (job_id);
create index if not exists job_photos_type_idx on public.job_photos (photo_type);
create index if not exists job_photos_uploaded_by_idx on public.job_photos (uploaded_by);

-- -----------------------------------------------------------------------------
-- 8) الدفعات
-- -----------------------------------------------------------------------------
create table if not exists public.payments (
  id             uuid primary key default gen_random_uuid(),
  job_id         uuid not null references public.jobs(id) on delete cascade,
  amount         numeric(12, 2) not null check (amount > 0),
  payment_type   text not null check (payment_type in ('deposit', 'partial', 'final')),
  recorded_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);

create index if not exists payments_job_idx on public.payments (job_id);
create index if not exists payments_recorded_by_idx on public.payments (recorded_by);
create index if not exists payments_created_at_idx on public.payments (created_at desc);

-- -----------------------------------------------------------------------------
-- 9) سجل التدقيق
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id          bigint generated always as identity primary key,
  job_id      uuid references public.jobs(id) on delete set null,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists audit_logs_job_idx on public.audit_logs (job_id, created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

-- =============================================================================
-- الدوال والمشغلات (Triggers)
-- =============================================================================

-- تحديث updated_at تلقائياً
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists organization_settings_set_updated_at on public.organization_settings;
create trigger organization_settings_set_updated_at
  before update on public.organization_settings
  for each row execute function public.set_updated_at();

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

drop trigger if exists job_stages_set_updated_at on public.job_stages;
create trigger job_stages_set_updated_at
  before update on public.job_stages
  for each row execute function public.set_updated_at();

-- إنشاء ملف شخصي تلقائياً عند إضافة مستخدم في Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(new.phone, nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')),
    'sales'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- تدقيق تغييرات الطلب الأساسية
create or replace function public.audit_jobs_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_details jsonb := '{}'::jsonb;
  v_action  text;
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (job_id, actor_id, action, details)
    values (
      new.id,
      auth.uid(),
      'job_created',
      jsonb_build_object(
        'job_code', new.job_code,
        'status', new.status,
        'customer_name', new.customer_name,
        'work_type_id', new.work_type_id,
        'budget', new.budget
      )
    );
    return new;
  elsif tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}'::jsonb)
      into v_details
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value
       and n.key not in ('updated_at');

    if v_details = '{}'::jsonb then
      return new;
    end if;

    insert into public.audit_logs (job_id, actor_id, action, details)
    values (new.id, auth.uid(), 'job_updated', v_details);
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.audit_logs (job_id, actor_id, action, details)
    values (
      null,
      auth.uid(),
      'job_deleted',
      jsonb_build_object('job_id', old.id, 'job_code', old.job_code, 'customer_name', old.customer_name)
    );
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists jobs_audit_changes on public.jobs;
create trigger jobs_audit_changes
  after insert or update or delete on public.jobs
  for each row execute function public.audit_jobs_changes();

-- تدقيق الجداول التابعة للطلب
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
      'payment_type', v_record ->> 'payment_type'
    );
  else
    v_action := lower(tg_table_name) || '_' || lower(tg_op);
    v_details := jsonb_build_object('record', v_record);
  end if;

  insert into public.audit_logs (job_id, actor_id, action, details)
  values (v_job_id, auth.uid(), v_action, coalesce(v_details, '{}'::jsonb));

  if v_is_new then
    return new;
  end if;
  return old;
end;
$$;

drop trigger if exists job_stages_audit on public.job_stages;
create trigger job_stages_audit
  after insert or update or delete on public.job_stages
  for each row execute function public.audit_job_child_changes();

drop trigger if exists materials_usage_audit on public.materials_usage;
create trigger materials_usage_audit
  after insert or update or delete on public.materials_usage
  for each row execute function public.audit_job_child_changes();

drop trigger if exists job_photos_audit on public.job_photos;
create trigger job_photos_audit
  after insert or update or delete on public.job_photos
  for each row execute function public.audit_job_child_changes();

drop trigger if exists payments_audit on public.payments;
create trigger payments_audit
  after insert or update or delete on public.payments
  for each row execute function public.audit_job_child_changes();

revoke all on function public.audit_jobs_changes() from public, anon, authenticated;
revoke all on function public.audit_job_child_changes() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
