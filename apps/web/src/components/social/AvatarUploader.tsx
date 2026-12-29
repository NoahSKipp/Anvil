import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { UserAvatar } from "../layout/AppShell";
import { ImageCropModal } from "../ui/ImageCropModal";
import { Button } from "../ui/primitives";

export async function resizeImageToDataUrl(
  file: File,
  maxDim: number,
  quality = 0.82
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unsupported image format"));
    el.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL("image/jpeg", quality);
}

export async function resizePhotoDataUrl(file: File, maxDim = 960): Promise<string> {
  return resizeImageToDataUrl(file, maxDim, 0.8);
}

export function AvatarUploader({
  name,
  value,
  onChange,
  size = "lg",
}: {
  name?: string | null;
  value: string | null | undefined;
  onChange: (nextDataUrl: string | null) => void;
  size?: "md" | "lg";
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);

  return (
    <div className="flex items-center gap-4">
      <UserAvatar name={name} avatarUrl={value} size={size} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => inputRef.current?.click()}
        >
          <Camera className="w-3.5 h-3.5" />
          {value ? "Change Photo" : "Upload Photo"}
        </Button>
        {value && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange(null)}
          >
            <Trash2 className="w-3.5 h-3.5 text-danger" /> Remove
          </Button>
        )}
      </div>
      <ImageCropModal
        file={file}
        round
        longest={256}
        onCancel={() => setFile(null)}
        onDone={(url) => {
          setFile(null);
          onChange(url);
        }}
      />
    </div>
  );
}
