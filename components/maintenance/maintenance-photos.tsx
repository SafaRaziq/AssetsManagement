"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, ImagePlus, Lock, Trash2 } from "lucide-react";
import { addMaintenancePhoto, deleteMaintenancePhoto, moveMaintenancePhoto } from "@/app/(app)/maintenance/actions";
import { MorphLoader } from "@/components/app/morph-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/format";
import {
  MAX_PHOTOS_PER_STAGE, PHOTO_MAX_SIDE, PHOTO_STAGE_INFO, PHOTO_STAGES, type PhotoStage,
} from "@/lib/maintenance";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

export type JobPhoto = {
  id: string;
  stage: PhotoStage;
  url: string;
  createdAt: string;
  uploadedBy: string | null;
};

type Props = {
  jobId: string;
  photos: JobPhoto[];
  /** The stage that fits the job's status now: highlighted as "Now". */
  currentStage: PhotoStage;
  /** Administrator / ICT Officer: may add and move photos. */
  canUpload: boolean;
  /** May delete: Administrator always, ICT Officer only while the job is open. */
  canDelete: boolean;
};

/**
 * The photo board of a maintenance job: three columns, Before / During / After.
 *
 * Adding photos is made easy:
 *  - click (or tap) "Add photos" in a column: choose several photos at once; on
 *    a phone you can also take them with the camera straight away
 *  - or drag photos from the computer onto a column
 *  - each photo is made smaller in the browser first (longest side 1600 px, JPG),
 *    so even big phone pictures upload quickly, then sent one by one
 *  - while uploading you already see the picture, with a spinner on it
 * Click a photo to see it large; there it can be moved to another stage or deleted.
 */
export function MaintenancePhotos({ jobId, photos, currentStage, canUpload, canDelete }: Props) {
  const [open, setOpen] = useState<JobPhoto | null>(null);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        {PHOTO_STAGES.map((stage) => (
          <StageColumn key={stage} stage={stage} jobId={jobId} isNow={stage === currentStage}
            photos={photos.filter((p) => p.stage === stage)} canUpload={canUpload} onOpen={setOpen} />
        ))}
      </div>
      <PhotoViewer photo={open} onClose={() => setOpen(null)} canMove={canUpload} canDelete={canDelete} />
    </>
  );
}

// ---------------------------------------------------------------------------
// One column (one stage)
// ---------------------------------------------------------------------------
type Uploading = { key: string; preview: string };

