import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  MutationCtx,
  QueryCtx,
} from "./_generated/server";
import { requireUser } from "./lib/auth";

export const MAX_PHOTOS = 5;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_LOOSE = 20;
const DAY = 24 * 60 * 60 * 1000;

function loosePhotos(ctx: MutationCtx, userId: Id<"users">) {
  return ctx.db
    .query("photos")
    .withIndex("by_user", (q) => q.eq("userId", userId).eq("attached", false))
    .take(MAX_LOOSE);
}

export const uploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if ((await loosePhotos(ctx, user._id)).length >= MAX_LOOSE) {
      throw new ConvexError("Too many unused photos. Try again tomorrow.");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

/**
 * Registers an uploaded file to the person who uploaded it. Returns null when
 * the file isn't a usable photo: throwing would undo deleting it.
 */
export const save = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const user = await requireUser(ctx);
    const known = await ctx.db
      .query("photos")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .unique();
    const file = await ctx.db.system.get("_storage", storageId);
    if (known || !file) throw new ConvexError("Photo not found.");
    // The app turns every photo into a JPEG before uploading, which also
    // strips the location a phone saves in it.
    if (file.contentType !== "image/jpeg" || file.size > MAX_BYTES) {
      await ctx.storage.delete(storageId);
      return null;
    }
    return await ctx.db.insert("photos", {
      storageId,
      userId: user._id,
      attached: false,
    });
  },
});

/**
 * Attaches photos to a tool or report. Only the uploader can use a photo, and
 * only once. Photos dropped from `current` are deleted.
 */
export async function attachPhotos(
  ctx: MutationCtx,
  user: Doc<"users">,
  next: Id<"photos">[],
  current: Id<"photos">[] = [],
) {
  if (next.length > MAX_PHOTOS) {
    throw new ConvexError(`Add up to ${MAX_PHOTOS} photos.`);
  }
  if (new Set(next).size !== next.length) {
    throw new ConvexError("The same photo was added twice.");
  }
  for (const id of next.filter((id) => !current.includes(id))) {
    const photo = await ctx.db.get("photos", id);
    if (!photo || photo.userId !== user._id || photo.attached) {
      throw new ConvexError("Photo not found. Add it again.");
    }
    await ctx.db.patch("photos", id, { attached: true });
  }
  for (const id of current.filter((id) => !next.includes(id))) {
    const photo = await ctx.db.get("photos", id);
    if (photo) await drop(ctx, photo);
  }
  return next;
}

async function drop(ctx: MutationCtx, photo: Doc<"photos">) {
  await ctx.storage.delete(photo.storageId);
  await ctx.db.delete("photos", photo._id);
}

export async function photoUrls(ctx: QueryCtx, ids: Id<"photos">[] = []) {
  const photos = await Promise.all(
    ids.map(async (id) => {
      const photo = await ctx.db.get("photos", id);
      const url = photo && (await ctx.storage.getUrl(photo.storageId));
      return url ? { id, url } : null;
    }),
  );
  return photos.filter((photo) => photo !== null);
}

/** Daily. Deletes photos that were uploaded but never used. */
export const cleanUp = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - DAY;
    const loose = await ctx.db
      .query("photos")
      .withIndex("by_attached", (q) =>
        q.eq("attached", false).lt("_creationTime", cutoff),
      )
      .take(200);
    for (const photo of loose) await drop(ctx, photo);

    // Uploads that were never registered, for example when a tab was closed.
    const files = await ctx.db.system
      .query("_storage")
      .withIndex("by_creation_time", (q) =>
        q.gt("_creationTime", cutoff - 2 * DAY).lt("_creationTime", cutoff),
      )
      .take(500);
    for (const file of files) {
      const known = await ctx.db
        .query("photos")
        .withIndex("by_storage", (q) => q.eq("storageId", file._id))
        .unique();
      if (!known) await ctx.storage.delete(file._id);
    }
  },
});
