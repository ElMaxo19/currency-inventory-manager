import { z } from "zod";
import { ONE } from "@/src/lib/decimal";
import {
  currencyCodeSchema,
  getTodayMovementDate,
  movementDateSchema,
  nonNegativeDecimalSchema,
  paginationQuerySchema,
  positiveDecimalSchema,
  uuidSchema,
} from "@/src/lib/schemas/common";

export const inventoryBatchStatusSchema = z.enum([
  "ACTIVE",
  "DEPLETED",
  "CANCELLED",
]);

export const getInventoryQuerySchema = paginationQuerySchema.extend({
  view: z
    .enum(["overview", "products", "batches", "movements", "summaries"])
    .default("overview"),
  productId: uuidSchema.optional(),
  status: inventoryBatchStatusSchema.optional(),
  movementDate: movementDateSchema.optional(),
  fromDate: movementDateSchema.optional(),
  toDate: movementDateSchema.optional(),
  includeArchived: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export const createProductSchema = z.object({
  action: z.literal("CREATE_PRODUCT"),
  name: z.string().trim().min(1, "El nombre del producto es requerido").max(150),
  sku: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(500).optional(),
  unit: z.string().trim().min(1).max(20).default("UND"),
  minStockAlert: nonNegativeDecimalSchema.optional(),
});

export const createBatchSchema = z.object({
  action: z.literal("CREATE_BATCH"),
  productId: uuidSchema,
  batchCode: z.string().trim().min(1).max(80).optional(),
  quantity: positiveDecimalSchema,
  currencyRef: currencyCodeSchema.default("USD"),
  costUnitRef: nonNegativeDecimalSchema,
  exchangeRate: positiveDecimalSchema.default(ONE),
  movementDate: movementDateSchema.default(getTodayMovementDate),
  expiresAt: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), "expiresAt debe ser una fecha ISO válida")
    .optional(),
  concept: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .default("Compra de mercancía"),
  notes: z.string().trim().max(1000).optional(),
  walletAccountId: uuidSchema.optional(),
});

export const adjustStockSchema = z.object({
  action: z.literal("ADJUST_STOCK"),
  productId: uuidSchema,
  type: z.enum(["ADJUSTMENT_ADD", "ADJUSTMENT_SUB", "OUT_WASTE"]),
  quantity: positiveDecimalSchema,
  movementDate: movementDateSchema.default(getTodayMovementDate),
  concept: z.string().trim().min(1, "El concepto del ajuste es requerido").max(500),
  notes: z.string().trim().max(1000).optional(),
  currencyRef: currencyCodeSchema.optional(),
  costUnitRef: nonNegativeDecimalSchema.optional(),
  exchangeRate: positiveDecimalSchema.optional(),
  batchCode: z.string().trim().min(1).max(80).optional(),
});

export const inventoryPostBodySchema = z.discriminatedUnion("action", [
  createProductSchema,
  createBatchSchema,
  adjustStockSchema,
]);

export const updateProductSchema = z.object({
  productId: uuidSchema,
  name: z.string().trim().min(1).max(150).optional(),
  sku: z.string().trim().min(1).max(60).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  minStockAlert: nonNegativeDecimalSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

export type GetInventoryQuery = z.infer<typeof getInventoryQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type InventoryPostBody = z.infer<typeof inventoryPostBodySchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
