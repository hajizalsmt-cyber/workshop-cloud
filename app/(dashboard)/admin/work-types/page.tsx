import type { Metadata } from "next";
import { CheckCircle2, ClipboardList, Layers, Tags, XCircle } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getJobs, getWorkTypes } from "@/lib/queries";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { InfoNote } from "@/components/ui/Feedback";
import { WorkTypesManager } from "@/components/admin/WorkTypesManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "أنواع الأعمال — الإدارة" };

export default async function AdminWorkTypesPage() {
  const { supabase } = await requirePermission("work_types.manage");

  const [workTypes, jobs] = await Promise.all([
    getWorkTypes(supabase, { includeInactive: true }),
    getJobs(supabase),
  ]);

  const usageByType: Record<string, number> = {};
  for (const job of jobs) {
    usageByType[job.work_type_id] = (usageByType[job.work_type_id] ?? 0) + 1;
  }

  const activeCount = workTypes.filter((type) => type.is_active).length;
  const inactiveCount = workTypes.length - activeCount;
  const linkedJobs = jobs.filter((job) => Boolean(usageByType[job.work_type_id])).length;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="إعدادات النظام"
        title="أنواع الأعمال"
        description="أنواع الأعمال ديناميكية بالكامل ولا توجد قائمة ثابتة داخل النظام. أضف الأنواع التي تقدمها مؤسستك، وفعّلها أو عطّلها أو عدّل أسماءها بحرية."
        actions={
          <span className="chip">
            <Tags className="h-3.5 w-3.5 text-cream-300" />
            {workTypes.length} نوع مسجل
          </span>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="إجمالي الأنواع" value={workTypes.length} icon={Tags} />
        <StatCard
          label="أنواع مفعّلة"
          value={activeCount}
          hint="تظهر للمندوبين عند إنشاء الطلبات"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="أنواع معطّلة"
          value={inactiveCount}
          hint="مخفية عن النماذج الجديدة"
          icon={XCircle}
        />
        <StatCard
          label="طلبات مرتبطة بأنواع"
          value={linkedJobs}
          hint="لا يمكن حذف نوع مرتبط بطلبات"
          icon={ClipboardList}
          tone="cream"
        />
      </div>

      <InfoNote tone="info" className="mb-6">
        <span className="flex items-start gap-2">
          <Layers className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            تعطيل نوع عمل يخفيه من نموذج إنشاء الطلبات الجديدة فقط، بينما تبقى الطلبات السابقة
            المرتبطة به ظاهرة في البطاقات والتقارير. الحذف النهائي متاح فقط للأنواع التي لم
            تُستخدم في أي طلب.
          </span>
        </span>
      </InfoNote>

      <WorkTypesManager workTypes={workTypes} usageByType={usageByType} />
    </div>
  );
}
