/* eslint-disable @next/next/no-img-element */
import { Camera, ImageOff } from "lucide-react";
import { PHOTO_TYPE_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import type { JobPhotoWithUrl, PhotoType } from "@/lib/types";
import { EmptyState } from "@/components/ui/EmptyState";

const GROUPS: PhotoType[] = ["site", "before", "after"];

export function PhotosGallery({
  photos,
  jobCode,
}: {
  photos: JobPhotoWithUrl[];
  jobCode: string;
}) {
  if (photos.length === 0) {
    return (
      <EmptyState
        icon={Camera}
        compact
        title="لا توجد صور مرفقة"
        description="صور الموقع يرفعها المندوب عند إنشاء الطلب، وصور «قبل» و«بعد» يرفعها الفني أثناء التنفيذ."
      />
    );
  }

  return (
    <div className="space-y-6">
      {GROUPS.map((type) => {
        const group = photos.filter((photo) => photo.photo_type === type);
        if (group.length === 0) return null;
        return (
          <div key={type}>
            <div className="mb-3 flex items-center gap-2">
              <h3 className="text-xs font-semibold text-cream-100">{PHOTO_TYPE_LABELS[type]}</h3>
              <span className="rounded-full border border-cream-200/10 bg-cream-100/[0.04] px-2 py-0.5 text-[10px] text-cream-200/55">
                {group.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {group.map((photo) => (
                <figure
                  key={photo.id}
                  className="group overflow-hidden rounded-2xl border border-cream-200/[0.08] bg-ink-950/50"
                >
                  {photo.signedUrl ? (
                    <a
                      href={photo.signedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block aspect-[4/3] overflow-hidden bg-ink-950"
                      title="فتح الصورة بحجم كامل"
                    >
                      <img
                        src={photo.signedUrl}
                        alt={`${PHOTO_TYPE_LABELS[type]} - ${jobCode}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                      />
                    </a>
                  ) : (
                    <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 bg-ink-950 text-cream-200/30">
                      <ImageOff className="h-5 w-5" />
                      <span className="text-[10px]">الصورة غير متاحة</span>
                    </div>
                  )}
                  <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-[10px] text-cream-200/35">
                    <span>{PHOTO_TYPE_LABELS[type]}</span>
                    <span className="truncate">{formatDateTime(photo.created_at)}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
