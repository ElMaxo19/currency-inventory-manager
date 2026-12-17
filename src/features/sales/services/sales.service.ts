import { db } from "@/src/prisma/db";
import { ensureUserInventory } from "@/src/lib/db-helpers";
import { Decimal, ZERO, toDbDecimal } from "@/src/lib/decimal";
import { AppError } from "@/src/lib/errors";
import {
  consumeFifoBatchesInTx,
  type FifoAllocationLine,
} from "@/src/features/inventory/services/fifo.service";
import { updateDailySummaryForSaleInTx } from "@/src/features/inventory/services/inventory.service";
import { applyWalletTransactionInTx } from "@/src/features/wallet/services/wallet.service";
import type {
  GetSalesQuery,
  NormalizedSaleInput,
} from "../schemas/sales.schema";

interface ComputedSaleLine {
  productId: string;
  productName: string;
  unit: string;
  quantity: Decimal;
  salePriceUnitRef: Decimal;
  saleExchangeRate: Decimal;
  salePriceUnitLocal: Decimal;
  saleTotalRef: Decimal;
  saleTotalLocal: Decimal;
  fifoCostTotalRef: Decimal;
  fifoCostTotalLocal: Decimal;
  netProfitRef: Decimal;
  netProfitLocal: Decimal;
  concept: string;
  notes: string | null;
  allocations: FifoAllocationLine[];
}

export async function getSalesHistory(userId: string, query: GetSalesQuery) {
  let salesQuery = db.orm.public.InventoryMovement
    .where({ userId, type: "OUT_SALE" })
    .include("allocations")
    .include("product")
    .include("walletTransaction");

  if (query.productId) {
    salesQuery = salesQuery.where({ productId: query.productId });
  }
  if (query.movementDate) {
    salesQuery = salesQuery.where({ movementDate: query.movementDate });
  }
  if (query.walletTransactionId) {
    salesQuery = salesQuery.where({
      walletTransactionId: query.walletTransactionId,
    });
  }
  if (query.fromDate) {
    salesQuery = salesQuery.where((m) => m.movementDate.gte(query.fromDate!));
  }
  if (query.toDate) {
    salesQuery = salesQuery.where((m) => m.movementDate.lte(query.toDate!));
  }

  return salesQuery
    .orderBy([(m) => m.movementDate.desc(), (m) => m.occurredAt.desc()])
    .limit(query.limit)
    .offset(query.offset)
    .all();
}

