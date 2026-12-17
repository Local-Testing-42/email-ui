export function formatRunTime(createdAt: string): string {
  const iso = /Z|[+-]\d{2}:\d{2}$/.test(createdAt) ? createdAt : `${createdAt}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return createdAt;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
