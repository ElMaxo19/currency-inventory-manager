"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/src/prisma/db";
import { walletAccountSchema, walletMovementSchema } from "../schemas";
import { dateFilterSchema } from "@/src/features/shared/schemas";
import { decimal, text, requireUser, errorResult, UserError } from "@/src/features/shared/server";

export async function getWallet(input: unknown = {}) {
  try {
    const userId = await requireUser();
    const { movementDate } = dateFilterSchema.parse(input);
    const [accounts, movements] = await Promise.all([
      db.orm.public.WalletAccount.where({ userId, isActive: true }).orderBy((a) => a.createdAt.desc()).select("id", "name", "currency", "currentBalance", "type").all(),
      db.orm.public.WalletTransaction.where({ userId, ...(movementDate ? { movementDate } : {}) }).orderBy((t) => t.occurredAt.desc()).limit(100).select("id", "movementDate", "description", "type", "amount", "currency", "accountId").all(),
    ]);
    return { success: true as const, data: { accounts, movements } };
  } catch (error) { return errorResult(error); }
}

export async function createAccount(input: unknown) {
  try {
    const userId = await requireUser();
    const data = walletAccountSchema.parse(input);
    const account = await db.orm.public.WalletAccount.create({ userId, name: data.name, type: data.type, currency: data.currency, initialBalance: data.initialBalance, currentBalance: data.initialBalance, description: data.description || null, isActive: true });
    revalidatePath("/");
    return { success: true as const, data: { id: account.id } };
  } catch (error) { return errorResult(error); }
}

export async function createWalletMovement(input: unknown) {
  try {
    const userId = await requireUser();
    const data = walletMovementSchema.parse(input);
    const result = await db.transaction(async (tx) => {
      const ids = [data.accountId, ...(data.type === "TRANSFER" && data.destinationAccountId ? [data.destinationAccountId] : [])].sort();
      const locked = [];
      for (const id of ids) {
        const account = await tx.orm.public.WalletAccount.where({ id, userId, isActive: true }).forNoKeyUpdate().first();
        if (!account) throw new UserError("No se encontró la cuenta seleccionada.");
        locked.push(account);
      }
      const source = locked.find((a) => a.id === data.accountId)!;
      const destination = locked.find((a) => a.id === data.destinationAccountId);
      const amount = decimal(data.amount);
      if (data.type !== "INCOME" && decimal(source.currentBalance).lessThan(amount)) throw new UserError("El saldo disponible es insuficiente.");
      if (destination && destination.currency === source.currency && !decimal(data.exchangeRate).equals(1)) throw new UserError("La tasa debe ser 1 entre cuentas de la misma moneda.");
      const equivalent = destination ? amount.mul(data.exchangeRate) : amount;
      const sourceBalance = data.type === "INCOME" ? decimal(source.currentBalance).plus(amount) : decimal(source.currentBalance).minus(amount);
      await tx.orm.public.WalletAccount.where({ id: source.id, userId }).update({ currentBalance: text(sourceBalance) });
      const link = destination ? crypto.randomUUID() : null;
      const common = { userId, movementDate: data.movementDate, description: data.description, category: data.category || null, exchangeRate: data.exchangeRate };
      const transaction = await tx.orm.public.WalletTransaction.create({ ...common, accountId: source.id, type: destination ? "TRANSFER_OUT" : data.type, amount: text(amount), currency: source.currency, amountEquivalent: destination ? text(equivalent) : null, transferLinkId: link, destinationAccountId: destination?.id ?? null });
      if (destination) {
        await tx.orm.public.WalletAccount.where({ id: destination.id, userId }).update({ currentBalance: text(decimal(destination.currentBalance).plus(equivalent)) });
        await tx.orm.public.WalletTransaction.create({ ...common, accountId: destination.id, type: "TRANSFER_IN", amount: text(equivalent), currency: destination.currency, amountEquivalent: text(amount), transferLinkId: link, destinationAccountId: source.id });
      }
      return { id: transaction.id };
    });
    revalidatePath("/");
    return { success: true as const, data: result };
  } catch (error) { return errorResult(error); }
}
