import { z } from "zod";
import { Decimal } from "@/src/lib/decimal";

const MOVEMENT_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_STRING_REGEX = /^-?\d+(\.\d+)?$/;

export function getTodayMovementDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isValidCalendarDate(value: string): boolean {
  if (!MOVEMENT_DATE_REGEX.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const movementDateSchema = z
  .string()
  .trim()
  .regex(MOVEMENT_DATE_REGEX, "movementDate debe tener formato YYYY-MM-DD")
  .refine(isValidCalendarDate, "movementDate no corresponde a una fecha válida");

export const uuidSchema = z.string().trim().uuid("Debe ser un UUID válido");

export const decimalSchema = z
  .union([z.string(), z.number()])
  .transform((val, ctx) => {
    const raw = typeof val === "number" ? (Number.isFinite(val) ? String(val) : "") : val.trim();
    if (!raw || !DECIMAL_STRING_REGEX.test(raw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debe ser un monto decimal válido",
      });
      return z.NEVER;
    }
    try {
      const parsed = new Decimal(raw);
      if (!parsed.isFinite()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "El monto decimal debe ser finito",
        });
        return z.NEVER;
      }
      return parsed;
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debe ser un monto decimal válido",
      });
      return z.NEVER;
    }
  });

export const positiveDecimalSchema = decimalSchema.refine(
  (val) => val.gt(0),
  "El monto debe ser mayor a 0",
);

export const nonNegativeDecimalSchema = decimalSchema.refine(
  (val) => val.gte(0),
  "El monto no puede ser negativo",
);

export const currencyCodeSchema = z
  .string()
  .trim()
  .min(2, "La moneda debe tener al menos 2 caracteres")
  .max(10, "La moneda no debe exceder 10 caracteres")
  .transform((val) => val.toUpperCase());

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
