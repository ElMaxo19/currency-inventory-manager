import { and } from "@prisma/orm-postgres/orm-client";
import type { DbClientOrTx } from "@/src/lib/db-helpers";
import { Decimal, ZERO, toDbDecimal } from "@/src/lib/decimal";
import { AppError } from "@/src/lib/errors";

export interface FifoAllocationLine {
  batchId: string;
  quantity: Decimal;
  unitCostRef: Decimal;
  unitCostLocal: Decimal;
  batchExchangeRate: Decimal;
  totalCostRef: Decimal;
  totalCostLocal: Decimal;
}

export interface ConsumeFifoResult {
  product: {
    id: string;
    name: string;
    unit: string;
    previousStock: string;
    newStock: string;
  };
  allocations: FifoAllocationLine[];
  fifoCostTotalRef: Decimal;
  fifoCostTotalLocal: Decimal;
}

/**
 * Consume existencias en orden FIFO estricto (receivedAt ASC, createdAt ASC, id ASC)
 * bloqueando producto y lotes con FOR NO KEY UPDATE dentro de la transacción activa.
 */
export async function consumeFifoBatchesInTx(
  tx: DbClientOrTx,
  params: {
    userId: string;
    inventoryId: string;
    productId: string;
    quantity: Decimal;
  },
): Promise<ConsumeFifoResult> {
  const { userId, inventoryId, productId, quantity } = params;

  const product = await tx.orm.public.Product
    .where({ id: productId, inventoryId, userId })
    .forNoKeyUpdate()
    .first();

  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
  }

  if (!product.isActive) {
    throw new AppError(
      422,
      "PRODUCT_INACTIVE",
      `El producto "${product.name}" está archivado y no admite salidas.`,
    );
  }

  const currentStock = new Decimal(product.currentStock);
  if (currentStock.lt(quantity)) {
    throw new AppError(
      422,
      "INSUFFICIENT_STOCK",
      `Stock insuficiente para "${product.name}". Disponible: ${product.currentStock} ${product.unit}, solicitado: ${toDbDecimal(quantity)}.`,
    );
  }

  const activeBatches = await tx.orm.public.InventoryBatch
    .where((b) =>
      and(
        b.userId.eq(userId),
        b.inventoryId.eq(inventoryId),
        b.productId.eq(productId),
        b.status.eq("ACTIVE"),
        b.remainingQuantity.gt("0"),
      ),
    )
    .orderBy([
      (b) => b.receivedAt.asc(),
      (b) => b.createdAt.asc(),
      (b) => b.id.asc(),
    ])
    .forNoKeyUpdate()
    .all();

  let remainingToConsume = quantity;
  let fifoCostTotalRef = ZERO;
  let fifoCostTotalLocal = ZERO;
  const allocations: FifoAllocationLine[] = [];

  for (const batch of activeBatches) {
    if (remainingToConsume.lte(0)) break;

    const batchRemaining = new Decimal(batch.remainingQuantity);
    if (batchRemaining.lte(0)) continue;

    const take = Decimal.min(batchRemaining, remainingToConsume);
    const unitCostRef = new Decimal(batch.costUnitRef);
    const unitCostLocal = new Decimal(batch.costUnitLocal);
    const batchExchangeRate = new Decimal(batch.exchangeRate);

    const totalCostRef = take.mul(unitCostRef).toDecimalPlaces(6);
    const totalCostLocal = take.mul(unitCostLocal).toDecimalPlaces(6);
    const nextBatchRemaining = batchRemaining.minus(take);
    const nextStatus = nextBatchRemaining.isZero() ? "DEPLETED" : "ACTIVE";

    await tx.orm.public.InventoryBatch
      .where({ id: batch.id, userId })
      .update({
        remainingQuantity: toDbDecimal(nextBatchRemaining, 6),
        status: nextStatus,
      });

    allocations.push({
      batchId: batch.id,
      quantity: take,
      unitCostRef,
      unitCostLocal,
      batchExchangeRate,
      totalCostRef,
      totalCostLocal,
    });

    fifoCostTotalRef = fifoCostTotalRef.plus(totalCostRef);
    fifoCostTotalLocal = fifoCostTotalLocal.plus(totalCostLocal);
    remainingToConsume = remainingToConsume.minus(take);
  }

  if (remainingToConsume.gt(0)) {
    throw new AppError(
      409,
      "FIFO_BATCH_STOCK_MISMATCH",
      `Los lotes activos de "${product.name}" no cubren la cantidad solicitada (${toDbDecimal(remainingToConsume)} faltantes).`,
    );
  }

  const nextStock = currentStock.minus(quantity);
  await tx.orm.public.Product
    .where({ id: product.id, userId })
    .update({
      currentStock: toDbDecimal(nextStock, 6),
    });

  return {
    product: {
      id: product.id,
      name: product.name,
      unit: product.unit,
      previousStock: product.currentStock,
      newStock: toDbDecimal(nextStock, 6),
    },
    allocations,
    fifoCostTotalRef: fifoCostTotalRef.toDecimalPlaces(6),
    fifoCostTotalLocal: fifoCostTotalLocal.toDecimalPlaces(6),
  };
}
