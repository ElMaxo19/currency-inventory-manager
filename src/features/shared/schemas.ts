import { z } from "zod";

export const movementDateSchema = z.iso.date({ error: "Usa una fecha válida en formato AAAA-MM-DD" });

// Values stay as strings so no binary floating-point conversion occurs before persistence.
export const decimalSchema = z.string().trim().regex(/^(?:0|[1-9]\d{0,15})(?:\.\d{1,8})?$/, "Introduce un decimal válido con hasta 8 decimales");
export const positiveDecimalSchema = decimalSchema.refine((value) => /[1-9]/.test(value), "El valor debe ser mayor que cero");
export const idSchema = z.uuid();
export const currencySchema = z.string().trim().toUpperCase().regex(/^[A-Z]{3,8}$/, "Introduce un código de moneda válido");
export const dateFilterSchema = z.object({ movementDate: movementDateSchema.optional() }).strict();
