import { z } from "zod";
import { Decimal, ONE } from "@/src/lib/decimal";
import {
  currencyCodeSchema,
  getTodayMovementDate,
  movementDateSchema,
  nonNegativeDecimalSchema,
  paginationQuerySchema,
  positiveDecimalSchema,
  uuidSchema,
} from "@/src/lib/schemas/common";

export const getSalesQuerySchema = paginationQuerySchema.extend({
  productId: uuidSchema.optional(),
  movementDate: movementDateSchema.optional(),
  fromDate: movementDateSchema.optional(),
  toDate: movementDateSchema.optional(),
  walletTransactionId: uuidSchema.optional(),
});

const saleItemBaseSchema = z
  .object({
    productId: uuidSchema,
    quantity: positiveDecimalSchema,
    salePriceUnitRef: nonNegativeDecimalSchema.optional(),
    salePriceUnitLocal: nonNegativeDecimalSchema.optional(),
    saleExchangeRate: positiveDecimalSchema.optional(),
    concept: z.string().trim().min(1).max(500).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine(
    (item) =>
      item.salePriceUnitRef !== undefined ||
      item.salePriceUnitLocal !== undefined,
    {
      message:
        "Debe especificar 'salePriceUnitRef' o 'salePriceUnitLocal' para cada ítem.",
      path: ["salePriceUnitRef"],
    },
  );

const singleSaleSchema = z
  .object({
    productId: uuidSchema,
    quantity: positiveDecimalSchema,
    salePriceUnitRef: nonNegativeDecimalSchema.optional(),
    salePriceUnitLocal: nonNegativeDecimalSchema.optional(),
    saleExchangeRate: positiveDecimalSchema.default(ONE),
    movementDate: movementDateSchema.default(getTodayMovementDate),
    concept: z.string().trim().min(1).max(500).default("Venta de inventario"),
    notes: z.string().trim().max(1000).optional(),
    walletAccountId: uuidSchema.nullable().optional(),
    refCurrency: currencyCodeSchema.default("USD"),
  })
  .refine(
    (data) =>
      data.salePriceUnitRef !== undefined ||
      data.salePriceUnitLocal !== undefined,
    {
      message: "Debe especificar 'salePriceUnitRef' o 'salePriceUnitLocal'.",
      path: ["salePriceUnitRef"],
    },
  );

const multiSaleSchema = z.object({
  items: z
    .array(saleItemBaseSchema)
    .min(1, "Debe incluir al menos un ítem en la venta")
    .max(100),
  saleExchangeRate: positiveDecimalSchema.default(ONE),
  movementDate: movementDateSchema.default(getTodayMovementDate),
  concept: z.string().trim().min(1).max(500).default("Venta de inventario"),
  notes: z.string().trim().max(1000).optional(),
  walletAccountId: uuidSchema.nullable().optional(),
  refCurrency: currencyCodeSchema.default("USD"),
});

export interface NormalizedSaleItem {
  productId: string;
  quantity: Decimal;
  salePriceUnitRef?: Decimal;
  salePriceUnitLocal?: Decimal;
  saleExchangeRate?: Decimal;
  concept?: string;
  notes?: string;
}

export interface NormalizedSaleInput {
  items: NormalizedSaleItem[];
  saleExchangeRate: Decimal;
  movementDate: string;
  concept: string;
  notes?: string;
  walletAccountId: string | null;
  refCurrency: string;
}

export const createSaleSchema = z
  .union([multiSaleSchema, singleSaleSchema])
  .transform((parsed): NormalizedSaleInput => {
    if ("items" in parsed) {
      return {
        items: parsed.items,
        saleExchangeRate: parsed.saleExchangeRate,
        movementDate: parsed.movementDate,
        concept: parsed.concept,
        notes: parsed.notes,
        walletAccountId: parsed.walletAccountId ?? null,
        refCurrency: parsed.refCurrency,
      };
    }

    return {
      items: [
        {
          productId: parsed.productId,
          quantity: parsed.quantity,
          salePriceUnitRef: parsed.salePriceUnitRef,
          salePriceUnitLocal: parsed.salePriceUnitLocal,
          saleExchangeRate: parsed.saleExchangeRate,
          concept: parsed.concept,
          notes: parsed.notes,
        },
      ],
      saleExchangeRate: parsed.saleExchangeRate,
      movementDate: parsed.movementDate,
      concept: parsed.concept,
      notes: parsed.notes,
      walletAccountId: parsed.walletAccountId ?? null,
      refCurrency: parsed.refCurrency,
    };
  });

export type GetSalesQuery = z.infer<typeof getSalesQuerySchema>;
