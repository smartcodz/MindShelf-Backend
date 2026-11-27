export const EVENT_TYPES = [
  "Seminar",
  "Training",
  "Conference",
  "Workshop",
] as const;
export const EVENT_TOPICS = [
  "Finance",
  "Marriage",
  "Relationships",
  "Personal Development",
  "Entrepreneurship",
] as const;
export const EVENT_MODES = ["In person", "Online"] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type EventTopic = (typeof EVENT_TOPICS)[number];
export type EventMode = (typeof EVENT_MODES)[number];

// Exactly what the React app expects.
export interface MindShelfEvent {
  id: number;
  title: string;
  type: EventType;
  topic: EventTopic;
  date: string; // "2026-12-05"
  time: string; // display text such as "10:00 AM"
  venue: string;
  mode: EventMode;
  price: number; // 0 means free
  description: string;
  image: string;
  spotsLeft: number;
}

// What the admin sees: the public fields plus the two that visitors never need.
export interface AdminEvent extends MindShelfEvent {
  capacity: number;
  isPublished: boolean;
}
