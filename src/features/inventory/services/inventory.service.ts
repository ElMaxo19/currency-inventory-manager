import { db } from "@/src/prisma/db";
import { type DbClientOrTx, ensureUserInventory } from "@/src/lib/db-helpers";
import { Decimal, ONE, ZERO, toDbDecimal } from "@/src/lib/decimal";
import { AppError } from "@/src/lib/errors";
import { applyWalletTransactionInTx } from "@/src/features/wallet/services/wallet.service";
import { consumeFifoBatchesInTx } from "./fifo.service";
import type {
  AdjustStockInput,
  CreateBatchInput,
  CreateProductInput,
  GetInventoryQuery,
  UpdateProductInput,
} from "../schemas/inventory.schema";

export async function updateDailySummaryForSaleInTx(
  tx: DbClientOrTx,
  params: {
    userId: string;
    inventoryId: string;
    movementDate: string;
    saleTotalRef: Decimal;
    saleTotalLocal: Decimal;
    fifoCostTotalRef: Decimal;
    fifoCostTotalLocal: Decimal;
    netProfitRef: Decimal;
    netProfitLocal: Decimal;
    itemsSold: Decimal;
    salesCountIncrement?: number;
  },
) {
  const existing = await tx.orm.public.DailyInventorySummary
    .where({
      inventoryId: params.inventoryId,
      movementDate: params.movementDate,
      userId: params.userId,
    })
    .forNoKeyUpdate()
    .first();

  const totalSalesRef = existing
    ? new Decimal(existing.totalSalesRef).plus(params.saleTotalRef)
    : params.saleTotalRef;
  const totalSalesLocal = existing
    ? new Decimal(existing.totalSalesLocal).plus(params.saleTotalLocal)
    : params.saleTotalLocal;
  const totalFifoCostRef = existing
    ? new Decimal(existing.totalFifoCostRef).plus(params.fifoCostTotalRef)
    : params.fifoCostTotalRef;
  const totalFifoCostLocal = existing
    ? new Decimal(existing.totalFifoCostLocal).plus(params.fifoCostTotalLocal)
    : params.fifoCostTotalLocal;
  const netProfitRef = existing
    ? new Decimal(existing.netProfitRef).plus(params.netProfitRef)
    : params.netProfitRef;
  const netProfitLocal = existing
    ? new Decimal(existing.netProfitLocal).plus(params.netProfitLocal)
    : params.netProfitLocal;
  const itemsSold = existing
    ? new Decimal(existing.itemsSold).plus(params.itemsSold)
    : params.itemsSold;
  const salesCount =
    (existing?.salesCount ?? 0) + (params.salesCountIncrement ?? 1);

  const resultType = netProfitRef.gt(0)
    ? "PROFIT"
    : netProfitRef.lt(0)
      ? "LOSS"
      : "BREAK_EVEN";

  if (existing) {
    const updated = await tx.orm.public.DailyInventorySummary
      .where({ id: existing.id, userId: params.userId })
      .update({
        totalSalesRef: toDbDecimal(totalSalesRef, 6),
        totalSalesLocal: toDbDecimal(totalSalesLocal, 6),
        totalFifoCostRef: toDbDecimal(totalFifoCostRef, 6),
        totalFifoCostLocal: toDbDecimal(totalFifoCostLocal, 6),
        netProfitRef: toDbDecimal(netProfitRef, 6),
        netProfitLocal: toDbDecimal(netProfitLocal, 6),
        resultType,
        itemsSold: toDbDecimal(itemsSold, 6),
        salesCount,
      });
    return updated ?? existing;
  }

  return tx.orm.public.DailyInventorySummary.create({
    inventoryId: params.inventoryId,
    userId: params.userId,
    movementDate: params.movementDate,
    totalSalesRef: toDbDecimal(totalSalesRef, 6),
    totalSalesLocal: toDbDecimal(totalSalesLocal, 6),
    totalFifoCostRef: toDbDecimal(totalFifoCostRef, 6),
    totalFifoCostLocal: toDbDecimal(totalFifoCostLocal, 6),
    netProfitRef: toDbDecimal(netProfitRef, 6),
    netProfitLocal: toDbDecimal(netProfitLocal, 6),
    resultType,
    itemsSold: toDbDecimal(itemsSold, 6),
    salesCount,
  });
}

