import { z } from "zod";
import { decimalSchema, idSchema, movementDateSchema, positiveDecimalSchema } from "@/src/features/shared/schemas";

export const saleSchema = z.object({
  productId: idSchema,
  accountId: idSchema,
  quantity: positiveDecimalSchema,
  salePriceUnitRef: decimalSchema,
  saleExchangeRate: positiveDecimalSchema,
  movementDate: movementDateSchema,
  concept: z.string().trim().min(1).max(255),
  notes: z.string().trim().max(500).optional(),
}).strict();

export type SaleInput = z.infer<typeof saleSchema>;
