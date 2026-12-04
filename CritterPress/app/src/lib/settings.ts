const KEY = "critter-press.xai-api-key";

export function getApiKey(): string {
  try {
    return (localStorage.getItem(KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function setApiKey(value: string): void {
  const trimmed = value.trim();
  try {
    if (trimmed) localStorage.setItem(KEY, trimmed);
    else localStorage.removeItem(KEY);
  } catch {
    throw new Error("Could not save the API key on this device.");
  }
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

export function maskApiKey(key = getApiKey()): string {
  if (!key) return "";
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}