export async function getInventoryData(
  userId: string,
  query: GetInventoryQuery,
) {
  const inventory = await db.orm.public.Inventory
    .where({ userId })
    .first();

  if (!inventory) {
    return {
      inventory: null,
      products: [],
      batches: [],
      movements: [],
      dailySummaries: [],
    };
  }

  const includeProducts = query.view === "overview" || query.view === "products";
  const includeBatches = query.view === "overview" || query.view === "batches";
  const includeMovements = query.view === "overview" || query.view === "movements";
  const includeSummaries = query.view === "overview" || query.view === "summaries";

  let products: Awaited<ReturnType<typeof db.orm.public.Product.all>> = [];
  if (includeProducts) {
    let prodQuery = db.orm.public.Product.where({
      userId,
      inventoryId: inventory.id,
    });
    if (!query.includeArchived) {
      prodQuery = prodQuery.where({ isActive: true });
    }
    if (query.productId) {
      prodQuery = prodQuery.where({ id: query.productId });
    }
    products = await prodQuery
      .orderBy((p) => p.name.asc())
      .limit(query.limit)
      .offset(query.offset)
      .all();
  }

  let batches: Awaited<ReturnType<typeof db.orm.public.InventoryBatch.all>> = [];
  if (includeBatches) {
    let batchQuery = db.orm.public.InventoryBatch.where({
      userId,
      inventoryId: inventory.id,
    });
    if (query.productId) {
      batchQuery = batchQuery.where({ productId: query.productId });
    }
    if (query.status) {
      batchQuery = batchQuery.where({ status: query.status });
    }
    if (query.movementDate) {
      batchQuery = batchQuery.where({ movementDate: query.movementDate });
    }
    if (query.fromDate) {
      batchQuery = batchQuery.where((b) => b.movementDate.gte(query.fromDate!));
    }
    if (query.toDate) {
      batchQuery = batchQuery.where((b) => b.movementDate.lte(query.toDate!));
    }
    batches = await batchQuery
      .orderBy([(b) => b.receivedAt.asc(), (b) => b.createdAt.asc()])
      .limit(query.limit)
      .offset(query.offset)
      .all();
  }

  let movements: unknown[] = [];
  if (includeMovements) {
    let movQuery = db.orm.public.InventoryMovement
      .where({ userId, inventoryId: inventory.id })
      .include("allocations");
    if (query.productId) {
      movQuery = movQuery.where({ productId: query.productId });
    }
    if (query.movementDate) {
      movQuery = movQuery.where({ movementDate: query.movementDate });
    }
    if (query.fromDate) {
      movQuery = movQuery.where((m) => m.movementDate.gte(query.fromDate!));
    }
    if (query.toDate) {
      movQuery = movQuery.where((m) => m.movementDate.lte(query.toDate!));
    }
    movements = await movQuery
      .orderBy([(m) => m.movementDate.desc(), (m) => m.occurredAt.desc()])
      .limit(query.limit)
      .offset(query.offset)
      .all();
  }

  let dailySummaries: Awaited<
    ReturnType<typeof db.orm.public.DailyInventorySummary.all>
  > = [];
  if (includeSummaries) {
    let sumQuery = db.orm.public.DailyInventorySummary.where({
      userId,
      inventoryId: inventory.id,
    });
    if (query.movementDate) {
      sumQuery = sumQuery.where({ movementDate: query.movementDate });
    }
    if (query.fromDate) {
      sumQuery = sumQuery.where((s) => s.movementDate.gte(query.fromDate!));
    }
    if (query.toDate) {
      sumQuery = sumQuery.where((s) => s.movementDate.lte(query.toDate!));
    }
    dailySummaries = await sumQuery
      .orderBy((s) => s.movementDate.desc())
      .limit(query.limit)
      .offset(query.offset)
      .all();
  }

  return {
    inventory,
    products,
    batches,
    movements,
    dailySummaries,
  };
}

