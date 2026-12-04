import { z } from "zod";
import { currencySchema, decimalSchema, idSchema, movementDateSchema, positiveDecimalSchema } from "@/src/features/shared/schemas";

export const productSchema = z.object({
  name: z.string().trim().min(1).max(150),
  sku: z.string().trim().max(80).optional(),
  description: z.string().trim().max(500).optional(),
  unit: z.string().trim().min(1).max(20),
  minStockAlert: decimalSchema.optional(),
}).strict();

export const batchSchema = z.object({
  productId: idSchema,
  batchCode: z.string().trim().max(80).optional(),
  quantity: positiveDecimalSchema,
  currencyRef: currencySchema.refine((value) => value === "USD", "La moneda de referencia debe ser USD"),
  costUnitRef: decimalSchema,
  exchangeRate: positiveDecimalSchema,
  movementDate: movementDateSchema,
  concept: z.string().trim().min(1).max(255),
}).strict();

export const inventoryAdjustmentSchema = z.object({
  productId: idSchema,
  type: z.enum(["ADJUSTMENT_ADD", "ADJUSTMENT_SUB", "OUT_WASTE"]),
  quantity: positiveDecimalSchema,
  movementDate: movementDateSchema,
  concept: z.string().trim().min(1).max(255),
  currencyRef: currencySchema.refine((value) => value === "USD", "La moneda de referencia debe ser USD").optional(),
  costUnitRef: decimalSchema.optional(),
  exchangeRate: positiveDecimalSchema.optional(),
}).strict().superRefine((value, context) => {
  if (value.type === "ADJUSTMENT_ADD" && (value.currencyRef === undefined || value.costUnitRef === undefined || value.exchangeRate === undefined)) {
    context.addIssue({ code: "custom", path: ["costUnitRef"], message: "Los ajustes de entrada requieren moneda, costo y tasa para crear un lote" });
  }
});

export type ProductInput = z.infer<typeof productSchema>;
export type BatchInput = z.infer<typeof batchSchema>;
export type InventoryAdjustmentInput = z.infer<typeof inventoryAdjustmentSchema>;
