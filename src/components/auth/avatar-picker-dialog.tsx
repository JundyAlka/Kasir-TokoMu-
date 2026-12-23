"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Loader2, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { AVATAR_TEMPLATES, ALLOWED_AVATAR_PATHS, compressAvatarFile } from "@/lib/avatars";
import { UserAvatar } from "@/components/auth/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type AvatarPickerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  userName: string;
  userEmail?: string | null;
  currentImage?: string | null;
  onSaved: (nextImage: string | null) => void;
};

export function AvatarPickerDialog({
  open,
  onOpenChange,
  userId,
  userName,
  userEmail,
  currentImage,
  onSaved,
}: AvatarPickerDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(currentImage ?? null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedImage(currentImage ?? null);
    }
  }, [open, currentImage]);

  const isCustomUpload = Boolean(selectedImage && !ALLOWED_AVATAR_PATHS.has(selectedImage));
  const selectedTemplate = selectedImage
    ? AVATAR_TEMPLATES.find((t) => t.src === selectedImage) ?? null
    : null;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setIsCompressing(true);
    try {
      const dataUrl = await compressAvatarFile(file);
      setSelectedImage(dataUrl);
      toast.success("Foto siap disimpan. Klik Simpan Avatar.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memproses foto.");
    } finally {
      setIsCompressing(false);
    }
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const res = await fetch("/api/users/me/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: selectedImage }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        image?: string | null;
        error?: string;
      } | null;

      if (!res.ok) {
        throw new Error(data?.error || "Gagal menyimpan avatar profil.");
      }

      const nextImage = data?.image ?? null;
      onSaved(nextImage);
      window.dispatchEvent(
        new CustomEvent("user-avatar-updated", {
          detail: { userId, image: nextImage },
        })
      );
      try {
        await authClient.getSession();
      } catch {
        // Ignore silent session refresh errors
      }
      toast.success("Avatar profil berhasil diperbarui.");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan avatar.");
    } finally {
      setIsSaving(false);
    }
  }

  const busy = isSaving || isCompressing;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-[28px] p-0 gap-0 overflow-hidden border-border/70">
        <DialogHeader className="p-5 sm:p-6 pb-4 bg-gradient-to-b from-primary/12 to-transparent border-b border-border/60 text-left">
          <DialogTitle className="font-heading text-xl flex items-center gap-2">
            <Camera className="size-5 text-primary" />
            <span>Ganti Avatar Profil</span>
          </DialogTitle>
          <DialogDescription>
            Pilih karakter avatar atau unggah foto dari perangkat Anda.
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Live Preview */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-primary/25 bg-primary/8 p-3.5">
            <UserAvatar
              name={userName}
              email={userEmail}
              image={selectedImage}
              size="xl"
              className="ring-2 ring-primary/30 shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-heading text-base font-bold text-foreground">
                {userName || "Akun Kasir"}
              </p>
              <p className="truncate text-xs text-muted-foreground mt-0.5">
                {selectedTemplate
                  ? `Template: ${selectedTemplate.label}`
                  : isCustomUpload
                    ? "Foto unggahan kustom"
                    : "Menggunakan inisial nama"}
              </p>
            </div>
          </div>

          {/* Template Grid */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Template Avatar
            </p>
            <div className="grid grid-cols-4 gap-2.5">
              {AVATAR_TEMPLATES.map((tpl) => {
                const isSelected = selectedImage === tpl.src;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={busy}
                    onClick={() => setSelectedImage(tpl.src)}
                    className={cn(
                      "group relative flex flex-col items-center gap-1 rounded-2xl border p-1.5 transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 ring-2 ring-primary/35"
                        : "border-border/70 bg-card hover:border-primary/50 hover:bg-primary/5"
                    )}
                    title={tpl.label}
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-border/50 bg-white">
                      <img
                        src={tpl.src}
                        alt={tpl.label}
                        className="size-full object-cover"
                      />
                    </div>
                    {isSelected && (
                      <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    )}
                    <span className="w-full truncate text-center text-[10px] font-medium text-muted-foreground group-hover:text-foreground">
                      {tpl.label}
                    </span>
                  </button>
                );
              })}

              {/* Custom Upload Tile */}
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed p-1.5 transition-colors",
                  isCustomUpload
                    ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/35"
                    : "border-border bg-muted/35 text-muted-foreground hover:border-primary/60 hover:bg-primary/5 hover:text-primary"
                )}
                title="Upload foto dari perangkat"
              >
                <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-background/80">
                  {isCompressing ? (
                    <Loader2 className="size-5 animate-spin text-primary" />
                  ) : (
                    <Upload className="size-5" />
                  )}
                </div>
                <span className="w-full truncate text-center text-[10px] font-semibold">
                  {isCompressing ? "Proses..." : "Upload"}
                </span>
              </button>
            </div>
          </div>

          {/* Explicit upload button row */}
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleFileChange(e)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 w-full rounded-xl gap-2 text-xs font-medium"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
            >
              {isCompressing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>{isCompressing ? "Memproses gambar..." : "Upload Foto dari Perangkat (JPG/PNG/WebP)"}</span>
            </Button>
          </div>
        </div>

        <DialogFooter className="px-5 sm:px-6 py-4 border-t border-border/60 bg-muted/25 flex-col-reverse sm:flex-row sm:justify-between gap-2">
          <div>
            {selectedImage ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full sm:w-auto h-9 rounded-xl text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                onClick={() => setSelectedImage(null)}
                disabled={busy}
              >
                <RotateCcw className="size-3.5" />
                Pakai Inisial
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none h-9 rounded-xl px-4 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              className="flex-1 sm:flex-none h-9 rounded-xl px-5 text-xs font-semibold gap-1.5"
              onClick={() => void handleSave()}
              disabled={busy}
            >
              {isSaving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              {isSaving ? "Menyimpan..." : "Simpan Avatar"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
