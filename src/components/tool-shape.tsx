import type { Category } from "@/lib/format";

const shapes = {
  drill:
    "M4 12h25a4 4 0 0 1 4 4v1h5l2 2h6v3h-6l-2 2h-5v1a3 3 0 0 1-3 3h-7l2 10h3v6H13v-6h2l-3-11H8a4 4 0 0 1-4-4z",
  hammer: "M8 8h22c5 0 8 3 10 8l-5 1c-1-2-2-3-5-3h-3v30h-7V18H8z",
  shears:
    "M22 24 14 4l-3 2 7 21-4 4a8 8 0 1 0 5 4l5-5 5 5a8 8 0 1 0 5-4l-4-4 7-21-3-2-8 20zM11 35a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm26 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
  mixer:
    "M8 8h26a7 7 0 0 1 0 14h-3v4h-4v-4H18v13h20v7H6v-7h4V22a7 7 0 0 1-2-14zm14 18h16l-2 7H24z",
  tent: "M24 7 45 41H31L24 25l-7 16H3z",
  stove:
    "M6 14h14v4h8v-4h14v4h2v22h-4v3h-5v-3H13v3H8v-3H4V18h2zm7 12a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm22 0a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  washer:
    "M5 14h20l3 4h16v4H28l-3 4h-7l-3 16H8l2-18H5zm33 11 7 2-7 2zm0 7 7 3-8 1z",
  ladder: "M12 3h4v6h16V3h4v42h-4v-6H16v6h-4zm4 10v7h16v-7zm0 11v7h16v-7z",
  toolbox:
    "M17 8h14a3 3 0 0 1 3 3v5h8a3 3 0 0 1 3 3v8H29v-3H19v3H3v-8a3 3 0 0 1 3-3h8v-5a3 3 0 0 1 3-3zm1 4v4h12v-4zM3 30h16v3h10v-3h16v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z",
};

const byCategory: Record<Category, keyof typeof shapes> = {
  "power-tools": "drill",
  "hand-tools": "hammer",
  garden: "shears",
  kitchen: "mixer",
  camping: "tent",
  cleaning: "washer",
  other: "toolbox",
};

// A few common tools that don't look like the rest of their category.
const byName: [RegExp, keyof typeof shapes][] = [
  [/ladder/i, "ladder"],
  [/stove|burner/i, "stove"],
];

export function ToolShape({
  name,
  category,
  out = false,
  className = "size-28",
}: {
  name: string;
  category: Category;
  out?: boolean;
  className?: string;
}) {
  const shape =
    byName.find(([pattern]) => pattern.test(name))?.[1] ?? byCategory[category];
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      data-out={out}
      className={`tool-shape ${className}`}
    >
      <path fill="currentColor" d={shapes[shape]} />
    </svg>
  );
}
