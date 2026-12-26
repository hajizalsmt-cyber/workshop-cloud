-- =============================================================================
-- منصة إدارة الورش والمؤسسات — إصلاح سياسة قراءة الطلبات (jobs)
-- Migration: 20261226000007_fix_jobs_select_policy
--
-- سياسة SELECT على جدول jobs كانت تستدعي can_view_job(id) التي تُنفّذ استعلاماً
-- على جدول jobs نفسه. هذا يمنع PostgreSQL من رؤية الصف المُدرج حديثاً أثناء
-- INSERT ... RETURNING (الذي يستخدمه PostgREST عند .insert().select())، فيفشل
-- إنشاء الطلب بخطأ RLS. الحل: تقييم قاعدة الرؤية مباشرةً على أعمدة الصف نفسه
-- (created_by / assigned_technician_id) دون استعلام فرعي على jobs.
-- نفس المنطق الموجود في can_view_job تماماً.
-- =============================================================================

drop policy if exists "jobs_select_visible" on public.jobs;

create policy "jobs_select_visible"
  on public.jobs for select
  to authenticated
  using (
    public.has_permission('jobs.view_all')
    or (
      created_by = auth.uid()
      and (public.has_permission('jobs.view_own') or public.has_permission('jobs.create'))
    )
    or (
      assigned_technician_id = auth.uid()
      and public.has_permission('jobs.view_own')
    )
  );
