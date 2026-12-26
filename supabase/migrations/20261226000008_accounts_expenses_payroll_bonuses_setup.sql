-- =============================================================================
-- منصة إدارة الورش والمؤسسات — الحسابات والمصاريف والرواتب والمكافآت وموعد الاكتمال
-- Migration: 20261226000008_accounts_expenses_payroll_bonuses_setup
--
-- 1) صلاحيات جديدة (5): حسابات، مصاريف (عرض/إدارة)، رواتب ومكافآت (عرض/إدارة)
--    تُمنح افتراضياً لدور الإدارة فقط، وتظهر في مصفوفة الصلاحيات لمنحها أو منعها.
-- 2) عمود jobs.expected_completion_at (موعد الاكتمال المتوقع عند إسناد الفني)
--    وتحديث guard_job_insert / guard_job_update لضبطه ضمن صلاحية jobs.setup.
-- 3) جدول المصاريف expenses (كهرباء، ماء، إنترنت، ...) مع RLS وتدقيق.
-- 4) جدول المكافآت employee_bonuses (يراها الموظف صاحبها) مع RLS وتدقيق.
-- 5) جدول الرواتب payroll_entries (راتب/خصم/صافي/طريقة الصرف/حالة التسليم)
--    يراه الموظف صاحب العلاقة، وتديره صلاحية payroll.manage.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) كتالوج الصلاحيات الجديدة + منحها لدور الإدارة
-- -----------------------------------------------------------------------------
insert into public.permissions (key, label, description, category, sort_order)
values
  ('accounts.view', 'عرض الحسابات والأرباح', 'عرض الصندوق (الكاش) والحساب البنكي والأرباح وصافي الربح. يتطلب أيضاً صلاحيتي عرض المالية والدفعات وعرض جميع الطلبات.', 'accounts', 220),
  ('expenses.view', 'عرض قائمة المصاريف', 'الاطلاع على مصاريف المؤسسة (الكهرباء، الماء، الإنترنت، الإيجار وغيرها) ومبالغها.', 'accounts', 230),
  ('expenses.manage', 'إدارة المصاريف', 'إضافة المصاريف بأنواعها وحذفها. يتطلب صلاحية عرض قائمة المصاريف.', 'accounts', 240),
  ('payroll.view', 'عرض الرواتب والمكافآت', 'الاطلاع على رواتب الموظفين وخصوماتهم ومكافآتهم وحالة تسليمها.', 'payroll', 250),
  ('payroll.manage', 'إدارة الرواتب والمكافآت', 'إضافة الرواتب والخصومات، تسليم الرواتب (كاش أو تحويل بنكي)، ومنح المكافآت للموظفين.', 'payroll', 260)
on conflict (key) do update
  set label = excluded.label,
      description = excluded.description,
      category = excluded.category,
      sort_order = excluded.sort_order;

insert into public.role_permissions (role, permission_key, allowed)
select 'admin', p.key, true
from public.permissions p
where p.key in (
  'accounts.view',
  'expenses.view',
  'expenses.manage',
  'payroll.view',
  'payroll.manage'
)
on conflict (role, permission_key) do nothing;

-- -----------------------------------------------------------------------------
-- 2) موعد الاكتمال المتوقع للطلب (يحدده المشرف عند الإسناد)
-- -----------------------------------------------------------------------------
alter table public.jobs add column if not exists expected_completion_at timestamptz;

-- guard_job_insert: منع تعيين موعد الاكتمال عند إنشاء الطلب (يُضبط عند الإسناد)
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
     or new.expected_completion_at is not null
     or coalesce(length(btrim(new.final_dimensions)), 0) > 0 then
    raise exception 'لا يمكن تعيين السعر أو الفني أو المقاسات النهائية أو موعد الاكتمال عند إنشاء الطلب'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

-- guard_job_update: إضافة expected_completion_at إلى مجموعة حقول صلاحية jobs.setup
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

  -- المقاسات النهائية والفني المُسند وموعد الاكتمال المتوقع
  if (new.final_dimensions is distinct from old.final_dimensions
      or new.assigned_technician_id is distinct from old.assigned_technician_id
      or new.expected_completion_at is distinct from old.expected_completion_at)
     and not public.has_permission('jobs.setup') then
    raise exception 'ليس لديك صلاحية تعديل المقاسات النهائية أو إسناد الفني أو موعد الاكتمال' using errcode = '42501';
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