export async function createProduct(userId: string, input: CreateProductInput) {
  return db.transaction(async (tx) => {
    const inventory = await ensureUserInventory(tx, userId);

    if (input.sku) {
      const existingSku = await tx.orm.public.Product
        .where({ inventoryId: inventory.id, sku: input.sku, userId })
        .first();
      if (existingSku) {
        throw new AppError(
          409,
          "SKU_ALREADY_EXISTS",
          `Ya existe un producto con el SKU "${input.sku}".`,
        );
      }
    }

    return tx.orm.public.Product.create({
      inventoryId: inventory.id,
      userId,
      name: input.name,
      sku: input.sku ?? null,
      description: input.description ?? null,
      unit: input.unit,
      currentStock: "0",
      minStockAlert: input.minStockAlert ? toDbDecimal(input.minStockAlert, 6) : null,
      isActive: true,
      archivedAt: null,
    });
  });
}

export async function updateProduct(userId: string, input: UpdateProductInput) {
  return db.transaction(async (tx) => {
    const existing = await tx.orm.public.Product
      .where({ id: input.productId, userId })
      .first();

    if (!existing) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
    }

    if (input.sku && input.sku !== existing.sku) {
      const duplicate = await tx.orm.public.Product
        .where({ inventoryId: existing.inventoryId, sku: input.sku, userId })
        .first();
      if (duplicate && duplicate.id !== existing.id) {
        throw new AppError(
          409,
          "SKU_ALREADY_EXISTS",
          `Ya existe otro producto con el SKU "${input.sku}".`,
        );
      }
    }

    const nextIsActive = input.isActive ?? existing.isActive;
    const nextArchivedAt =
      input.isActive === undefined
        ? existing.archivedAt
        : input.isActive
          ? null
          : new Date().toISOString();

    const updated = await tx.orm.public.Product
      .where({ id: existing.id, userId })
      .update({
        name: input.name ?? existing.name,
        sku: input.sku !== undefined ? input.sku : existing.sku,
        description:
          input.description !== undefined ? input.description : existing.description,
        unit: input.unit ?? existing.unit,
        minStockAlert:
          input.minStockAlert === undefined
            ? existing.minStockAlert
            : input.minStockAlert === null
              ? null
              : toDbDecimal(input.minStockAlert, 6),
        isActive: nextIsActive,
        archivedAt: nextArchivedAt,
      });

    return updated ?? existing;
  });
}

