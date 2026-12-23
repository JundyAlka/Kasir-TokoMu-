export type AvatarTemplate = {
  id: string;
  label: string;
  src: string;
};

export const AVATAR_TEMPLATES: readonly AvatarTemplate[] = [
  { id: "hijab-pink", label: "Hijab Pink", src: "/avatars/hijab-pink.png" },
  { id: "hijab-cream", label: "Hijab Krem", src: "/avatars/hijab-cream.png" },
  { id: "hijab-purple", label: "Hijab Ungu", src: "/avatars/hijab-purple.png" },
  { id: "hijab-blue", label: "Hijab Biru", src: "/avatars/hijab-blue.png" },
  { id: "boy-brown", label: "Kasir Pria 1", src: "/avatars/boy-brown.png" },
  { id: "boy-dark", label: "Kasir Pria 2", src: "/avatars/boy-dark.png" },
  { id: "boy-light", label: "Kasir Pria 3", src: "/avatars/boy-light.png" },
] as const;

export const MAX_AVATAR_DATA_URL_LENGTH = 180_000;
export const ALLOWED_AVATAR_PATHS = new Set(AVATAR_TEMPLATES.map((t) => t.src));

const DATA_URL_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export function isValidAvatarValue(value: unknown): value is string | null {
  if (value === null || value === "") {
    return true;
  }
  if (typeof value !== "string") {
    return false;
  }
  if (ALLOWED_AVATAR_PATHS.has(value)) {
    return true;
  }
  return value.length <= MAX_AVATAR_DATA_URL_LENGTH && DATA_URL_IMAGE_RE.test(value);
}

export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, atau WebP).");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Ukuran file gambar maksimal 10 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = objectUrl;
    });

    const sourceSize = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (!sourceSize || sourceSize <= 0) {
      throw new Error("Dimensi gambar tidak valid.");
    }

    const sx = Math.floor(((img.naturalWidth || img.width) - sourceSize) / 2);
    const sy = Math.floor(((img.naturalHeight || img.height) - sourceSize) / 2);

    const canvas = document.createElement("canvas");
    const targetSize = 192;
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung pemrosesan gambar.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetSize, targetSize);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sourceSize, sourceSize, 0, 0, targetSize, targetSize);

    const webp = canvas.toDataURL("image/webp", 0.85);
    if (webp.startsWith("data:image/webp") && webp.length <= MAX_AVATAR_DATA_URL_LENGTH) {
      return webp;
    }

    const jpegHigh = canvas.toDataURL("image/jpeg", 0.82);
    if (jpegHigh.length <= MAX_AVATAR_DATA_URL_LENGTH) {
      return jpegHigh;
    }

    const jpegMed = canvas.toDataURL("image/jpeg", 0.68);
    if (jpegMed.length <= MAX_AVATAR_DATA_URL_LENGTH) {
      return jpegMed;
    }

    throw new Error("Ukuran gambar setelah dikompresi masih terlalu besar. Coba pilih foto lain.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