-- إعادة تثبيت صلاحيات الدوال بعد الاستبدال
revoke all on function public.guard_job_insert() from public, anon, authenticated;
revoke all on function public.guard_job_update() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3) جدول المصاريف (كهرباء، ماء، إنترنت، إيجار، صيانة، مستلزمات، نقل، أخرى)
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (length(btrim(title)) between 1 and 160),
  category      text not null default 'other'
                check (category in (
                  'electricity', 'water', 'internet', 'rent',
                  'maintenance', 'supplies', 'transport', 'other'
                )),
  amount        numeric(12, 2) not null check (amount > 0),
  expense_date  date not null default current_date,
  method        text not null default 'cash' check (method in ('cash', 'bank')),
  notes         text,
  created_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists expenses_date_idx on public.expenses (expense_date desc, created_at desc);
create index if not exists expenses_method_idx on public.expenses (method);
create index if not exists expenses_created_by_idx on public.expenses (created_by);

-- -----------------------------------------------------------------------------
-- 4) جدول المكافآت المالية للموظفين
-- -----------------------------------------------------------------------------
create table if not exists public.employee_bonuses (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.profiles(id) on delete cascade,
  amount       numeric(12, 2) not null check (amount > 0),
  reason       text,
  method       text not null default 'cash' check (method in ('cash', 'bank')),
  bonus_date   date not null default current_date,
  created_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists employee_bonuses_employee_idx
  on public.employee_bonuses (employee_id, bonus_date desc, created_at desc);
create index if not exists employee_bonuses_method_idx on public.employee_bonuses (method);

-- -----------------------------------------------------------------------------
-- 5) جدول الرواتب (راتب أساسي، خصم، صافي محسوب، طريقة الصرف، حالة التسليم)
-- -----------------------------------------------------------------------------
create table if not exists public.payroll_entries (
  id              uuid primary key default gen_random_uuid(),
  employee_id     uuid not null references public.profiles(id) on delete cascade,
  period          text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  base_salary     numeric(12, 2) not null default 0 check (base_salary >= 0),
  deduction       numeric(12, 2) not null default 0 check (deduction >= 0),
  deduction_note  text,
  net_salary      numeric(12, 2) generated always as (base_salary - deduction) stored,
  method          text not null default 'cash' check (method in ('cash', 'bank')),
  status          text not null default 'pending' check (status in ('pending', 'paid')),
  paid_at         timestamptz,
  notes           text,
  created_by      uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint payroll_entries_deduction_within_salary check (deduction <= base_salary),
  constraint payroll_entries_paid_at_required check (status <> 'paid' or paid_at is not null),
  constraint payroll_entries_employee_period_unique unique (employee_id, period)
);

create index if not exists payroll_entries_employee_idx
  on public.payroll_entries (employee_id, period desc);
create index if not exists payroll_entries_status_idx on public.payroll_entries (status);
create index if not exists payroll_entries_method_idx on public.payroll_entries (method);

drop trigger if exists payroll_entries_set_updated_at on public.payroll_entries;
create trigger payroll_entries_set_updated_at
  before update on public.payroll_entries
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6) التدقيق التلقائي للمصاريف والمكافآت والرواتب
-- -----------------------------------------------------------------------------
create or replace function public.audit_finance_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_record jsonb;
  v_action text;
  v_details jsonb;
begin
  if tg_op = 'DELETE' then
    v_record := to_jsonb(old);
  else
    v_record := to_jsonb(new);
  end if;

  if tg_table_name = 'expenses' then
    v_action := case tg_op
      when 'INSERT' then 'expense_added'
      when 'UPDATE' then 'expense_updated'
      else 'expense_deleted'
    end;
    v_details := jsonb_build_object(
      'expense_id', v_record ->> 'id',
      'title', v_record ->> 'title',
      'category', v_record ->> 'category',
      'amount', v_record ->> 'amount',
      'method', v_record ->> 'method',
      'expense_date', v_record ->> 'expense_date'
    );
  elsif tg_table_name = 'employee_bonuses' then
    v_action := case tg_op
      when 'INSERT' then 'bonus_added'
      when 'UPDATE' then 'bonus_updated'
      else 'bonus_deleted'
    end;
    v_details := jsonb_build_object(
      'bonus_id', v_record ->> 'id',
      'employee_id', v_record ->> 'employee_id',
      'amount', v_record ->> 'amount',
      'method', v_record ->> 'method',
      'bonus_date', v_record ->> 'bonus_date',
      'reason', v_record ->> 'reason'
    );
  else
    v_action := case tg_op
      when 'INSERT' then 'payroll_added'
      when 'UPDATE' then 'payroll_updated'
      else 'payroll_deleted'
    end;
    v_details := jsonb_build_object(
      'payroll_id', v_record ->> 'id',
      'employee_id', v_record ->> 'employee_id',
      'period', v_record ->> 'period',
      'base_salary', v_record ->> 'base_salary',
      'deduction', v_record ->> 'deduction',
      'net_salary', v_record ->> 'net_salary',
      'method', v_record ->> 'method',
      'status', v_record ->> 'status'
    );
  end if;

  insert into public.audit_logs (job_id, actor_id, action, details)
  values (null, auth.uid(), v_action, coalesce(v_details, '{}'::jsonb));

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_audit on public.expenses;
create trigger expenses_audit
  after insert or update or delete on public.expenses
  for each row execute function public.audit_finance_changes();