export async function createInventoryBatch(
  userId: string,
  input: CreateBatchInput,
) {
  return db.transaction(async (tx) => {
    const inventory = await ensureUserInventory(tx, userId);

    const product = await tx.orm.public.Product
      .where({ id: input.productId, inventoryId: inventory.id, userId })
      .forNoKeyUpdate()
      .first();

    if (!product) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
    }
    if (!product.isActive) {
      throw new AppError(
        422,
        "PRODUCT_INACTIVE",
        "No se pueden registrar lotes para un producto archivado.",
      );
    }

    const costUnitLocal = input.costUnitRef
      .mul(input.exchangeRate)
      .toDecimalPlaces(6);
    const costTotalRef = input.quantity
      .mul(input.costUnitRef)
      .toDecimalPlaces(6);
    const costTotalLocal = input.quantity
      .mul(costUnitLocal)
      .toDecimalPlaces(6);

    let walletTx: Awaited<
      ReturnType<typeof applyWalletTransactionInTx>
    >["transaction"] | null = null;

    if (input.walletAccountId && costTotalRef.gt(0)) {
      const targetAccount = await tx.orm.public.WalletAccount
        .where({ id: input.walletAccountId, userId })
        .first();

      if (!targetAccount) {
        throw new AppError(
          404,
          "ACCOUNT_NOT_FOUND",
          "Cuenta de billetera no encontrada.",
        );
      }

      const isRefCurrency = targetAccount.currency === input.currencyRef;
      const debitAmount = isRefCurrency ? costTotalRef : costTotalLocal;
      const equivalentAmount = isRefCurrency ? costTotalLocal : costTotalRef;

      if (debitAmount.gt(0)) {
        const walletResult = await applyWalletTransactionInTx(tx, userId, {
          accountId: targetAccount.id,
          type: "EXPENSE",
          amount: debitAmount,
          exchangeRate: input.exchangeRate,
          amountEquivalent: equivalentAmount,
          movementDate: input.movementDate,
          category: "Mercancía",
          description: `${input.concept} — ${product.name}`,
        });
        walletTx = walletResult.transaction;
      }
    }

    const quantityStr = toDbDecimal(input.quantity, 6);

    const batch = await tx.orm.public.InventoryBatch.create({
      inventoryId: inventory.id,
      productId: product.id,
      userId,
      batchCode: input.batchCode ?? null,
      initialQuantity: quantityStr,
      remainingQuantity: quantityStr,
      currencyRef: input.currencyRef,
      costUnitRef: toDbDecimal(input.costUnitRef, 6),
      exchangeRate: toDbDecimal(input.exchangeRate, 6),
      costUnitLocal: toDbDecimal(costUnitLocal, 6),
      costTotalRef: toDbDecimal(costTotalRef, 6),
      costTotalLocal: toDbDecimal(costTotalLocal, 6),
      movementDate: input.movementDate,
      expiresAt: input.expiresAt ?? null,
      status: "ACTIVE",
    });

    const nextStock = new Decimal(product.currentStock).plus(input.quantity);
    const updatedProduct = await tx.orm.public.Product
      .where({ id: product.id, userId })
      .update({
        currentStock: toDbDecimal(nextStock, 6),
      });

    const movement = await tx.orm.public.InventoryMovement.create({
      inventoryId: inventory.id,
      productId: product.id,
      userId,
      type: "IN_PURCHASE",
      quantity: quantityStr,
      movementDate: input.movementDate,
      concept: input.concept,
      notes: input.notes ?? null,
      salePriceUnitRef: null,
      saleExchangeRate: null,
      salePriceUnitLocal: null,
      saleTotalRef: null,
      saleTotalLocal: null,
      fifoCostTotalRef: toDbDecimal(costTotalRef, 6),
      fifoCostTotalLocal: toDbDecimal(costTotalLocal, 6),
      netProfitRef: null,
      netProfitLocal: null,
      walletTransactionId: walletTx?.id ?? null,
    });

    return {
      product: updatedProduct ?? product,
      batch,
      movement,
      walletTransaction: walletTx,
    };
  });
}