function StageColumn({ stage, jobId, isNow, photos, canUpload, onOpen }: {
  stage: PhotoStage; jobId: string; isNow: boolean; photos: JobPhoto[]; canUpload: boolean;
  onOpen: (photo: JobPhoto) => void;
}) {
  const t = useT();
  const info = PHOTO_STAGE_INFO[stage];
  const stageLabel = t(info.label);
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<Uploading[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const free = MAX_PHOTOS_PER_STAGE - photos.length - uploading.length;

  /** Shrink and upload the chosen files, one after the other. */
  async function upload(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    const problems: string[] = [];
    if (images.length < files.length) problems.push(t("Only pictures can be added."));
    if (images.length > free) problems.push(t("Only {n} more photo(s) fit in \"{stage}\" (max {max}).", { n: Math.max(free, 0), stage: stageLabel, max: MAX_PHOTOS_PER_STAGE }));
    const chosen = images.slice(0, Math.max(free, 0));
    setErrors([...problems]); // a copy: problems keeps growing below

    // Show every chosen picture straight away, with a spinner on it.
    const queue = chosen.map((file) => ({ file, key: crypto.randomUUID(), preview: URL.createObjectURL(file) }));
    setUploading((u) => [...u, ...queue.map(({ key, preview }) => ({ key, preview }))]);

    for (const item of queue) {
      try {
        const photo = await shrinkPhoto(item.file);
        const form = new FormData();
        form.set("jobId", jobId);
        form.set("stage", stage);
        form.set("photo", photo, "photo.jpg");
        const result = await addMaintenancePhoto(form);
        if (result.error) problems.push(`${item.file.name}: ${t(result.error)}`);
      } catch {
        problems.push(`${item.file.name}: ${t("this picture could not be read. Use a JPG or PNG photo.")}`);
      }
      // Done (or failed): remove its placeholder. The real photo arrives with the page refresh.
      setUploading((u) => u.filter((x) => x.key !== item.key));
      URL.revokeObjectURL(item.preview);
    }
    setErrors([...problems]);
  }

  return (
    <section
      aria-label={t("{stage} photos", { stage: stageLabel })}
      className={cn("grid content-start gap-3 rounded-xl border bg-card p-4 transition-colors",
        isNow && "ring-2 ring-primary/60", dragOver && "border-primary bg-primary/5")}
      // Drag & drop: photos dragged onto the column are added to this stage.
      onDragOver={(e) => { if (canUpload) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!canUpload) return;
        e.preventDefault();
        setDragOver(false);
        upload([...e.dataTransfer.files]);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={cn("border-transparent text-sm", info.color)}>{stageLabel}</Badge>
          {isNow && <span className="text-xs font-medium text-primary">← {t("now")}</span>}
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{photos.length}/{MAX_PHOTOS_PER_STAGE}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t(info.hint)}</p>

      <div className="grid grid-cols-3 gap-2">
        {photos.map((p) => (
          <button key={p.id} type="button" onClick={() => onOpen(p)}
            className="group relative aspect-square overflow-hidden rounded-lg border bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            title={t("Open photo")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */}
            <img src={p.url} alt={t("{stage} photo", { stage: stageLabel })} className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
          </button>
        ))}
        {uploading.map((u) => (
          <div key={u.key} className="relative aspect-square overflow-hidden rounded-lg border">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
            <img src={u.preview} alt="Uploading" className="size-full object-cover opacity-50" />
            <MorphLoader className="absolute inset-0 m-auto" />
          </div>
        ))}
        {canUpload && free > 0 && (
          // The big "Add photos" tile. On phones, accept="image/*" offers "Take photo" and the gallery.
          <button type="button" onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs text-muted-foreground transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary">
            <ImagePlus className="size-6" />
            {t("Add photos")}
          </button>
        )}
      </div>

      {canUpload && (
        <>
          <input ref={input} type="file" accept="image/*" multiple hidden
            onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
          {photos.length === 0 && uploading.length === 0 && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Camera className="size-3.5" /> {t("Tap to take or choose photos, or drag them here.")}
            </p>
          )}
        </>
      )}
      {!canUpload && photos.length === 0 && <p className="text-xs text-muted-foreground">{t("No photos yet.")}</p>}
      {errors.length > 0 && (
        <ul role="alert" className="grid gap-1 text-xs text-destructive">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// The large view of one photo (+ move / delete)
// ---------------------------------------------------------------------------
function PhotoViewer({ photo, onClose, canMove, canDelete }: {
  photo: JobPhoto | null; onClose: () => void; canMove: boolean; canDelete: boolean;
}) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function run(action: () => Promise<{ error?: string }>) {
    setError("");
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else onClose();
    });
  }

  return (
    <Dialog open={photo !== null} onOpenChange={(isOpen) => { if (!isOpen) { setError(""); onClose(); } }}>
      <DialogContent className="sm:max-w-3xl">
        {photo && (
          <>
            <DialogTitle>{t("{stage} photo", { stage: t(PHOTO_STAGE_INFO[photo.stage].label) })}</DialogTitle>
            <DialogDescription>
              {t("Added {when}", { when: formatDateTime(photo.createdAt) })}
              {photo.uploadedBy ? ` · ${t("by {name}", { name: photo.uploadedBy })}` : ""}
            </DialogDescription>
            {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */}
            <img src={photo.url} alt={t("{stage} photo", { stage: t(PHOTO_STAGE_INFO[photo.stage].label) })}
              className="max-h-[65vh] w-full rounded-lg bg-muted object-contain" />
            <div className="flex flex-wrap items-center gap-2">
              {canMove && (
                <>
                  <span className="text-sm text-muted-foreground">{t("Move to:")}</span>
                  {PHOTO_STAGES.filter((s) => s !== photo.stage).map((s) => (
                    <Button key={s} size="sm" variant="outline" disabled={pending}
                      onClick={() => run(() => moveMaintenancePhoto(photo.id, s))}>
                      {t(PHOTO_STAGE_INFO[s].label)}
                    </Button>
                  ))}
                </>
              )}
              {canDelete ? (
                <Button size="sm" variant="destructive" className="ml-auto" disabled={pending}
                  onClick={() => { if (confirm(t("Delete this photo?"))) run(() => deleteMaintenancePhoto(photo.id)); }}>
                  {pending ? <MorphLoader size="sm" tone="current" /> : <Trash2 />} {t("Delete")}
                </Button>
              ) : canMove && (
                <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                  <Lock className="size-3.5" /> {t("Job finished: kept as evidence")}
                </span>
              )}
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Make a photo smaller before uploading: longest side at most PHOTO_MAX_SIDE
 * pixels, saved as JPG (quality 82%). A 5 MB phone photo becomes about 300 KB.
 * imageOrientation "from-image" keeps photos taken upright the right way up.
 */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/jpeg", 0.82));
}
