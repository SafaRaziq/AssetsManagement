"use client";

import { useState, useTransition } from "react";
import { ContextMenu } from "radix-ui";
import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import type { TFunction } from "@/lib/i18n";
import {
  deleteCategoryFolder, deleteEmptyBrandFolder, moveBrandFolder, newBrandFolder, newCategoryFolder,
  renameBrandFolder, renameCategoryFolder,
} from "@/app/(app)/assets/section/folder-actions";
import { MorphLoader } from "@/components/app/morph-loader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Folders that work like folders on a computer (Administrators and ICT Officers):
 *   - right-click a folder  -> Rename / Delete
 *   - right-click the empty space around the folders -> New folder
 *   - on a phone (no right-click): the "⋯" button on each folder, and the New folder button.
 * Each choice opens a small dialog; the work is done by the Server Actions in
 * app/(app)/assets/section/folder-actions.ts.
 *
 * What a folder is:
 *   kind "category"  a category of a section (IT assets › Laptop)
 *   kind "brand"     a brand inside a category (Laptop › Dell); brandId null = "No brand"
 */
export type FolderRef =
  | { kind: "category"; id: string; name: string; count: number }
  | { kind: "brand"; brandId: string | null; categoryId: string; name: string; count: number };

/** Which dialog is open. "move" = choose the brand the assets go to. */
type Dialogs = "rename" | "delete" | "move" | null;

/** Shared menu items (the right-click menu and the "⋯" menu show the same ones). */
function itemsFor(folder: FolderRef, t: TFunction) {
  const noBrand = folder.kind === "brand" && folder.brandId === null;
  return {
    rename: t(noBrand ? "Give these assets a brand…" : "Rename…"),
    renameDialog: (noBrand ? "move" : "rename") as Dialogs,
    // A brand folder with assets: delete = move them first. Empty folders are really deleted.
    deleteDialog: (folder.kind === "brand" && folder.count > 0 ? "move" : "delete") as Dialogs,
  };
}

/** One folder (the card is passed in as children) with its right-click and "⋯" menus. */
export function FolderWithMenu({ folder, brandNames, children }: {
  folder: FolderRef;
  /** Existing brands of this section: suggestions in the "move to" box. */
  brandNames?: string[];
  children: React.ReactNode;
}) {
  const t = useT();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const items = itemsFor(folder, t);

  return (
    <>
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild>
          <div className="relative">
            {children}
            {/* The "⋯" button: the same menu for touch screens (no right-click there). */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={t("Folder options for {name}", { name: folder.name })}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-muted-foreground opacity-60 hover:bg-accent hover:opacity-100 focus-visible:opacity-100">
                  <MoreHorizontal className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setDialog(items.renameDialog)}><Pencil /> {items.rename}</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setDialog(items.deleteDialog)}><Trash2 /> {t("Delete…")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className={menuClass}>
            <ContextMenu.Item className={itemClass} onSelect={() => setDialog(items.renameDialog)}>
              <Pencil className="size-4" /> {items.rename}
            </ContextMenu.Item>
            <ContextMenu.Item className={`${itemClass} text-destructive`} onSelect={() => setDialog(items.deleteDialog)}>
              <Trash2 className="size-4" /> {t("Delete…")}
            </ContextMenu.Item>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>

      {dialog === "rename" && <RenameDialog folder={folder} onClose={() => setDialog(null)} />}
      {dialog === "move" && folder.kind === "brand" && (
        <MoveDialog folder={folder} brandNames={brandNames ?? []} onClose={() => setDialog(null)} />
      )}
      {dialog === "delete" && <DeleteDialog folder={folder} onClose={() => setDialog(null)} />}
    </>
  );
}

/**
 * The grid of folders: right-click on the empty space offers "New folder",
 * and a visible "New folder" button does the same.
 */