export async function adjustInventoryStock(
  userId: string,
  input: AdjustStockInput,
) {
  return db.transaction(async (tx) => {
    const inventory = await ensureUserInventory(tx, userId);

    if (input.type === "ADJUSTMENT_ADD") {
      const product = await tx.orm.public.Product
        .where({ id: input.productId, inventoryId: inventory.id, userId })
        .forNoKeyUpdate()
        .first();

      if (!product) {
        throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
      }
      if (!product.isActive) {
        throw new AppError(
          422,
          "PRODUCT_INACTIVE",
          "No se puede ajustar un producto archivado.",
        );
      }

      const latestBatch = await tx.orm.public.InventoryBatch
        .where({ productId: product.id, inventoryId: inventory.id, userId })
        .orderBy((b) => b.receivedAt.desc())
        .first();

      const currencyRef = input.currencyRef ?? latestBatch?.currencyRef ?? "USD";
      const costUnitRef =
        input.costUnitRef ??
        (latestBatch ? new Decimal(latestBatch.costUnitRef) : ZERO);
      const exchangeRate =
        input.exchangeRate ??
        (latestBatch ? new Decimal(latestBatch.exchangeRate) : ONE);

      const costUnitLocal = costUnitRef.mul(exchangeRate).toDecimalPlaces(6);
      const costTotalRef = input.quantity.mul(costUnitRef).toDecimalPlaces(6);
      const costTotalLocal = input.quantity.mul(costUnitLocal).toDecimalPlaces(6);
      const quantityStr = toDbDecimal(input.quantity, 6);

      const batch = await tx.orm.public.InventoryBatch.create({
        inventoryId: inventory.id,
        productId: product.id,
        userId,
        batchCode: input.batchCode ?? "ADJ-ADD",
        initialQuantity: quantityStr,
        remainingQuantity: quantityStr,
        currencyRef,
        costUnitRef: toDbDecimal(costUnitRef, 6),
        exchangeRate: toDbDecimal(exchangeRate, 6),
        costUnitLocal: toDbDecimal(costUnitLocal, 6),
        costTotalRef: toDbDecimal(costTotalRef, 6),
        costTotalLocal: toDbDecimal(costTotalLocal, 6),
        movementDate: input.movementDate,
        expiresAt: null,
        status: "ACTIVE",
      });

      const nextStock = new Decimal(product.currentStock).plus(input.quantity);
      const updatedProduct = await tx.orm.public.Product
        .where({ id: product.id, userId })
        .update({ currentStock: toDbDecimal(nextStock, 6) });

      const movement = await tx.orm.public.InventoryMovement.create({
        inventoryId: inventory.id,
        productId: product.id,
        userId,
        type: "ADJUSTMENT_ADD",
        quantity: quantityStr,
        movementDate: input.movementDate,
        concept: input.concept,
        notes: input.notes ?? null,
        salePriceUnitRef: null,
        saleExchangeRate: null,
        salePriceUnitLocal: null,
        saleTotalRef: null,
        saleTotalLocal: null,
        fifoCostTotalRef: toDbDecimal(costTotalRef, 6),
        fifoCostTotalLocal: toDbDecimal(costTotalLocal, 6),
        netProfitRef: null,
        netProfitLocal: null,
        walletTransactionId: null,
      });

      return {
        product: updatedProduct ?? product,
        batch,
        movement,
        allocations: [],
      };
    }

    // ADJUSTMENT_SUB o OUT_WASTE -> consumo estricto FIFO
    const fifoResult = await consumeFifoBatchesInTx(tx, {
      userId,
      inventoryId: inventory.id,
      productId: input.productId,
      quantity: input.quantity,
    });

    const movement = await tx.orm.public.InventoryMovement.create({
      inventoryId: inventory.id,
      productId: input.productId,
      userId,
      type: input.type,
      quantity: toDbDecimal(input.quantity, 6),
      movementDate: input.movementDate,
      concept: input.concept,
      notes: input.notes ?? null,
      salePriceUnitRef: null,
      saleExchangeRate: null,
      salePriceUnitLocal: null,
      saleTotalRef: null,
      saleTotalLocal: null,
      fifoCostTotalRef: toDbDecimal(fifoResult.fifoCostTotalRef, 6),
      fifoCostTotalLocal: toDbDecimal(fifoResult.fifoCostTotalLocal, 6),
      netProfitRef: null,
      netProfitLocal: null,
      walletTransactionId: null,
    });

    const allocations = await tx.orm.public.InventoryMovementAllocation.createAll(
      fifoResult.allocations.map((alloc) => ({
        movementId: movement.id,
        batchId: alloc.batchId,
        quantity: toDbDecimal(alloc.quantity, 6),
        unitCostRef: toDbDecimal(alloc.unitCostRef, 6),
        unitCostLocal: toDbDecimal(alloc.unitCostLocal, 6),
        batchExchangeRate: toDbDecimal(alloc.batchExchangeRate, 6),
        totalCostRef: toDbDecimal(alloc.totalCostRef, 6),
        totalCostLocal: toDbDecimal(alloc.totalCostLocal, 6),
      })),
    );

    return {
      product: fifoResult.product,
      movement,
      allocations,
    };
  });
}
