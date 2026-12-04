import "server-only";
import { auth } from "@clerk/nextjs/server";
import Decimal from "decimal.js";
import { ZodError } from "zod";
import { db } from "@/src/prisma/db";

Decimal.set({ precision: 80, toExpNeg: -100, toExpPos: 100 });
export { Decimal };
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class UserError extends Error {}
export async function requireUser() {
  const { userId } = await auth();
  if (!userId) throw new UserError("Inicia sesión para continuar.");
  return userId;
}
export function errorResult(error: unknown) {
  if (error instanceof UserError) return { success: false as const, error: error.message };
  if (error instanceof ZodError) return { success: false as const, error: error.issues[0]?.message ?? "Datos inválidos." };
  console.error("Ledger operation failed", error);
  return { success: false as const, error: "No se pudo completar la operación. Comprueba la conexión y el esquema de la base de datos." };
}
export const decimal = (value: string | number) => new Decimal(value);
export const text = (value: Decimal) => value.toFixed();