export function FolderGrid({ kind, section, children }: {
  /** What a new folder is: a category (section page) or a brand (category page). */
  kind: "category" | "brand";
  section: string;
  children: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{t("Tip: right-click a folder to rename or delete it, or the empty space for a new folder.")}</p>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}><FolderPlus /> {t("New folder")}</Button>
      </div>
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild>
          <div className="grid min-h-40 content-start gap-4 rounded-xl sm:grid-cols-2 lg:grid-cols-3">{children}</div>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className={menuClass}>
            <ContextMenu.Item className={itemClass} onSelect={() => setOpen(true)}>
              <FolderPlus className="size-4" /> {t("New folder…")}
            </ContextMenu.Item>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      {open && <NewFolderDialog kind={kind} section={section} onClose={() => setOpen(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The dialogs
// ---------------------------------------------------------------------------

/** Runs a Server Action, shows its error, closes the dialog when it worked. */
function useRun(onClose: () => void) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<{ error?: string }>) => startTransition(async () => {
    const result = await action();
    if (result.error) setError(result.error);
    else onClose();
  });
  return { pending, error, run };
}

function NameDialog({ title, description, label, initial, submitText, list, onSubmit, onClose, pending, error }: {
  title: string; description: string; label: string; initial: string; submitText: string;
  /** Optional suggestions (a <datalist>). */
  list?: string[];
  onSubmit: (name: string) => void; onClose: () => void; pending: boolean; error: string | null;
}) {
  const t = useT();
  const [name, setName] = useState(initial);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit(name); }}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="folder-name">{label}</Label>
            <Input id="folder-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={100}
              list={list?.length ? "folder-names" : undefined} onFocus={(e) => e.target.select()} />
            {list?.length ? <datalist id="folder-names">{list.map((n) => <option key={n} value={n} />)}</datalist> : null}
            {error && <p className="text-sm text-destructive">{t(error)}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending && <MorphLoader size="sm" tone="current" />} {submitText}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewFolderDialog({ kind, section, onClose }: { kind: "category" | "brand"; section: string; onClose: () => void }) {
  const t = useT();
  const { pending, error, run } = useRun(onClose);
  return (
    <NameDialog title={t("New folder")} label={t(kind === "category" ? "Category name" : "Brand name")} initial=""
      description={t(kind === "category"
        ? "A new category in this group, e.g. Tablet. It also appears in Master data → Categories."
        : "A new brand for this group, e.g. Acer. It shows as an empty folder until an asset uses it.")}
      submitText={t("Create")} pending={pending} error={error} onClose={onClose}
      onSubmit={(name) => run(() => (kind === "category" ? newCategoryFolder(section, name) : newBrandFolder(section, name)))} />
  );
}

function RenameDialog({ folder, onClose }: { folder: FolderRef; onClose: () => void }) {
  const t = useT();
  const { pending, error, run } = useRun(onClose);
  return (
    <NameDialog title={t('Rename "{name}"', { name: folder.name })} label={t("New name")} initial={folder.name} submitText={t("Rename")}
      description={t(folder.kind === "category"
        ? "Renames the category everywhere (asset pages, reports, Master data)."
        : "Renames the brand everywhere it is used, also in other categories.")}
      pending={pending} error={error} onClose={onClose}
      onSubmit={(name) => run(() => (folder.kind === "category"
        ? renameCategoryFolder(folder.id, name)
        : renameBrandFolder(folder.brandId!, name)))} />
  );
}

/** Move the assets of a brand folder (or No brand) to another brand: typed or picked. */
function MoveDialog({ folder, brandNames, onClose }: {
  folder: Extract<FolderRef, { kind: "brand" }>; brandNames: string[]; onClose: () => void;
}) {
  const t = useT();
  const { pending, error, run } = useRun(onClose);
  const noBrand = folder.brandId === null;
  const n = t(folder.count === 1 ? "{n} asset" : "{n} assets", { n: folder.count });
  return (
    <NameDialog
      title={noBrand ? t("Give these assets a brand") : t('Delete folder "{name}"', { name: folder.name })}
      description={noBrand
        ? t('The {n} without a brand move into this brand (a new brand is made if it does not exist yet). The "No brand" folder then disappears.', { n })
        : t('This folder still has {n}. Choose the brand they move to (type a new one or pick one); their models move with them. "{name}" stays in Master data.', { n, name: folder.name })}
      label={t("Brand")} initial="" submitText={t(noBrand ? "Move assets" : "Move and delete folder")}
      list={brandNames.filter((b) => b !== folder.name)}
      pending={pending} error={error} onClose={onClose}
      onSubmit={(name) => run(() => moveBrandFolder(folder.categoryId, folder.brandId, name))} />
  );
}

/** Delete an empty folder (a category, or a brand that no asset uses). */
function DeleteDialog({ folder, onClose }: { folder: FolderRef; onClose: () => void }) {
  const t = useT();
  const { pending, error, run } = useRun(onClose);
  const blocked = folder.kind === "category" && folder.count > 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Delete folder "{name}"?', { name: folder.name })}</DialogTitle>
          <DialogDescription>
            {blocked
              ? t("This category still has {n} assets. Move them to another category first (Edit the assets), or switch the category off in Master data → Categories.", { n: folder.count })
              : t(folder.kind === "category"
                ? "The category is deleted. This cannot be undone."
                : "The brand is deleted from Master data. This cannot be undone.")}
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t(blocked ? "OK" : "Cancel")}</Button>
          {!blocked && (
            <Button variant="destructive" disabled={pending} onClick={() => run(() => (folder.kind === "category"
              ? deleteCategoryFolder(folder.id)
              : deleteEmptyBrandFolder(folder.brandId!)))}>
              {pending && <MorphLoader size="sm" tone="current" />} {t("Delete")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Same look as the drop-down menus (components/ui/dropdown-menu.tsx).
const menuClass = "z-50 min-w-48 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95";
const itemClass = "relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground";
