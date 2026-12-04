import "server-only";
import { decimal, text, Decimal, Transaction, UserError } from "@/src/features/shared/server";

export async function consumeFifo(tx: Transaction, userId: string, productId: string, quantity: string) {
  let remaining = decimal(quantity);
  let costRef = decimal(0), costLocal = decimal(0);
  const allocations: { batchId: string; quantity: string; unitCostRef: string; unitCostLocal: string; batchExchangeRate: string; totalCostRef: string; totalCostLocal: string }[] = [];
  const batches = await tx.orm.public.InventoryBatch.where({ userId, productId, status: "ACTIVE" }).orderBy([(b) => b.receivedAt.asc(), (b) => b.id.asc()]).all();
  for (const batch of batches) {
    if (remaining.isZero()) break;
    if (batch.currencyRef !== "USD") throw new UserError("Los lotes deben estar expresados en USD para calcular FIFO y ventas.");
    const available = decimal(batch.remainingQuantity);
    if (available.lte(0)) continue;
    const taken = Decimal.min(remaining, available);
    const balance = available.minus(taken);
    const ref = taken.mul(batch.costUnitRef), local = taken.mul(batch.costUnitLocal);
    await tx.orm.public.InventoryBatch.where({ id: batch.id, userId }).update({ remainingQuantity: text(balance), status: balance.isZero() ? "DEPLETED" : "ACTIVE" });
    allocations.push({ batchId: batch.id, quantity: text(taken), unitCostRef: batch.costUnitRef, unitCostLocal: batch.costUnitLocal, batchExchangeRate: batch.exchangeRate, totalCostRef: text(ref), totalCostLocal: text(local) });
    costRef = costRef.plus(ref); costLocal = costLocal.plus(local); remaining = remaining.minus(taken);
  }
  if (!remaining.isZero()) throw new UserError("No hay stock suficiente en los lotes FIFO.");
  return { allocations, costRef, costLocal };
}
