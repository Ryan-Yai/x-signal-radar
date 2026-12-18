import { ENGAGEMENT_LABELS, type EngagementKind } from "../types";

export function engagementLabel(kind: EngagementKind): string {
  return ENGAGEMENT_LABELS[kind];
}

export function formatUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日 ${hour}:${minute} UTC`;
}

export function formatDay(isoDay: string): string {
  const date = new Date(`${isoDay}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return isoDay;
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}

export function formatSigned(value: number): string {
  const text = value.toFixed(2);
  return value > 0 ? `+${text}` : text;
}
