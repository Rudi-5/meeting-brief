import { TEXT_LIMIT, validResult, type MeetingResult } from "./contract";

export const HISTORY_KEY = "meeting-brief.history.v1";
export const HISTORY_EVENT = "meeting-brief:history";
export type SavedMeeting = {
  id: string;
  title: string;
  createdAt: string;
  text: string;
  result: MeetingResult;
};

export function meetingTitle(summary: string): string {
  const firstSentence = summary.trim().split(/(?<=[.!?])\s|\n/)[0];
  const title = firstSentence.replace(/\s+/g, " ");
  return title.length > 90 ? title.slice(0, 89).trimEnd() + "…" : title;
}

export function parseHistory(raw: string | null): SavedMeeting[] {
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) throw Error("Invalid history");
  const ids = new Set<string>();
  const meetings = value.map((entry: unknown) => {
    if (!entry || typeof entry !== "object") throw Error("Invalid entry");
    const item = entry as Record<string, unknown>;
    const result = validResult(item.result);
    if (
      typeof item.id !== "string" ||
      !item.id ||
      ids.has(item.id) ||
      typeof item.title !== "string" ||
      !item.title.trim() ||
      item.title.length > 120 ||
      typeof item.createdAt !== "string" ||
      !Number.isFinite(Date.parse(item.createdAt)) ||
      typeof item.text !== "string" ||
      !item.text.trim() ||
      item.text.length > TEXT_LIMIT ||
      !result
    )
      throw Error("Invalid entry");
    ids.add(item.id);
    return {
      id: item.id,
      title: item.title,
      createdAt: item.createdAt,
      text: item.text,
      result,
    };
  });
  return meetings.sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

// Write before notifying the UI. A full/blocked store must never look like a successful save.
export function saveMeeting(
  text: string,
  result: MeetingResult,
  createdAt: string,
) {
  saveLocalMeeting(makeMeeting(text, result, createdAt));
}

export function makeMeeting(
  text: string,
  result: MeetingResult,
  createdAt: string,
): SavedMeeting {
  return {
    id: crypto.randomUUID(),
    title: meetingTitle(result.summary),
    createdAt,
    text,
    result,
  };
}

export function saveLocalMeeting(entry: SavedMeeting) {
  const entries = parseHistory(window.localStorage.getItem(HISTORY_KEY));
  window.localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify([entry, ...entries.filter((item) => item.id !== entry.id)]),
  );
  window.dispatchEvent(new Event(HISTORY_EVENT));
}

export function deleteMeeting(id: string) {
  const entries = parseHistory(window.localStorage.getItem(HISTORY_KEY));
  window.localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(entries.filter((entry) => entry.id !== id)),
  );
  window.dispatchEvent(new Event(HISTORY_EVENT));
}
