"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/src/prisma/db";
import { batchSchema, inventoryAdjustmentSchema, productSchema } from "../schemas";
import { dateFilterSchema } from "@/src/features/shared/schemas";
import { consumeFifo } from "./fifo";
import { decimal, text, requireUser, errorResult, UserError } from "@/src/features/shared/server";

export async function getInventory(input: unknown = {}) {
  try {
    const userId = await requireUser();
    const { movementDate } = dateFilterSchema.parse(input);
    const [products, batches, movements, summaries] = await Promise.all([
      db.orm.public.Product.where({ userId, isActive: true }).orderBy((p) => p.name.asc()).select("id", "name", "unit", "currentStock", "sku").all(),
      db.orm.public.InventoryBatch.where({ userId, ...(movementDate ? { movementDate } : {}) }).orderBy((b) => b.receivedAt.desc()).limit(100).select("id", "productId", "remainingQuantity", "initialQuantity", "movementDate", "costUnitRef").all(),
      db.orm.public.InventoryMovement.where({ userId, ...(movementDate ? { movementDate } : {}) }).orderBy((m) => m.occurredAt.desc()).limit(100).select("id", "movementDate", "concept", "type", "quantity", "productId", "saleTotalRef", "netProfitRef").all(),
      db.orm.public.DailyInventorySummary.where({ userId, ...(movementDate ? { movementDate } : {}) }).orderBy((s) => s.movementDate.desc()).limit(100).select("id", "movementDate", "totalSalesRef", "totalFifoCostRef", "netProfitRef", "salesCount").all(),
    ]);
    return { success: true as const, data: { products, batches, movements, summaries } };
  } catch (error) { return errorResult(error); }
}

export async function createProduct(input: unknown) {
  try {
    const userId = await requireUser();
    const data = productSchema.parse(input);
    const product = await db.transaction(async (tx) => {
      let inventory = await tx.orm.public.Inventory.where({ userId }).first();
      if (!inventory) inventory = await tx.orm.public.Inventory.create({ userId, name: "Inventario Principal" });
      return tx.orm.public.Product.create({ userId, inventoryId: inventory.id, name: data.name, sku: data.sku || null, description: data.description || null, unit: data.unit, minStockAlert: data.minStockAlert || null, currentStock: "0", isActive: true });
    });
    revalidatePath("/"); return { success: true as const, data: { id: product.id } };
  } catch (error) { return errorResult(error); }
}

export async function createBatch(input: unknown) {
  try {
    const userId = await requireUser(); const data = batchSchema.parse(input);
    const result = await db.transaction(async (tx) => {
      const product = await tx.orm.public.Product.where({ id: data.productId, userId, isActive: true }).forNoKeyUpdate().first();
      if (!product) throw new UserError("No se encontró el producto.");
      const local = decimal(data.costUnitRef).mul(data.exchangeRate);
      const batch = await tx.orm.public.InventoryBatch.create({ userId, inventoryId: product.inventoryId, productId: product.id, batchCode: data.batchCode || null, initialQuantity: data.quantity, remainingQuantity: data.quantity, currencyRef: data.currencyRef, costUnitRef: data.costUnitRef, exchangeRate: data.exchangeRate, costUnitLocal: text(local), costTotalRef: text(decimal(data.quantity).mul(data.costUnitRef)), costTotalLocal: text(decimal(data.quantity).mul(local)), movementDate: data.movementDate, status: "ACTIVE" });
      await tx.orm.public.Product.where({ id: product.id, userId }).update({ currentStock: text(decimal(product.currentStock).plus(data.quantity)) });
      await tx.orm.public.InventoryMovement.create({ userId, inventoryId: product.inventoryId, productId: product.id, type: "IN_PURCHASE", quantity: data.quantity, movementDate: data.movementDate, concept: data.concept });
      return { id: batch.id };
    });
    revalidatePath("/"); return { success: true as const, data: result };
  } catch (error) { return errorResult(error); }
}

export async function createAdjustment(input: unknown) {
  try {
    const userId = await requireUser(); const data = inventoryAdjustmentSchema.parse(input);
    const result = await db.transaction(async (tx) => {
      const product = await tx.orm.public.Product.where({ id: data.productId, userId, isActive: true }).forNoKeyUpdate().first();
      if (!product) throw new UserError("No se encontró el producto.");
      const adding = data.type === "ADJUSTMENT_ADD";
      if (!adding && decimal(product.currentStock).lessThan(data.quantity)) throw new UserError("El stock disponible es insuficiente.");
      const fifo = adding ? null : await consumeFifo(tx, userId, product.id, data.quantity);
      if (adding) {
        const unit = decimal(data.costUnitRef!), rate = decimal(data.exchangeRate!), local = unit.mul(rate);
        await tx.orm.public.InventoryBatch.create({ userId, inventoryId: product.inventoryId, productId: product.id, initialQuantity: data.quantity, remainingQuantity: data.quantity, currencyRef: data.currencyRef!, costUnitRef: text(unit), exchangeRate: text(rate), costUnitLocal: text(local), costTotalRef: text(unit.mul(data.quantity)), costTotalLocal: text(local.mul(data.quantity)), movementDate: data.movementDate, status: "ACTIVE" });
      }
      const movement = await tx.orm.public.InventoryMovement.create({ userId, inventoryId: product.inventoryId, productId: product.id, type: data.type, quantity: data.quantity, movementDate: data.movementDate, concept: data.concept, fifoCostTotalRef: fifo ? text(fifo.costRef) : null, fifoCostTotalLocal: fifo ? text(fifo.costLocal) : null });
      for (const allocation of fifo?.allocations ?? []) await tx.orm.public.InventoryMovementAllocation.create({ ...allocation, movementId: movement.id });
      await tx.orm.public.Product.where({ id: product.id, userId }).update({ currentStock: text(adding ? decimal(product.currentStock).plus(data.quantity) : decimal(product.currentStock).minus(data.quantity)) });
      return { id: movement.id };
    });
    revalidatePath("/"); return { success: true as const, data: result };
  } catch (error) { return errorResult(error); }
}