export async function executeFifoSale(
  userId: string,
  input: NormalizedSaleInput,
) {
  return db.transaction(async (tx) => {
    const inventory = await ensureUserInventory(tx, userId);

    const computedLines: ComputedSaleLine[] = [];
    let grandSaleTotalRef = ZERO;
    let grandSaleTotalLocal = ZERO;
    let grandFifoCostTotalRef = ZERO;
    let grandFifoCostTotalLocal = ZERO;
    let grandNetProfitRef = ZERO;
    let grandNetProfitLocal = ZERO;
    let grandItemsSold = ZERO;

    for (const item of input.items) {
      const fifoResult = await consumeFifoBatchesInTx(tx, {
        userId,
        inventoryId: inventory.id,
        productId: item.productId,
        quantity: item.quantity,
      });

      const lineRate = item.saleExchangeRate ?? input.saleExchangeRate;

      let salePriceUnitRef: Decimal;
      let salePriceUnitLocal: Decimal;

      if (item.salePriceUnitRef !== undefined) {
        salePriceUnitRef = item.salePriceUnitRef.toDecimalPlaces(6);
        salePriceUnitLocal =
          item.salePriceUnitLocal !== undefined
            ? item.salePriceUnitLocal.toDecimalPlaces(6)
            : salePriceUnitRef.mul(lineRate).toDecimalPlaces(6);
      } else {
        salePriceUnitLocal = item.salePriceUnitLocal!.toDecimalPlaces(6);
        salePriceUnitRef = salePriceUnitLocal.div(lineRate).toDecimalPlaces(6);
      }

      const saleTotalRef = item.quantity
        .mul(salePriceUnitRef)
        .toDecimalPlaces(6);
      const saleTotalLocal = item.quantity
        .mul(salePriceUnitLocal)
        .toDecimalPlaces(6);

      const netProfitRef = saleTotalRef
        .minus(fifoResult.fifoCostTotalRef)
        .toDecimalPlaces(6);
      const netProfitLocal = saleTotalLocal
        .minus(fifoResult.fifoCostTotalLocal)
        .toDecimalPlaces(6);

      grandSaleTotalRef = grandSaleTotalRef.plus(saleTotalRef);
      grandSaleTotalLocal = grandSaleTotalLocal.plus(saleTotalLocal);
      grandFifoCostTotalRef = grandFifoCostTotalRef.plus(
        fifoResult.fifoCostTotalRef,
      );
      grandFifoCostTotalLocal = grandFifoCostTotalLocal.plus(
        fifoResult.fifoCostTotalLocal,
      );
      grandNetProfitRef = grandNetProfitRef.plus(netProfitRef);
      grandNetProfitLocal = grandNetProfitLocal.plus(netProfitLocal);
      grandItemsSold = grandItemsSold.plus(item.quantity);

      computedLines.push({
        productId: item.productId,
        productName: fifoResult.product.name,
        unit: fifoResult.product.unit,
        quantity: item.quantity,
        salePriceUnitRef,
        saleExchangeRate: lineRate,
        salePriceUnitLocal,
        saleTotalRef,
        saleTotalLocal,
        fifoCostTotalRef: fifoResult.fifoCostTotalRef,
        fifoCostTotalLocal: fifoResult.fifoCostTotalLocal,
        netProfitRef,
        netProfitLocal,
        concept: item.concept ?? input.concept,
        notes: item.notes ?? input.notes ?? null,
        allocations: fifoResult.allocations,
      });
    }

    let walletTransaction: Awaited<
      ReturnType<typeof applyWalletTransactionInTx>
    >["transaction"] | null = null;
    let updatedWalletAccount: Awaited<
      ReturnType<typeof applyWalletTransactionInTx>
    >["account"] | null = null;

    if (input.walletAccountId) {
      const targetAccount = await tx.orm.public.WalletAccount
        .where({ id: input.walletAccountId, userId })
        .forNoKeyUpdate()
        .first();

      if (!targetAccount) {
        throw new AppError(
          404,
          "ACCOUNT_NOT_FOUND",
          "Cuenta de billetera no encontrada.",
        );
      }

      const isRefCurrency =
        targetAccount.currency === input.refCurrency ||
        targetAccount.currency === "USDT";
      const depositAmount = isRefCurrency
        ? grandSaleTotalRef
        : grandSaleTotalLocal;
      const amountEquivalent = isRefCurrency
        ? grandSaleTotalLocal
        : grandSaleTotalRef;

      if (depositAmount.gt(0)) {
        const walletResult = await applyWalletTransactionInTx(tx, userId, {
          accountId: targetAccount.id,
          type: "INCOME",
          amount: depositAmount,
          exchangeRate: input.saleExchangeRate,
          amountEquivalent,
          movementDate: input.movementDate,
          category: "Ventas",
          description: input.concept,
        });
        walletTransaction = walletResult.transaction;
        updatedWalletAccount = walletResult.account;
      }
    }

    const createdMovements = [];
    for (const line of computedLines) {
      const movement = await tx.orm.public.InventoryMovement.create({
        inventoryId: inventory.id,
        productId: line.productId,
        userId,
        type: "OUT_SALE",
        quantity: toDbDecimal(line.quantity, 6),
        movementDate: input.movementDate,
        concept: line.concept,
        notes: line.notes,
        salePriceUnitRef: toDbDecimal(line.salePriceUnitRef, 6),
        saleExchangeRate: toDbDecimal(line.saleExchangeRate, 6),
        salePriceUnitLocal: toDbDecimal(line.salePriceUnitLocal, 6),
        saleTotalRef: toDbDecimal(line.saleTotalRef, 6),
        saleTotalLocal: toDbDecimal(line.saleTotalLocal, 6),
        fifoCostTotalRef: toDbDecimal(line.fifoCostTotalRef, 6),
        fifoCostTotalLocal: toDbDecimal(line.fifoCostTotalLocal, 6),
        netProfitRef: toDbDecimal(line.netProfitRef, 6),
        netProfitLocal: toDbDecimal(line.netProfitLocal, 6),
        walletTransactionId: walletTransaction?.id ?? null,
      });

      const allocations =
        await tx.orm.public.InventoryMovementAllocation.createAll(
          line.allocations.map((alloc) => ({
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

      createdMovements.push({
        ...movement,
        allocations,
      });
    }

    const dailySummary = await updateDailySummaryForSaleInTx(tx, {
      userId,
      inventoryId: inventory.id,
      movementDate: input.movementDate,
      saleTotalRef: grandSaleTotalRef,
      saleTotalLocal: grandSaleTotalLocal,
      fifoCostTotalRef: grandFifoCostTotalRef,
      fifoCostTotalLocal: grandFifoCostTotalLocal,
      netProfitRef: grandNetProfitRef,
      netProfitLocal: grandNetProfitLocal,
      itemsSold: grandItemsSold,
      salesCountIncrement: 1,
    });

    return {
      movements: createdMovements,
      walletTransaction,
      walletAccount: updatedWalletAccount,
      dailySummary,
      totals: {
        itemsSold: toDbDecimal(grandItemsSold, 6),
        saleTotalRef: toDbDecimal(grandSaleTotalRef, 6),
        saleTotalLocal: toDbDecimal(grandSaleTotalLocal, 6),
        fifoCostTotalRef: toDbDecimal(grandFifoCostTotalRef, 6),
        fifoCostTotalLocal: toDbDecimal(grandFifoCostTotalLocal, 6),
        netProfitRef: toDbDecimal(grandNetProfitRef, 6),
        netProfitLocal: toDbDecimal(grandNetProfitLocal, 6),
      },
    };
  });
}
