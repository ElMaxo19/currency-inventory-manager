import { z } from "zod";
import { currencySchema, decimalSchema, idSchema, movementDateSchema, positiveDecimalSchema } from "@/src/features/shared/schemas";

export const walletAccountSchema = z.object({
  name: z.string().trim().min(1).max(100),
  type: z.enum(["CASH", "BANK", "DIGITAL_WALLET", "SAVINGS", "OTHER"]),
  currency: currencySchema,
  initialBalance: decimalSchema,
  description: z.string().trim().max(500).optional(),
}).strict();

export const walletMovementSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
  accountId: idSchema,
  destinationAccountId: idSchema.optional(),
  amount: positiveDecimalSchema,
  exchangeRate: positiveDecimalSchema,
  movementDate: movementDateSchema,
  description: z.string().trim().min(1).max(255),
  category: z.string().trim().max(100).optional(),
}).strict().superRefine((value, context) => {
  if (value.type === "TRANSFER" && (!value.destinationAccountId || value.destinationAccountId === value.accountId)) {
    context.addIssue({ code: "custom", path: ["destinationAccountId"], message: "Selecciona una cuenta de destino diferente" });
  }
  if (value.type !== "TRANSFER" && value.destinationAccountId) {
    context.addIssue({ code: "custom", path: ["destinationAccountId"], message: "La cuenta de destino solo aplica a transferencias" });
  }
});

export type WalletAccountInput = z.infer<typeof walletAccountSchema>;
export type WalletMovementInput = z.infer<typeof walletMovementSchema>;
