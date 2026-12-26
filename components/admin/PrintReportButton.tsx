"use client";

import { Printer } from "lucide-react";

export function PrintReportButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary">
      <Printer className="h-4 w-4" />
      طباعة التقرير / حفظ PDF
    </button>
  );
}
