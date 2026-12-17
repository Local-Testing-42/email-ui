import type { Flow } from "../types";

export function describeFlowSchedule(flow: Flow): string | null {
  const node = flow.document?.nodes?.find((n) => n.type === "schedule");
  if (!node) return null;
  const config = node.data?.config ?? {};
  const frequency = String(config.frequency ?? "daily");
  const time = String(config.time ?? "08:00");
  const day = String(config.dayOfWeek ?? "Monday");
  if (frequency === "every_15_min") return "every 15 minutes";
  if (frequency === "hourly") return "hourly";
  if (frequency === "weekly") return `weekly on ${day} at ${time}`;
  return `daily at ${time}`;
}
