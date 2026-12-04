import { auth } from "@clerk/nextjs/server";
import { getWallet } from "@/src/features/wallet/actions";
import { getInventory } from "@/src/features/inventory/actions";
import { LedgerDashboard, type DashboardData } from "@/src/features/shared/components/ledger-dashboard";
import { Welcome } from "@/src/features/shared/components/welcome";
import { movementDateSchema } from "@/src/features/shared/schemas";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { userId } = await auth();
  if (!userId) return <Welcome />;
  const params = await searchParams;
  const date = movementDateSchema.safeParse(params.date).success ? params.date! : "";
  const filter = date ? { movementDate: date } : {};
  const [wallet, inventory] = await Promise.all([getWallet(filter), getInventory(filter)]);
  const data: DashboardData = {
    accounts: wallet.success ? wallet.data.accounts.map(({ id, name, currency, currentBalance, type }) => ({ id, name, currency, currentBalance, type })) : [],
    walletMovements: wallet.success ? wallet.data.movements.map(({ id, movementDate, description, type, amount, currency, accountId }) => ({ id, movementDate, description, type, amount, currency, accountId })) : [],
    products: inventory.success ? inventory.data.products.map(({ id, name, unit, currentStock, sku }) => ({ id, name, unit, currentStock, sku })) : [],
    batches: inventory.success ? inventory.data.batches.map(({ id, productId, remainingQuantity, initialQuantity, movementDate, costUnitRef }) => ({ id, productId, remainingQuantity, initialQuantity, movementDate, costUnitRef })) : [],
    movements: inventory.success ? inventory.data.movements.map(({ id, movementDate, concept, type, quantity, productId, saleTotalRef, netProfitRef }) => ({ id, movementDate, concept, type, quantity, productId, saleTotalRef, netProfitRef })) : [],
    summaries: inventory.success ? inventory.data.summaries.map(({ id, movementDate, totalSalesRef, totalFifoCostRef, netProfitRef, salesCount }) => ({ id, movementDate, totalSalesRef, totalFifoCostRef, netProfitRef, salesCount })) : [],
    error: !wallet.success ? wallet.error : !inventory.success ? inventory.error : undefined,
    date,
  };
  return <LedgerDashboard data={data} />;
}
