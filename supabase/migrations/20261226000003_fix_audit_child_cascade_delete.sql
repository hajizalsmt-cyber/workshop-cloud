-- =============================================================================
-- إصلاح تدقيق الجداول التابعة عند حذف الطلب
-- Migration: 20261226000003_fix_audit_child_cascade_delete
--
-- المشكلة: عند حذف صف من jobs تُحذف السجلات التابعة (job_stages, materials_usage,
-- job_photos, payments) عبر ON DELETE CASCADE، فتُنفَّذ مشغلات التدقيق عليها
-- وتحاول إدراج صفوف جديدة في audit_logs تشير إلى الطلب المحذوف، فيفشل قيد
-- المفتاح الأجنبي audit_logs_job_id_fkey.
--
-- الحل: عند الحذف فقط، إذا لم يعد الطلب موجوداً في jobs (أي أن الحذف جاء
-- متسلسلاً من حذف الطلب) يُسجَّل الحدث في audit_logs بـ job_id = null مع
-- الاحتفاظ بمعرّف الطلب داخل عمود details.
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
      'payment_type', v_record ->> 'payment_type'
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

revoke all on function public.audit_job_child_changes() from public, anon, authenticated;
