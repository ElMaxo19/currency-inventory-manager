import { db } from "./db.ts";

/**
 * Seed inicial opcional para desarrollo.
 * La autenticación es manejada por Clerk (no hay tabla de usuarios interna).
 */
export async function seed(): Promise<void> {
  // Los usuarios son provistos por Clerk en runtime
  return Promise.resolve();
}
