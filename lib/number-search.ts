export function numberQuery(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 40) : "";
}

// Accept numbers pasted from the hall (en dash) and those typed with a hyphen.
export function numberKey(value: unknown) {
  return numberQuery(value).toUpperCase().replace(/^WM\s*[-–—]\s*/, "WM–");
}

export function matchesNumber(query: string, code: string | null, orderId?: string | null) {
  return !query || code?.includes(query) || orderId?.slice(0, 8).toUpperCase().includes(query);
}
