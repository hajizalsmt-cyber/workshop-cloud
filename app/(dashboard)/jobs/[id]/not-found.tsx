import Link from "next/link";
import { FileQuestion } from "lucide-react";

export default function JobNotFound() {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cream-200/10 bg-cream-100/[0.04] text-cream-300">
        <FileQuestion className="h-6 w-6" strokeWidth={1.7} />
      </span>
      <h1 className="text-xl font-bold text-cream-50">الطلب غير موجود</h1>
      <p className="mt-2 max-w-md text-sm leading-7 text-cream-200/45">
        ربما تم حذف الطلب، أو أن الرابط غير صحيح، أو لا تملك صلاحية الوصول إليه حسب دورك.
      </p>
      <Link href="/dashboard" className="btn btn-primary mt-5">
        العودة إلى لوحة التحكم
      </Link>
    </div>
  );
}
