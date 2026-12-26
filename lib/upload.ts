import { formatFileSize } from "./format";
import type { AppSupabaseClient } from "./supabase/server";
import type { PhotoType } from "./types";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10MB
export const MAX_LOGO_BYTES = 3 * 1024 * 1024; // 3MB
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5MB

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function extensionForMime(mime: string): string | null {
  return MIME_EXTENSIONS[mime.toLowerCase()] ?? null;
}

export function isFileLike(value: FormDataEntryValue | null | undefined): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrayBuffer" in value &&
    "size" in value &&
    "type" in value
  );
}

export function collectImageFiles(
  formData: FormData,
  field: string,
  maxFiles: number,
  maxBytes = MAX_PHOTO_BYTES,
): { files: File[]; error?: string } {
  const raw = formData.getAll(field).filter(isFileLike).filter((f) => f.size > 0);
  if (raw.length > maxFiles) {
    return { files: [], error: `الحد الأقصى ${maxFiles} صور في المرة الواحدة.` };
  }
  for (const file of raw) {
    if (!extensionForMime(file.type)) {
      return { files: [], error: "نوع الملف غير مدعوم. المسموح: JPG أو PNG أو WEBP." };
    }
    if (file.size > maxBytes) {
      return { files: [], error: `حجم الصورة أكبر من الحد المسموح (${formatFileSize(maxBytes)}).` };
    }
  }
  return { files: raw };
}

export type UploadPhotosResult = {
  uploaded: number;
  failed: number;
  firstError?: string;
};

/** رفع صور إلى bucket ‏job-photos ثم تسجيلها في جدول job_photos. */
export async function uploadJobPhotos(
  supabase: AppSupabaseClient,
  options: {
    jobId: string;
    files: File[];
    photoType: PhotoType;
    userId: string;
  },
): Promise<UploadPhotosResult> {
  const { jobId, files, photoType, userId } = options;
  let uploaded = 0;
  let failed = 0;
  let firstError: string | undefined;

  for (const file of files) {
    const ext = extensionForMime(file.type);
    if (!ext) {
      failed += 1;
      firstError ??= "نوع ملف غير مدعوم";
      continue;
    }

    const path = `${jobId}/${photoType}/${crypto.randomUUID()}.${ext}`;
    try {
      const buffer = await file.arrayBuffer();
      const { error: uploadError } = await supabase.storage.from("job-photos").upload(path, buffer, {
        contentType: file.type,
        upsert: false,
        cacheControl: "3600",
      });
      if (uploadError) {
        failed += 1;
        firstError ??= uploadError.message;
        continue;
      }

      const { error: dbError } = await supabase.from("job_photos").insert({
        job_id: jobId,
        photo_type: photoType,
        storage_path: path,
        uploaded_by: userId,
      });
      if (dbError) {
        await supabase.storage.from("job-photos").remove([path]);
        failed += 1;
        firstError ??= dbError.message;
        continue;
      }
      uploaded += 1;
    } catch (err) {
      failed += 1;
      firstError ??= err instanceof Error ? err.message : "فشل رفع الصورة";
    }
  }

  return { uploaded, failed, firstError };
}
