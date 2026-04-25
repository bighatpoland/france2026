"use client";

import { openDB } from "idb";
import type { TripEvent } from "@/types";

const DB_NAME = "francja-2026-pilot";
const STORE = "events";

async function getDb() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    },
  });
}

export async function saveEventsOffline(events: TripEvent[]) {
  const db = await getDb();
  await db.put(STORE, events, "current");
}

export async function readEventsOffline() {
  const db = await getDb();
  return (await db.get(STORE, "current")) as TripEvent[] | undefined;
}
