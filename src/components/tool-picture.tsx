import type { ReactNode } from "react";
import type { Category } from "@/lib/format";

/** Drawings for tools without a photo, on a 120 by 100 canvas. */
const art = {
  drill: (
    <>
      <rect x="24" y="22" width="52" height="25" rx="8" fill="#1f7a8c" />
      <rect x="24" y="22" width="13" height="25" rx="6" fill="#155766" />
      <path d="M42 29h20M42 35h20" stroke="#155766" strokeWidth="2.5" />
      <path d="M76 26h9l5 5v7l-5 5h-9z" fill="#3b4a54" />
      <path d="M90 33h20l3 1.5-3 1.5H90z" fill="#9aa7b0" />
      <path d="M36 47h22l-6 28H31z" fill="#1f7a8c" />
      <path d="M56 50h7c0 8-3 11-9 11z" fill="#e8622c" />
      <rect x="22" y="73" width="40" height="15" rx="4" fill="#3b4a54" />
      <rect x="28" y="78" width="12" height="4" rx="2" fill="#7bd19a" />
    </>
  ),
  hammer: (
    <g transform="rotate(38 60 50)">
      <rect x="55" y="30" width="11" height="62" rx="5" fill="#c98a4b" />
      <rect x="55" y="62" width="11" height="30" rx="5" fill="#b03a2e" />
      <path d="M36 14h36c9 0 14 5 17 12-6-3-11-3-17 3v3H36z" fill="#5b6b78" />
      <rect x="30" y="11" width="11" height="24" rx="3" fill="#43525e" />
    </g>
  ),
  cutter: (
    <>
      <rect x="12" y="72" width="96" height="11" rx="3" fill="#43525e" />
      <rect x="20" y="58" width="80" height="14" fill="#e9dfd2" />
      <path d="M46 58v14M73 58v14" stroke="#c9b9a4" strokeWidth="2" />
      <rect x="14" y="34" width="6" height="40" fill="#8a98a3" />
      <rect x="100" y="34" width="6" height="40" fill="#8a98a3" />
      <path d="M14 38h92M14 45h92" stroke="#a9b5be" strokeWidth="4" />
      <rect x="50" y="32" width="22" height="19" rx="4" fill="#d9482b" />
      <path d="M66 34 90 12" stroke="#43525e" strokeWidth="6" />
      <path
        d="M84 18 94 8"
        stroke="#d9482b"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle cx="61" cy="54" r="6" fill="#5b6b78" />
    </>
  ),
  shears: (
    <>
      <path d="m56 56 24-46 6 5-21 46z" fill="#9aa7b0" />
      <path d="M64 56 40 10l-6 5 21 46z" fill="#b9c4cb" />
      <circle cx="60" cy="56" r="4" fill="#43525e" />
      <path
        d="M56 60 42 72a11 11 0 1 0 7 7zM64 60l14 12a11 11 0 1 1-7 7z"
        fill="none"
        stroke="#d9482b"
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </>
  ),
  trimmer: (
    <g transform="rotate(-14 60 50)">
      <path d="M52 48h60l4 4-4 4H52z" fill="#9aa7b0" />
      <path
        d="M56 48v-5m8 5v-5m8 5v-5m8 5v-5m8 5v-5m8 5v-5m8 5v-5M56 56v5m8-5v5m8-5v5m8-5v5m8-5v5m8-5v5m8-5v5"
        stroke="#6d7c87"
        strokeWidth="3.5"
      />
      <path d="M14 40h26l14 6v14H20c-6 0-10-4-10-10z" fill="#e07b1a" />
      <path
        d="M22 40c0-14 22-14 24 2"
        fill="none"
        stroke="#3b4a54"
        strokeWidth="6"
      />
      <path
        d="M50 38v28"
        stroke="#3b4a54"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M20 50h14" stroke="#a85708" strokeWidth="3" />
    </g>
  ),
  mixer: (
    <>
      <path d="M28 80h64a5 5 0 0 1 5 5v3H23v-3a5 5 0 0 1 5-5z" fill="#a82f3c" />
      <path d="M28 44h17v38H28z" fill="#c93f4e" />
      <path
        d="M26 20h54a14 14 0 0 1 0 28H32c-9 0-14-6-14-14s3-14 8-14z"
        fill="#d94f5e"
      />
      <circle cx="84" cy="34" r="5" fill="#f3d5d8" />
      <path
        d="M30 29h32"
        stroke="#f0a3ac"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M72 48v12" stroke="#7d8a94" strokeWidth="5" />
      <path d="M52 58h42c0 13-7 21-16 21H68c-9 0-16-8-16-21z" fill="#b9c4cb" />
      <path
        d="M50 57h46"
        stroke="#93a1ab"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  tent: (
    <>
      <ellipse cx="60" cy="83" rx="54" ry="6" fill="#7aa35a" />
      <path d="M42 24 78 24l32 58H10z" fill="#ef8a3c" />
      <path d="M42 24 10 82h58z" fill="#e0702a" />
      <path d="M42 24 26 82h28z" fill="#5c2a12" />
      <path d="M42 24 26 82h8z" fill="#f9c08d" />
      <path d="M42 24 54 82h-6z" fill="#f9c08d" />
      <path d="M78 24 116 84M42 24 4 84" stroke="#8a5a2b" strokeWidth="1.5" />
    </>
  ),
  stove: (
    <>
      <path d="M18 18h84v28H18z" fill="#2f6f4f" />
      <path d="M24 24h72v18H24z" fill="#3c8a63" />
      <rect x="14" y="54" width="92" height="28" rx="4" fill="#2f6f4f" />
      <path d="M20 54h34M66 54h34" stroke="#2b3640" strokeWidth="6" />
      <path
        d="M28 50c0-5 4-5 3-10 5 3 7 6 6 10zM42 50c0-4 2-4 2-8 4 3 5 5 4 8zM76 50c0-5 4-5 3-10 5 3 7 6 6 10z"
        fill="#3d9be0"
      />
      <circle cx="38" cy="69" r="6" fill="#e6ece8" />
      <circle cx="82" cy="69" r="6" fill="#e6ece8" />
      <path d="M38 69v-5M82 69l4-3" stroke="#2b3640" strokeWidth="2.5" />
      <path d="M22 82v6M98 82v6" stroke="#2b3640" strokeWidth="6" />
    </>
  ),
  washer: (
    <>
      <path d="M38 20h20v14H38z" fill="none" stroke="#3b4a54" strokeWidth="5" />
      <rect x="26" y="30" width="44" height="46" rx="7" fill="#f2c230" />
      <rect x="26" y="52" width="44" height="12" fill="#3b4a54" />
      <circle cx="48" cy="42" r="6" fill="#3b4a54" />
      <circle cx="35" cy="79" r="10" fill="#3b4a54" />
      <circle cx="35" cy="79" r="4" fill="#9aa7b0" />
      <path
        d="M70 58c16 0 6 26 20 24 8-1 7-14 6-24"
        fill="none"
        stroke="#3b4a54"
        strokeWidth="4"
      />
      <path
        d="M92 60h9l-2-16h-4zM96 46 90 22"
        fill="#3b4a54"
        stroke="#3b4a54"
        strokeWidth="4"
      />
      <path
        d="m88 17-9-8M91 15 88 4M94 17l5-11"
        stroke="#4aa8d8"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  ladder: (
    <>
      <path
        d="M46 26h30M44 40h33M42 54h37M40 68h41M38 82h45"
        stroke="#7f8e99"
        strokeWidth="5"
      />
      <path
        d="M48 8 36 94M73 8l12 86"
        stroke="#e39a2d"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M36.5 90 36 94M84.5 90l.5 4"
        stroke="#3b4a54"
        strokeWidth="9"
        strokeLinecap="round"
      />
    </>
  ),
  toolbox: (
    <>
      <path
        d="M44 32V22a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v10"
        fill="none"
        stroke="#3b4a54"
        strokeWidth="6"
      />
      <rect x="16" y="32" width="88" height="50" rx="7" fill="#c93f2e" />
      <path d="M16 52h88" stroke="#8f2a1d" strokeWidth="4" />
      <rect x="32" y="46" width="12" height="13" rx="2" fill="#e9c46a" />
      <rect x="76" y="46" width="12" height="13" rx="2" fill="#e9c46a" />
    </>
  ),
} satisfies Record<string, ReactNode>;

type Art = keyof typeof art;

const byCategory: Record<Category, { art: Art; tint: string }> = {
  "power-tools": { art: "drill", tint: "#d8ebf1" },
  "hand-tools": { art: "hammer", tint: "#ece6dd" },
  garden: { art: "shears", tint: "#e2f0d6" },
  kitchen: { art: "mixer", tint: "#fbe3e4" },
  camping: { art: "tent", tint: "#e0eedd" },
  cleaning: { art: "washer", tint: "#dcebf8" },
  other: { art: "toolbox", tint: "#f0e9f3" },
};

// Common tools that don't look like the rest of their category.
const byName: [RegExp, Art][] = [
  [/ladder/i, "ladder"],
  [/stove|burner/i, "stove"],
  [/trimmer/i, "trimmer"],
  [/tile/i, "cutter"],
];

/** The tool's photo, or a drawing of its kind. Fills its frame. */
export function ToolPicture({
  name,
  category,
  photo,
  className = "",
}: {
  name: string;
  category: Category;
  photo?: string | null;
  className?: string;
}) {
  const fallback = byCategory[category];
  const drawing =
    byName.find(([pattern]) => pattern.test(name))?.[1] ?? fallback.art;
  return (
    <div
      className={`overflow-hidden ${className}`}
      style={{ background: fallback.tint }}
    >
      {photo ? (
        <Photo src={photo} alt={name} />
      ) : (
        <svg
          viewBox="-12 -10 144 120"
          aria-hidden="true"
          className="size-full transition-transform duration-300 group-hover:scale-105"
        >
          {art[drawing]}
        </svg>
      )}
    </div>
  );
}

export function Photo({ src, alt }: { src: string; alt: string }) {
  return (
    // Already resized before upload, and served from Convex.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
    />
  );
}

/** Small photos that open full size in a new tab. */
export function PhotoStrip({
  photos,
  label,
}: {
  photos: { id: string; url: string }[];
  label: string;
}) {
  if (photos.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {photos.map((photo, index) => (
        <li key={photo.id}>
          <a
            href={photo.url}
            target="_blank"
            rel="noreferrer"
            className="group block size-20 overflow-hidden rounded-lg bg-well"
          >
            <Photo src={photo.url} alt={`${label}, photo ${index + 1}`} />
          </a>
        </li>
      ))}
    </ul>
  );
}
