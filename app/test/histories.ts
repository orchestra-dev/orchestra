import type { CommandStatus } from "@orchestra/app/status";

type Step =
  | { readonly command: string; readonly visit: string }
  | { readonly outcome: "confirmed" | "unresolved"; readonly of: string }
  | { readonly state: "closed" | "open"; readonly visit: string };

interface History {
  readonly expected: Readonly<Record<string, CommandStatus>>;
  readonly name: string;
  readonly steps: ReadonlyArray<Step>;
}

const opened = { state: "open", visit: "visit-5" } as const;

const closed = { state: "closed", visit: "visit-5" } as const;

const histories: ReadonlyArray<History> = [
  {
    expected: { first: "pending" },
    name: "a command with no outcome is pending",
    steps: [opened, { command: "first", visit: "visit-5" }],
  },
  {
    expected: { first: "confirmed" },
    name: "a command with a confirmed outcome is confirmed",
    steps: [opened, { command: "first", visit: "visit-5" }, { of: "first", outcome: "confirmed" }],
  },
  {
    expected: { first: "unresolved" },
    name: "a command whose response was lost is unresolved",
    steps: [opened, { command: "first", visit: "visit-5" }, { of: "first", outcome: "unresolved" }],
  },
  {
    expected: { first: "confirmed" },
    name: "a receipt found after a lost response confirms the command",
    steps: [
      opened,
      { command: "first", visit: "visit-5" },
      { of: "first", outcome: "unresolved" },
      { of: "first", outcome: "confirmed" },
    ],
  },
  {
    expected: { first: "obsolete", second: "pending" },
    name: "a competing command for the same visit makes the earlier one obsolete",
    steps: [
      opened,
      { command: "first", visit: "visit-5" },
      { command: "second", visit: "visit-5" },
    ],
  },
  {
    expected: { first: "obsolete", second: "unresolved" },
    name: "a late outcome of a superseded command leaves it obsolete",
    steps: [
      opened,
      { command: "first", visit: "visit-5" },
      { command: "second", visit: "visit-5" },
      { of: "second", outcome: "unresolved" },
      { of: "first", outcome: "confirmed" },
    ],
  },
  {
    expected: { first: "obsolete" },
    name: "closing the visit makes its pending command obsolete",
    steps: [opened, { command: "first", visit: "visit-5" }, closed],
  },
  {
    expected: { first: "obsolete" },
    name: "an outcome after the visit closed is a fenced late completion",
    steps: [
      opened,
      { command: "first", visit: "visit-5" },
      closed,
      { of: "first", outcome: "confirmed" },
    ],
  },
  {
    expected: { first: "obsolete" },
    name: "a command for a visit already closed is obsolete",
    steps: [opened, closed, { command: "first", visit: "visit-5" }],
  },
  {
    expected: { first: "confirmed" },
    name: "closing a visit after its command was confirmed keeps it confirmed",
    steps: [
      opened,
      { command: "first", visit: "visit-5" },
      { of: "first", outcome: "confirmed" },
      closed,
    ],
  },
  {
    expected: { first: "unresolved" },
    name: "closing a visit keeps an ambiguous outcome unresolved",
    steps: [
      opened,
      { command: "first", visit: "visit-5" },
      { of: "first", outcome: "unresolved" },
      closed,
    ],
  },
  {
    expected: { first: "obsolete", other: "confirmed" },
    name: "a visit's closure and outcomes leave another visit's command alone",
    steps: [
      opened,
      { state: "open", visit: "visit-6" },
      { command: "first", visit: "visit-5" },
      { command: "other", visit: "visit-6" },
      closed,
      { of: "other", outcome: "confirmed" },
    ],
  },
];

export { histories };
export type { History, Step };