drop trigger if exists employee_bonuses_audit on public.employee_bonuses;
create trigger employee_bonuses_audit
  after insert or update or delete on public.employee_bonuses
  for each row execute function public.audit_finance_changes();

drop trigger if exists payroll_entries_audit on public.payroll_entries;
create trigger payroll_entries_audit
  after insert or update or delete on public.payroll_entries
  for each row execute function public.audit_finance_changes();

revoke all on function public.audit_finance_changes() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7) تفعيل RLS + الصلاحيات + السياسات
-- -----------------------------------------------------------------------------
alter table public.expenses enable row level security;
alter table public.employee_bonuses enable row level security;
alter table public.payroll_entries enable row level security;

grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.employee_bonuses to authenticated;
grant select, insert, update, delete on public.payroll_entries to authenticated;
grant all on public.expenses to service_role;
grant all on public.employee_bonuses to service_role;
grant all on public.payroll_entries to service_role;

-- المصاريف: القراءة expenses.view أو accounts.view (لحساب الصندوق والبنك)، والكتابة expenses.manage
drop policy if exists "expenses_select_authorized" on public.expenses;
create policy "expenses_select_authorized"
  on public.expenses for select
  to authenticated
  using (
    public.has_permission('expenses.view')
    or public.has_permission('accounts.view')
  );

drop policy if exists "expenses_insert_manage" on public.expenses;
create policy "expenses_insert_manage"
  on public.expenses for insert
  to authenticated
  with check (
    public.has_permission('expenses.manage')
    and created_by = auth.uid()
  );

drop policy if exists "expenses_update_manage" on public.expenses;
create policy "expenses_update_manage"
  on public.expenses for update
  to authenticated
  using (public.has_permission('expenses.manage'))
  with check (public.has_permission('expenses.manage'));

drop policy if exists "expenses_delete_manage" on public.expenses;
create policy "expenses_delete_manage"
  on public.expenses for delete
  to authenticated
  using (public.has_permission('expenses.manage'));

-- المكافآت: يرى الموظف مكافآته، ويرى أصحاب payroll.view أو accounts.view الجميع
drop policy if exists "employee_bonuses_select_own_or_manage" on public.employee_bonuses;
create policy "employee_bonuses_select_own_or_manage"
  on public.employee_bonuses for select
  to authenticated
  using (
    employee_id = auth.uid()
    or public.has_permission('payroll.view')
    or public.has_permission('accounts.view')
  );

drop policy if exists "employee_bonuses_insert_manage" on public.employee_bonuses;
create policy "employee_bonuses_insert_manage"
  on public.employee_bonuses for insert
  to authenticated
  with check (
    public.has_permission('payroll.manage')
    and created_by = auth.uid()
  );

drop policy if exists "employee_bonuses_update_manage" on public.employee_bonuses;
create policy "employee_bonuses_update_manage"
  on public.employee_bonuses for update
  to authenticated
  using (public.has_permission('payroll.manage'))
  with check (public.has_permission('payroll.manage'));

drop policy if exists "employee_bonuses_delete_manage" on public.employee_bonuses;
create policy "employee_bonuses_delete_manage"
  on public.employee_bonuses for delete
  to authenticated
  using (public.has_permission('payroll.manage'));

-- الرواتب: يرى الموظف رواتبه، ويرى أصحاب payroll.view أو accounts.view الجميع
drop policy if exists "payroll_entries_select_own_or_manage" on public.payroll_entries;
create policy "payroll_entries_select_own_or_manage"
  on public.payroll_entries for select
  to authenticated
  using (
    employee_id = auth.uid()
    or public.has_permission('payroll.view')
    or public.has_permission('accounts.view')
  );

drop policy if exists "payroll_entries_insert_manage" on public.payroll_entries;
create policy "payroll_entries_insert_manage"
  on public.payroll_entries for insert
  to authenticated
  with check (
    public.has_permission('payroll.manage')
    and created_by = auth.uid()
  );

drop policy if exists "payroll_entries_update_manage" on public.payroll_entries;
create policy "payroll_entries_update_manage"
  on public.payroll_entries for update
  to authenticated
  using (public.has_permission('payroll.manage'))
  with check (public.has_permission('payroll.manage'));

drop policy if exists "payroll_entries_delete_manage" on public.payroll_entries;
create policy "payroll_entries_delete_manage"
  on public.payroll_entries for delete
  to authenticated
  using (public.has_permission('payroll.manage'));
