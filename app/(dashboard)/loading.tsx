import { Loader2 } from "lucide-react";

export default function DashboardLoading() {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-cream-200/50">
      <Loader2 className="h-7 w-7 animate-spin text-cream-300" />
      <p className="text-xs">جارٍ تحميل البيانات...</p>
    </div>
  );
}
