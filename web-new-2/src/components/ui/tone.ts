// Categorical colors. Each tone is a text or icon color plus a soft tint for chip and badge backgrounds, both defined
// in src/index.css for light and dark. Class names are written out in full so Tailwind generates them.
export type Tone = "slate" | "blue" | "sky" | "indigo" | "violet" | "pink" | "red" | "orange" | "amber" | "green" | "teal"

export const toneText: Record<Tone, string> = {
  slate: "text-tone-slate",
  blue: "text-tone-blue",
  sky: "text-tone-sky",
  indigo: "text-tone-indigo",
  violet: "text-tone-violet",
  pink: "text-tone-pink",
  red: "text-tone-red",
  orange: "text-tone-orange",
  amber: "text-tone-amber",
  green: "text-tone-green",
  teal: "text-tone-teal",
}

// For a badge or chip: tinted background, colored text, no border.
export const toneChip: Record<Tone, string> = {
  slate: "border-transparent bg-tone-slate-soft text-tone-slate",
  blue: "border-transparent bg-tone-blue-soft text-tone-blue",
  sky: "border-transparent bg-tone-sky-soft text-tone-sky",
  indigo: "border-transparent bg-tone-indigo-soft text-tone-indigo",
  violet: "border-transparent bg-tone-violet-soft text-tone-violet",
  pink: "border-transparent bg-tone-pink-soft text-tone-pink",
  red: "border-transparent bg-tone-red-soft text-tone-red",
  orange: "border-transparent bg-tone-orange-soft text-tone-orange",
  amber: "border-transparent bg-tone-amber-soft text-tone-amber",
  green: "border-transparent bg-tone-green-soft text-tone-green",
  teal: "border-transparent bg-tone-teal-soft text-tone-teal",
}

// What each value means in color. One place, so the board, the lists and the detail panel always agree.
export function statusTone(status: string | null): Tone {
  switch (status) {
    case "in_design":
      return "sky"
    case "ready":
      return "teal"
    case "in_progress":
      return "blue"
    case "in_review":
    case "in_qa":
      return "violet"
    case "done":
      return "green"
    default:
      return "slate"
  }
}

export function priorityTone(priority: string): Tone {
  if (priority === "urgent") return "red"
  if (priority === "high") return "orange"
  if (priority === "medium") return "amber"
  return "slate"
}

export function issueTypeTone(type: string): Tone {
  if (type === "epic") return "violet"
  if (type === "story") return "green"
  if (type === "task") return "blue"
  if (type === "bug") return "red"
  return "slate"
}

export function roleTone(role: string | null): Tone {
  switch (role) {
    case "backend":
      return "indigo"
    case "frontend":
      return "sky"
    case "mobile":
      return "teal"
    case "qa":
      return "amber"
    case "ui_ux":
      return "pink"
    default:
      return "slate"
  }
}

// A stable tone per person, so the same member always gets the same avatar color.
const PERSON_TONES: Tone[] = ["blue", "violet", "green", "orange", "pink", "teal", "indigo", "amber", "sky", "red"]

export function personTone(key: string): Tone {
  let hash = 0
  for (const char of key.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return PERSON_TONES[hash % PERSON_TONES.length]
}
