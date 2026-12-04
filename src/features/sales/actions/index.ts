"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/src/prisma/db";
import { saleSchema } from "../schemas";
import { dateFilterSchema } from "@/src/features/shared/schemas";
import { consumeFifo } from "@/src/features/inventory/actions/fifo";
import { decimal, text, requireUser, errorResult, UserError } from "@/src/features/shared/server";

export async function getSales(input: unknown = {}) {
  try {
    const userId = await requireUser(); const { movementDate } = dateFilterSchema.parse(input);
    const sales = await db.orm.public.InventoryMovement.where({ userId, type: "OUT_SALE", ...(movementDate ? { movementDate } : {}) }).orderBy((s) => s.occurredAt.desc()).limit(100).select("id", "movementDate", "concept", "productId", "quantity", "saleTotalRef", "saleTotalLocal", "fifoCostTotalRef", "fifoCostTotalLocal", "netProfitRef", "netProfitLocal", "walletTransactionId").all();
    return { success: true as const, data: sales };
  } catch (error) { return errorResult(error); }
}

export async function createSale(input: unknown) {
  try {
    const userId = await requireUser(); const data = saleSchema.parse(input);
    const result = await db.transaction(async (tx) => {
      const inventory = await tx.orm.public.Inventory.where({ userId }).forNoKeyUpdate().first();
      if (!inventory) throw new UserError("No se encontró el inventario.");
      const product = await tx.orm.public.Product.where({ id: data.productId, userId, inventoryId: inventory.id, isActive: true }).forNoKeyUpdate().first();
      if (!product) throw new UserError("No se encontró el producto.");
      if (decimal(product.currentStock).lessThan(data.quantity)) throw new UserError("El stock disponible es insuficiente.");
      const account = await tx.orm.public.WalletAccount.where({ id: data.accountId, userId, isActive: true }).forNoKeyUpdate().first();
      if (!account) throw new UserError("No se encontró la cuenta de destino.");
      if (!["USD", "VES"].includes(account.currency)) throw new UserError("La cuenta de la venta debe estar en USD o VES.");
      const fifo = await consumeFifo(tx, userId, product.id, data.quantity);
      const unitRef = decimal(data.salePriceUnitRef), unitLocal = unitRef.mul(data.saleExchangeRate);
      const saleRef = unitRef.mul(data.quantity), saleLocal = unitLocal.mul(data.quantity);
      const profitRef = saleRef.minus(fifo.costRef), profitLocal = saleLocal.minus(fifo.costLocal);
      const credit = account.currency === "USD" ? saleRef : saleLocal;
      await tx.orm.public.WalletAccount.where({ id: account.id, userId }).update({ currentBalance: text(decimal(account.currentBalance).plus(credit)) });
      const wallet = await tx.orm.public.WalletTransaction.create({ userId, accountId: account.id, type: "INCOME", amount: text(credit), currency: account.currency, exchangeRate: data.saleExchangeRate, amountEquivalent: text(account.currency === "USD" ? saleLocal : saleRef), movementDate: data.movementDate, category: "Ventas", description: data.concept });
      const movement = await tx.orm.public.InventoryMovement.create({ userId, inventoryId: inventory.id, productId: product.id, type: "OUT_SALE", quantity: data.quantity, movementDate: data.movementDate, concept: data.concept, notes: data.notes || null, salePriceUnitRef: text(unitRef), saleExchangeRate: data.saleExchangeRate, salePriceUnitLocal: text(unitLocal), saleTotalRef: text(saleRef), saleTotalLocal: text(saleLocal), fifoCostTotalRef: text(fifo.costRef), fifoCostTotalLocal: text(fifo.costLocal), netProfitRef: text(profitRef), netProfitLocal: text(profitLocal), walletTransactionId: wallet.id });
      for (const allocation of fifo.allocations) await tx.orm.public.InventoryMovementAllocation.create({ ...allocation, movementId: movement.id });
      await tx.orm.public.Product.where({ id: product.id, userId }).update({ currentStock: text(decimal(product.currentStock).minus(data.quantity)) });
      const summary = await tx.orm.public.DailyInventorySummary.where({ userId, inventoryId: inventory.id, movementDate: data.movementDate }).first();
      const totalProfitRef = profitRef.plus(summary?.netProfitRef ?? "0");
      const summaryData = { totalSalesRef: text(saleRef.plus(summary?.totalSalesRef ?? "0")), totalSalesLocal: text(saleLocal.plus(summary?.totalSalesLocal ?? "0")), totalFifoCostRef: text(fifo.costRef.plus(summary?.totalFifoCostRef ?? "0")), totalFifoCostLocal: text(fifo.costLocal.plus(summary?.totalFifoCostLocal ?? "0")), netProfitRef: text(totalProfitRef), netProfitLocal: text(profitLocal.plus(summary?.netProfitLocal ?? "0")), itemsSold: text(decimal(data.quantity).plus(summary?.itemsSold ?? "0")), salesCount: (summary?.salesCount ?? 0) + 1, resultType: totalProfitRef.gt(0) ? "PROFIT" : totalProfitRef.lt(0) ? "LOSS" : "BREAK_EVEN" };
      if (summary) await tx.orm.public.DailyInventorySummary.where({ id: summary.id, userId }).update(summaryData);
      else await tx.orm.public.DailyInventorySummary.create({ userId, inventoryId: inventory.id, movementDate: data.movementDate, ...summaryData });
      return { id: movement.id };
    });
    revalidatePath("/"); return { success: true as const, data: result };
  } catch (error) { return errorResult(error); }
}
