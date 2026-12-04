import type { CastMember } from "@/lib/cast";
import type { SlotArt } from "@/lib/raster";

export type Project = {
  still: string | null;
  note: string;
  title: string;
  kit?: string;
  style?: number;
  slots: Record<string, SlotArt | null>;
  added?: CastMember[];
};

const DB = "critter-press";
const STORE = "kv";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the library."));
  });
}

export async function loadProject(): Promise<Project | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get("project");
    req.onsuccess = () => resolve((req.result as Project | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error("Could not read the library."));
  });
}

export async function saveProject(project: Project): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(project, "project");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save the sheet."));
  });
}
