"use client";

import { useState } from "react";
import { FileText, MessageCircle, Printer } from "lucide-react";
import { STAGE_STATUS_LABELS, STATUS_LABELS } from "@/lib/constants";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDateTimeRiyadh,
  formatNumber,
} from "@/lib/format";
import { jobMaterialsCost, jobNetProfit } from "@/lib/finance";
import type { Job, JobStage, MaterialUsage, OrgSettings } from "@/lib/types";

type PrintKind = "quote" | "work_order";

type PrintShareBarProps = {
  job: Job;
  org: OrgSettings | null;
  workTypeName: string;
  creatorName: string;
  technicianName: string;
  stages: JobStage[];
  materials: MaterialUsage[];
  paidTotal: number;
  photoCounts: { site: number; before: number; after: number };
  /** إظهار المدفوع والمتبقي في المستندات ورسالة المشاركة (يتطلب صلاحية عرض المالية). */
  showFinance?: boolean;
};

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function infoItem(label: string, value: string): string {
  return `<div class="info-item"><span>${esc(label)}</span><strong>${esc(value || "—")}</strong></div>`;
}

function buildDocumentHtml(kind: PrintKind, props: PrintShareBarProps): string {
  const { job, org, workTypeName, creatorName, technicianName, stages, materials, paidTotal, photoCounts } = props;
  const orgName = org?.org_name?.trim() || "لوحة إدارة الأعمال";
  const logo = org?.logo_url?.trim();
  const metaParts = [
    org?.phone?.trim() ? `هاتف: ${org.phone.trim()}` : "",
    org?.address?.trim() ? `العنوان: ${org.address.trim()}` : "",
    org?.tax_number?.trim() ? `الرقم الضريبي: ${org.tax_number.trim()}` : "",
  ].filter(Boolean);

  const agreed = job.agreed_price !== null ? Number(job.agreed_price) : null;
  const budget = job.budget !== null ? Number(job.budget) : null;
  const remaining = agreed !== null ? Math.max(agreed - paidTotal, 0) : null;
  const showFinance = props.showFinance ?? true;
  const materialsCost = jobMaterialsCost(materials);
  const netProfit = jobNetProfit(job, materials);
  const expectedCompletion = job.expected_completion_at
    ? formatDateTimeRiyadh(job.expected_completion_at)
    : "غير محدد";
  const docTitle = kind === "quote" ? "عرض سعر" : "أمر شغل";
  const nowText = formatDateTime(new Date().toISOString());

  const brandHtml = `
    <div class="brand">
      ${
        logo
          ? `<img src="${esc(logo)}" alt="" class="logo" />`
          : `<div class="logo-fallback">${esc(orgName.charAt(0))}</div>`
      }
      <div>
        <h1>${esc(orgName)}</h1>
        ${metaParts.length > 0 ? `<p class="meta">${metaParts.map(esc).join(" · ")}</p>` : ""}
      </div>
    </div>`;

  const titleHtml = `
    <div class="doc-title">
      <span>${esc(docTitle)}</span>
      <strong dir="ltr">${esc(job.job_code)}</strong>
      <small>تاريخ الإصدار: ${esc(formatDate(new Date().toISOString()))}</small>
    </div>`;

  let body = "";

  if (kind === "quote") {
    const priceRow =
      agreed !== null
        ? showFinance
          ? `<tr><td>السعر المعتمد</td><td class="num strong">${esc(formatCurrency(agreed))}</td></tr>
             <tr><td>إجمالي المدفوع</td><td class="num">${esc(formatCurrency(paidTotal))}</td></tr>
             <tr class="total"><td>المتبقي</td><td class="num">${esc(formatCurrency(remaining ?? 0))}</td></tr>`
          : `<tr><td>السعر المعتمد</td><td class="num strong">${esc(formatCurrency(agreed))}</td></tr>`
        : budget !== null
          ? `<tr><td>الميزانية التقديرية</td><td class="num strong">${esc(formatCurrency(budget))}</td></tr>
             <tr><td>السعر النهائي</td><td>يُعتمد بعد المراجعة</td></tr>`
          : `<tr><td>السعر</td><td>يُحدد لاحقاً</td></tr>`;

    body = `
      <div class="info-grid">
        ${infoItem("العميل", job.customer_name)}
        ${infoItem("رقم الجوال", job.customer_phone)}
        ${infoItem("نوع العمل", workTypeName)}
        ${infoItem("تاريخ التسليم", job.due_date ? formatDate(job.due_date) : "غير محدد")}
      </div>

      <h2>تفاصيل العمل</h2>
      <table class="table">
        <thead><tr><th>البيان</th><th>التفاصيل</th></tr></thead>
        <tbody>
          <tr><td>نوع العمل</td><td>${esc(workTypeName)}</td></tr>
          <tr><td>المقاسات الأولية</td><td>${esc(job.initial_dimensions || "—")}</td></tr>
          ${job.final_dimensions ? `<tr><td>المقاسات النهائية</td><td>${esc(job.final_dimensions)}</td></tr>` : ""}
          ${job.notes ? `<tr><td>ملاحظات</td><td>${esc(job.notes)}</td></tr>` : ""}
        </tbody>
      </table>

      <h2>ملخص السعر</h2>
      <table class="table price-table">
        <tbody>${priceRow}</tbody>
      </table>

      <div class="signatures">
        <div><span>إعداد</span><i></i></div>
        <div><span>توقيع العميل</span><i></i></div>
      </div>`;
  } else {
    const stagesRows = stages.length
      ? stages
          .map(
            (s) => `<tr>
              <td>${esc(s.stage_name)}</td>
              <td>${esc(STAGE_STATUS_LABELS[s.status])}</td>
              <td>${esc(s.notes || "—")}</td>
              <td dir="ltr">${esc(formatDate(s.updated_at))}</td>
            </tr>`,
          )
          .join("")
      : `<tr><td colspan="4" class="empty">لا توجد مراحل مسجلة</td></tr>`;

    const materialsRows = materials.length
      ? materials
          .map((m) => {
            const variance = Number(m.actual_qty) - Number(m.estimated_qty);
            return `<tr>
              <td>${esc(m.item_name)}</td>
              <td class="num">${esc(formatNumber(m.estimated_qty))}</td>
              <td class="num">${esc(formatNumber(m.actual_qty))}</td>
              <td>${esc(m.unit)}</td>
              <td class="num">${esc(m.cost ? formatCurrency(m.cost) : "—")}</td>
              <td class="num">${variance > 0 ? "+" : ""}${esc(formatNumber(variance))}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="6" class="empty">لا توجد خامات مسجلة</td></tr>`;

    const financeBlock =
      agreed !== null
        ? `<h2>الملخص المالي</h2>
           <table class="table price-table">
             <tbody>
               <tr><td>السعر المعتمد</td><td class="num strong">${esc(formatCurrency(agreed))}</td></tr>
               ${
                 showFinance
                   ? `<tr><td>إجمالي المدفوع</td><td class="num">${esc(formatCurrency(paidTotal))}</td></tr>
                      <tr><td>المتبقي</td><td class="num">${esc(formatCurrency(remaining ?? 0))}</td></tr>
                      <tr><td>تكلفة الخامات</td><td class="num">${esc(formatCurrency(materialsCost))}</td></tr>
                      <tr class="total"><td>صافي ربح الطلب</td><td class="num">${esc(netProfit !== null ? formatCurrency(netProfit) : "—")}</td></tr>`
                   : ""
               }
             </tbody>
           </table>`
        : "";

    body = `
      <div class="info-grid">
        ${infoItem("العميل", job.customer_name)}
        ${infoItem("رقم الجوال", job.customer_phone)}
        ${infoItem("نوع العمل", workTypeName)}
        ${infoItem("حالة الطلب", STATUS_LABELS[job.status])}
        ${infoItem("الفني المسؤول", technicianName)}
        ${infoItem("أنشأ الطلب", creatorName)}
        ${infoItem("تاريخ الإنشاء", formatDate(job.created_at))}
        ${infoItem("تاريخ التسليم", job.due_date ? formatDate(job.due_date) : "غير محدد")}
        ${infoItem("موعد الاكتمال المتوقع", expectedCompletion)}
      </div>

      <h2>المقاسات والملاحظات</h2>
      <table class="table">
        <tbody>
          <tr><td>المقاسات الأولية</td><td>${esc(job.initial_dimensions || "—")}</td></tr>
          <tr><td>المقاسات النهائية المعتمدة</td><td>${esc(job.final_dimensions || "لم تُعتمد بعد")}</td></tr>
          <tr><td>ملاحظات</td><td>${esc(job.notes || "—")}</td></tr>
        </tbody>
      </table>

      <h2>مراحل التنفيذ</h2>
      <table class="table">
        <thead><tr><th>المرحلة</th><th>الحالة</th><th>ملاحظات</th><th>آخر تحديث</th></tr></thead>
        <tbody>${stagesRows}</tbody>
      </table>

      <h2>الخامات المصروفة</h2>
      <table class="table">
        <thead><tr><th>الخامة</th><th>المقدر</th><th>الفعلي</th><th>الوحدة</th><th>تكلفة الوحدة</th><th>الفارق</th></tr></thead>
        <tbody>${materialsRows}</tbody>
      </table>

      ${financeBlock}

      <div class="photo-summary">
        صور الموقع: ${photoCounts.site} · صور قبل التنفيذ: ${photoCounts.before} · صور بعد التنفيذ: ${photoCounts.after}
      </div>

      <div class="signatures">
        <div><span>مسؤول التنفيذ</span><strong>${esc(technicianName || "—")}</strong><i></i></div>
        <div><span>اعتماد المشرف</span><i></i></div>
        <div><span>توقيع العميل</span><i></i></div>
      </div>`;
  }

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(docTitle)} - ${esc(job.job_code)}</title>
<style>
  @page { size: A4; margin: 13mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #1b1712; background: #f5f3ef; direction: rtl; font-size: 12px; line-height: 1.8;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .toolbar {
    position: sticky; top: 0; z-index: 5; display: flex; justify-content: center; gap: 10px;
    padding: 10px; background: #15130f; border-bottom: 1px solid #2b2419;
  }
  .toolbar button {
    border: 0; cursor: pointer; border-radius: 8px; padding: 8px 22px; font: inherit; font-weight: 700;
    background: #ead7b5; color: #15130f;
  }
  .page {
    width: 210mm; min-height: 297mm; margin: 18px auto; background: #ffffff; padding: 15mm 13mm;
    box-shadow: 0 20px 60px -24px rgba(0,0,0,.35);
  }
  .doc-header {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 18px;
    padding-bottom: 14px; border-bottom: 2px solid #8a6a3f;
  }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .logo { width: 62px; height: 62px; object-fit: contain; border-radius: 10px; border: 1px solid #e5dccb; background: #fbf8f2; padding: 4px; }
  .logo-fallback {
    width: 58px; height: 58px; border-radius: 12px; display: flex; align-items: center; justify-content: center;
    background: #17130e; color: #ead7b5; font-size: 24px; font-weight: 700;
  }
  .brand h1 { margin: 0; font-size: 19px; line-height: 1.5; color: #17130e; }
  .meta { margin: 3px 0 0; font-size: 10px; color: #655b4d; line-height: 1.8; }
  .doc-title { text-align: left; flex-shrink: 0; }
  .doc-title span {
    display: inline-block; background: #17130e; color: #f4ead7; border-radius: 999px;
    padding: 3px 14px; font-size: 11px; font-weight: 700;
  }
  .doc-title strong { display: block; margin-top: 6px; font-size: 14px; letter-spacing: .05em; color: #8a6a3f; }
  .doc-title small { display: block; margin-top: 1px; font-size: 9.5px; color: #7a7063; }
  h2 {
    margin: 18px 0 7px; font-size: 12.5px; color: #17130e; padding-right: 9px;
    border-right: 3px solid #bd9056; line-height: 1.4;
  }
  .info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-top: 14px; }
  .info-item { border: 1px solid #e9e2d6; border-radius: 8px; padding: 6px 10px; background: #fcfaf6; }
  .info-item span { display: block; color: #7a7063; font-size: 9.5px; }
  .info-item strong { display: block; font-size: 11.5px; font-weight: 600; color: #1b1712; overflow-wrap: anywhere; }
  .table { width: 100%; border-collapse: collapse; margin: 0; font-size: 10.5px; }
  .table th { background: #17130e; color: #f4ead7; text-align: right; padding: 6px 9px; font-weight: 600; font-size: 10px; }
  .table td { border: 1px solid #e9e2d6; padding: 6px 9px; vertical-align: top; text-align: right; overflow-wrap: anywhere; }
  .table tbody tr:nth-child(even) td { background: #fbf9f5; }
  .table th:first-child { border-top-right-radius: 6px; }
  .table th:last-child { border-top-left-radius: 6px; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .strong { font-weight: 700; color: #17130e; }
  .empty { text-align: center !important; color: #8b8173; padding: 12px !important; }
  .price-table td:first-child { width: 55%; color: #4e463b; font-weight: 600; }
  .price-table tr.total td { background: #f4ead7 !important; font-weight: 700; color: #17130e; font-size: 12px; }
  .photo-summary {
    margin-top: 14px; border: 1px dashed #cdbfa8; border-radius: 8px; padding: 7px 11px;
    color: #5a5042; font-size: 10.5px; background: #fcfaf6;
  }
  .signatures { display: flex; gap: 18px; margin-top: 28px; page-break-inside: avoid; }
  .signatures > div { flex: 1; }
  .signatures span { display: block; font-size: 10px; color: #655b4d; margin-bottom: 4px; }
  .signatures strong { display: block; font-size: 11px; min-height: 18px; font-weight: 600; }
  .signatures i { display: block; border-bottom: 1px solid #8f8577; height: 30px; }
  .doc-footer {
    margin-top: 24px; padding-top: 9px; border-top: 1px solid #e2dbcf;
    display: flex; justify-content: space-between; gap: 12px; font-size: 9px; color: #857b6d;
  }
  @media print {
    body { background: #ffffff; }
    .toolbar { display: none !important; }
    .page { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="toolbar"><button type="button" onclick="window.print()">طباعة / حفظ PDF</button></div>
  <div class="page">
    <div class="doc-header">${brandHtml}${titleHtml}</div>
    ${body}
    <div class="doc-footer">
      <span>صدر هذا المستند إلكترونياً من ${esc(orgName)}</span>
      <span>${esc(nowText)}</span>
    </div>
  </div>
</body>
</html>`;
}

export function PrintShareBar(props: PrintShareBarProps) {
  const { job, org, workTypeName, paidTotal } = props;
  const showFinance = props.showFinance ?? true;
  const [popupError, setPopupError] = useState<string | null>(null);

  const openPrint = (kind: PrintKind) => {
    setPopupError(null);
    const win = window.open("", "_blank", "width=940,height=1040");
    if (!win) {
      setPopupError("تعذر فتح نافذة الطباعة. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مرة أخرى.");
      return;
    }
    win.document.open();
    win.document.write(buildDocumentHtml(kind, props));
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      try {
        win.print();
      } catch {
        // تظهر نافذة الطباعة أيضاً من زر الطباعة داخل المستند
      }
    }, 450);
  };

  const orgName = org?.org_name?.trim() || "لوحة إدارة الأعمال";
  const agreed = job.agreed_price !== null ? Number(job.agreed_price) : null;
  const remaining = agreed !== null ? Math.max(agreed - paidTotal, 0) : null;
  const lines = [
    orgName,
    `ملخص الطلب ${job.job_code}`,
    `العميل: ${job.customer_name}`,
    `نوع العمل: ${workTypeName}`,
    `الحالة: ${STATUS_LABELS[job.status]}`,
    job.initial_dimensions ? `المقاسات الأولية: ${job.initial_dimensions}` : "",
    job.final_dimensions ? `المقاسات النهائية: ${job.final_dimensions}` : "",
    agreed !== null ? `السعر المعتمد: ${formatCurrency(agreed)}` : "",
    job.budget !== null && agreed === null ? `الميزانية التقديرية: ${formatCurrency(job.budget)}` : "",
    showFinance && agreed !== null ? `المدفوع: ${formatCurrency(paidTotal)}` : "",
    showFinance && remaining !== null ? `المتبقي: ${formatCurrency(remaining)}` : "",
    job.due_date ? `تاريخ التسليم: ${formatDate(job.due_date)}` : "",
  ].filter(Boolean);

  const digits = job.customer_phone.replace(/\D/g, "");
  const waHref = `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;

  return (
    <div className="no-print">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => openPrint("quote")} className="btn btn-primary btn-sm sm:px-4 sm:py-2.5">
          <FileText className="h-4 w-4" />
          عرض السعر PDF
        </button>
        <button
          type="button"
          onClick={() => openPrint("work_order")}
          className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5"
        >
          <Printer className="h-4 w-4" />
          أمر الشغل PDF
        </button>
        {digits ? (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5"
            title="مشاركة ملخص الطلب عبر واتساب"
          >
            <MessageCircle className="h-4 w-4" />
            مشاركة واتساب
          </a>
        ) : (
          <span
            className="btn btn-secondary btn-sm cursor-not-allowed opacity-50 sm:px-4 sm:py-2.5"
            title="لا يوجد رقم جوال للعميل"
          >
            <MessageCircle className="h-4 w-4" />
            مشاركة واتساب
          </span>
        )}
      </div>
      {popupError && (
        <p className="mt-2 max-w-md rounded-xl border border-danger-400/25 bg-danger-500/10 px-3 py-2 text-[11px] leading-5 text-danger-400">
          {popupError}
        </p>
      )}
    </div>
  );
}
