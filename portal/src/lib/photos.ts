import { useEffect, useState } from "react";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "../firebase";

/**
 * Shrinks a photo to at most `maxDim` pixels on its long side and re-encodes
 * it as JPEG, so phone photos (often 3–8 MB) upload quickly. Falls back to
 * the original file if the browser can't decode it.
 */
export async function shrinkImage(file: File, maxDim = 1600, quality = 0.82): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob ?? file;
  } catch {
    return file;
  }
}

/** Uploads a progress photo and returns its storage path. */
export async function uploadProgressPhoto(uid: string, checkinId: string, pose: string, file: File): Promise<string> {
  const blob = await shrinkImage(file);
  const path = `progress/${uid}/${checkinId}/${pose}-${Date.now()}.jpg`;
  await uploadBytes(ref(storage, path), blob, { contentType: blob.type || "image/jpeg" });
  return path;
}

const urlCache = new Map<string, Promise<string>>();

/** Download URL for a storage path (cached for the page's lifetime). */
export function usePhotoUrl(path: string | null | undefined): { url: string | null; error: boolean } {
  const [state, setState] = useState<{ url: string | null; error: boolean }>({ url: null, error: false });
  useEffect(() => {
    if (!path) {
      setState({ url: null, error: false });
      return;
    }
    let live = true;
    let p = urlCache.get(path);
    if (!p) {
      p = getDownloadURL(ref(storage, path));
      urlCache.set(path, p);
      p.catch(() => urlCache.delete(path));
    }
    p.then(
      (url) => live && setState({ url, error: false }),
      () => live && setState({ url: null, error: true }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  return state;
}
