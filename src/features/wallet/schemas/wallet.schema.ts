import { z } from "zod";
import { ONE, ZERO } from "@/src/lib/decimal";
import {
  currencyCodeSchema,
  getTodayMovementDate,
  movementDateSchema,
  nonNegativeDecimalSchema,
  paginationQuerySchema,
  positiveDecimalSchema,
  uuidSchema,
} from "@/src/lib/schemas/common";

export const walletAccountTypeSchema = z.enum([
  "CASH",
  "BANK",
  "DIGITAL_WALLET",
  "SAVINGS",
  "OTHER",
]);

export const walletTransactionTypeSchema = z.enum([
  "INCOME",
  "EXPENSE",
  "TRANSFER_OUT",
  "TRANSFER_IN",
  "ADJUSTMENT",
]);

export const getWalletQuerySchema = paginationQuerySchema.extend({
  view: z.enum(["overview", "accounts", "transactions"]).default("overview"),
  accountId: uuidSchema.optional(),
  type: walletTransactionTypeSchema.optional(),
  movementDate: movementDateSchema.optional(),
  fromDate: movementDateSchema.optional(),
  toDate: movementDateSchema.optional(),
  includeArchived: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export const createWalletAccountSchema = z.object({
  action: z.literal("CREATE_ACCOUNT"),
  name: z.string().trim().min(1, "El nombre es requerido").max(100),
  type: walletAccountTypeSchema.default("CASH"),
  currency: currencyCodeSchema.default("USD"),
  initialBalance: nonNegativeDecimalSchema.default(ZERO),
  description: z.string().trim().max(500).optional(),
  color: z.string().trim().max(30).optional(),
  icon: z.string().trim().max(50).optional(),
});

export const createWalletTransactionSchema = z.object({
  action: z.literal("TRANSACTION"),
  accountId: uuidSchema,
  type: z.enum(["INCOME", "EXPENSE", "ADJUSTMENT"]),
  direction: z.enum(["CREDIT", "DEBIT"]).optional(),
  amount: positiveDecimalSchema,
  exchangeRate: positiveDecimalSchema.default(ONE),
  movementDate: movementDateSchema.default(getTodayMovementDate),
  category: z.string().trim().max(100).optional(),
  description: z.string().trim().min(1, "La descripción es requerida").max(500),
});

export const transferWalletSchema = z
  .object({
    action: z.literal("TRANSFER"),
    sourceAccountId: uuidSchema,
    destinationAccountId: uuidSchema,
    amount: positiveDecimalSchema,
    exchangeRate: positiveDecimalSchema.optional(),
    movementDate: movementDateSchema.default(getTodayMovementDate),
    category: z.string().trim().max(100).default("Transferencia"),
    description: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .default("Transferencia entre cuentas"),
  })
  .refine(
    (data) => data.sourceAccountId !== data.destinationAccountId,
    {
      message: "La cuenta origen y destino deben ser distintas",
      path: ["destinationAccountId"],
    },
  );

export const walletPostBodySchema = z.discriminatedUnion("action", [
  createWalletAccountSchema,
  createWalletTransactionSchema,
  transferWalletSchema,
]);

export const updateWalletAccountSchema = z.object({
  accountId: uuidSchema,
  name: z.string().trim().min(1).max(100).optional(),
  type: walletAccountTypeSchema.optional(),
  description: z.string().trim().max(500).nullable().optional(),
  color: z.string().trim().max(30).nullable().optional(),
  icon: z.string().trim().max(50).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type GetWalletQuery = z.infer<typeof getWalletQuerySchema>;
export type CreateWalletAccountInput = z.infer<typeof createWalletAccountSchema>;
export type CreateWalletTransactionInput = z.infer<
  typeof createWalletTransactionSchema
>;
export type TransferWalletInput = z.infer<typeof transferWalletSchema>;
export type WalletPostBody = z.infer<typeof walletPostBodySchema>;
export type UpdateWalletAccountInput = z.infer<typeof updateWalletAccountSchema>;
