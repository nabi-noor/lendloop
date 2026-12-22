"use client";

import { useMutation } from "convex/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Photo } from "./tool-picture";
import { FieldError, messageOf } from "./ui";

export const MAX_PHOTOS = 5;
const MAX_SIDE = 1600;

type Item = { key: string; url: string; id: Id<"photos"> | null };

/** Redraws the photo smaller. This also drops the location phones save in it. */
async function shrink(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
}

/** Photos upload as soon as they're picked, so saving the form stays quick. */
export function usePhotos(initial: { id: Id<"photos">; url: string }[] = []) {
  const uploadUrl = useMutation(api.photos.uploadUrl);
  const save = useMutation(api.photos.save);
  const [items, setItems] = useState<Item[]>(
    initial.map((photo) => ({ ...photo, key: photo.id })),
  );
  const [error, setError] = useState<string>();

  async function upload(file: File) {
    const photo = await shrink(file);
    if (!photo) {
      setError(`Couldn't open ${file.name}. Try a JPEG or PNG.`);
      return;
    }
    const key = crypto.randomUUID();
    const url = URL.createObjectURL(photo);
    setItems((now) => [...now, { key, url, id: null }]);
    try {
      const response = await fetch(await uploadUrl(), {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: photo,
      });
      if (!response.ok) throw new Error("Upload failed");
      const { storageId } = await response.json();
      const id = await save({ storageId });
      if (!id) throw new Error("Photo refused");
      setItems((now) =>
        now.map((item) => (item.key === key ? { ...item, id } : item)),
      );
    } catch (cause) {
      setItems((now) => now.filter((item) => item.key !== key));
      setError(messageOf(cause, `Couldn't upload ${file.name}. Try again.`));
    }
  }

  return {
    items,
    error,
    ids: items.flatMap((item) => (item.id ? [item.id] : [])),
    uploading: items.some((item) => !item.id),
    add: async (files: File[]) => {
      const room = MAX_PHOTOS - items.length;
      setError(
        files.length > room
          ? `You can add up to ${MAX_PHOTOS} photos.`
          : undefined,
      );
      await Promise.all(files.slice(0, room).map(upload));
    },
    remove: (key: string) => {
      setItems((now) => now.filter((item) => item.key !== key));
      setError(undefined);
    },
  };
}

export function PhotoPicker({
  photos,
  label,
  hint,
}: {
  photos: ReturnType<typeof usePhotos>;
  label: string;
  hint: string;
}) {
  return (
    <fieldset>
      <legend className="font-medium">
        {label} <span className="font-normal text-muted">{hint}</span>
      </legend>
      <ul className="mt-2 flex flex-wrap gap-2">
        <AnimatePresence initial={false}>
          {photos.items.map((item, index) => (
            <motion.li
              key={item.key}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="relative size-24 overflow-hidden rounded-xl bg-well"
            >
              <Photo src={item.url} alt={`Photo ${index + 1}`} />
              {!item.id && (
                <span
                  role="status"
                  className="absolute inset-0 grid place-items-center bg-paper/70"
                >
                  <span className="sr-only">Uploading</span>
                  <span className="size-6 animate-spin rounded-full border-3 border-brand border-r-transparent" />
                </span>
              )}
              <button
                type="button"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => photos.remove(item.key)}
                className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-ink text-white"
              >
                <svg
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  className="size-3 stroke-current stroke-2"
                >
                  <path d="M2 2l8 8M10 2l-8 8" />
                </svg>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
        {photos.items.length < MAX_PHOTOS && (
          <li>
            <label className="grid size-24 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line-strong text-center text-sm font-semibold text-brand transition-colors hover:border-brand hover:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-brand">
              Add photo
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(event) => {
                  void photos.add([...(event.target.files ?? [])]);
                  // So the same file can be picked again after removing it.
                  event.target.value = "";
                }}
              />
            </label>
          </li>
        )}
      </ul>
      <FieldError>{photos.error}</FieldError>
    </fieldset>
  );
}
