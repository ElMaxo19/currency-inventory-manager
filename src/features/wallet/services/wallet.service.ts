import { randomUUID } from "node:crypto";
import { db } from "@/src/prisma/db";
import type { DbClientOrTx } from "@/src/lib/db-helpers";
import { Decimal, ONE, toDbDecimal } from "@/src/lib/decimal";
import { AppError } from "@/src/lib/errors";
import type {
  CreateWalletAccountInput,
  CreateWalletTransactionInput,
  GetWalletQuery,
  TransferWalletInput,
  UpdateWalletAccountInput,
} from "../schemas/wallet.schema";

export interface InternalWalletTxParams {
  accountId: string;
  type: "INCOME" | "EXPENSE" | "ADJUSTMENT";
  direction?: "CREDIT" | "DEBIT";
  amount: Decimal;
  exchangeRate: Decimal;
  amountEquivalent?: Decimal;
  movementDate: string;
  category?: string | null;
  description: string;
}

/**
 * Crea una transacción de billetera y actualiza el saldo de la cuenta dentro
 * de una transacción abierta. Reutilizada por wallet y por ventas/compras.
 */
export async function applyWalletTransactionInTx(
  tx: DbClientOrTx,
  userId: string,
  params: InternalWalletTxParams,
) {
  const account = await tx.orm.public.WalletAccount
    .where({ id: params.accountId, userId })
    .forNoKeyUpdate()
    .first();

  if (!account) {
    throw new AppError(404, "ACCOUNT_NOT_FOUND", "Cuenta de billetera no encontrada.");
  }

  if (!account.isActive) {
    throw new AppError(
      422,
      "ACCOUNT_INACTIVE",
      "No se pueden registrar movimientos en una cuenta archivada.",
    );
  }

  const isDebit =
    params.type === "EXPENSE" ||
    (params.type === "ADJUSTMENT" && params.direction === "DEBIT");

  const currentBalance = new Decimal(account.currentBalance);
  if (isDebit && currentBalance.lt(params.amount)) {
    throw new AppError(
      422,
      "INSUFFICIENT_BALANCE",
      `Saldo insuficiente en "${account.name}". Disponible: ${account.currentBalance} ${account.currency}.`,
    );
  }

  const nextBalance = isDebit
    ? currentBalance.minus(params.amount)
    : currentBalance.plus(params.amount);

  const computedEquivalent =
    params.amountEquivalent ?? params.amount.mul(params.exchangeRate);

  const updatedAccount = await tx.orm.public.WalletAccount
    .where({ id: account.id, userId })
    .update({
      currentBalance: toDbDecimal(nextBalance, 6),
    });

  const transaction = await tx.orm.public.WalletTransaction.create({
    accountId: account.id,
    userId,
    type: params.type,
    amount: toDbDecimal(params.amount, 6),
    currency: account.currency,
    exchangeRate: toDbDecimal(params.exchangeRate, 6),
    amountEquivalent: toDbDecimal(computedEquivalent, 6),
    movementDate: params.movementDate,
    category: params.category ?? null,
    description: params.description,
    transferLinkId: null,
    destinationAccountId: null,
  });

  return { account: updatedAccount ?? account, transaction };
}

export async function getWalletData(userId: string, query: GetWalletQuery) {
  let accountsQuery = db.orm.public.WalletAccount.where({ userId });
  if (!query.includeArchived) {
    accountsQuery = accountsQuery.where({ isActive: true });
  }
  accountsQuery = accountsQuery.orderBy((a) => a.createdAt.asc());

  const accounts =
    query.view === "transactions" ? [] : await accountsQuery.all();

  const balancesByCurrency: Record<string, string> = {};
  if (accounts.length > 0) {
    const accMap = new Map<string, Decimal>();
    for (const acc of accounts) {
      if (!acc.isActive) continue;
      const prev = accMap.get(acc.currency) ?? new Decimal(0);
      accMap.set(acc.currency, prev.plus(new Decimal(acc.currentBalance)));
    }
    for (const [currency, total] of accMap.entries()) {
      balancesByCurrency[currency] = toDbDecimal(total, 6);
    }
  }

  let transactions: Awaited<
    ReturnType<typeof db.orm.public.WalletTransaction.all>
  > = [];

  if (query.view !== "accounts") {
    let txQuery = db.orm.public.WalletTransaction.where({ userId });
    if (query.accountId) {
      txQuery = txQuery.where({ accountId: query.accountId });
    }
    if (query.type) {
      txQuery = txQuery.where({ type: query.type });
    }
    if (query.movementDate) {
      txQuery = txQuery.where({ movementDate: query.movementDate });
    }
    if (query.fromDate) {
      txQuery = txQuery.where((t) => t.movementDate.gte(query.fromDate!));
    }
    if (query.toDate) {
      txQuery = txQuery.where((t) => t.movementDate.lte(query.toDate!));
    }

    transactions = await txQuery
      .orderBy([(t) => t.movementDate.desc(), (t) => t.occurredAt.desc()])
      .limit(query.limit)
      .offset(query.offset)
      .all();
  }

  return {
    accounts,
    balancesByCurrency,
    transactions,
  };
}

export async function createWalletAccount(
  userId: string,
  input: CreateWalletAccountInput,
) {
  const initialBalanceStr = toDbDecimal(input.initialBalance, 6);

  return db.orm.public.WalletAccount.create({
    userId,
    name: input.name,
    type: input.type,
    currency: input.currency,
    initialBalance: initialBalanceStr,
    currentBalance: initialBalanceStr,
    description: input.description ?? null,
    color: input.color ?? null,
    icon: input.icon ?? null,
    isActive: true,
    archivedAt: null,
  });
}

export async function updateWalletAccount(
  userId: string,
  input: UpdateWalletAccountInput,
) {
  const existing = await db.orm.public.WalletAccount
    .where({ id: input.accountId, userId })
    .first();

  if (!existing) {
    throw new AppError(404, "ACCOUNT_NOT_FOUND", "Cuenta de billetera no encontrada.");
  }

  const nextIsActive = input.isActive ?? existing.isActive;
  const nextArchivedAt =
    input.isActive === undefined
      ? existing.archivedAt
      : input.isActive
        ? null
        : new Date().toISOString();

  const updated = await db.orm.public.WalletAccount
    .where({ id: input.accountId, userId })
    .update({
      name: input.name ?? existing.name,
      type: input.type ?? existing.type,
      description:
        input.description !== undefined ? input.description : existing.description,
      color: input.color !== undefined ? input.color : existing.color,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      isActive: nextIsActive,
      archivedAt: nextArchivedAt,
    });

  return updated ?? existing;
}

export async function recordWalletTransaction(
  userId: string,
  input: CreateWalletTransactionInput,
) {
  if (input.type === "ADJUSTMENT" && !input.direction) {
    throw new AppError(
      400,
      "DIRECTION_REQUIRED",
      "Los ajustes de billetera requieren 'direction' ('CREDIT' o 'DEBIT').",
    );
  }

  return db.transaction(async (tx) => {
    return applyWalletTransactionInTx(tx, userId, {
      accountId: input.accountId,
      type: input.type,
      direction: input.direction,
      amount: input.amount,
      exchangeRate: input.exchangeRate,
      movementDate: input.movementDate,
      category: input.category ?? null,
      description: input.description,
    });
  });
}

export async function transferBetweenWalletAccounts(
  userId: string,
  input: TransferWalletInput,
) {
  return db.transaction(async (tx) => {
    // Bloqueo determinístico por ID para prevenir deadlocks en transferencias concurrentes
    const orderedIds = [input.sourceAccountId, input.destinationAccountId].sort();
    const lockedFirst = await tx.orm.public.WalletAccount
      .where({ id: orderedIds[0]!, userId })
      .forNoKeyUpdate()
      .first();
    const lockedSecond = await tx.orm.public.WalletAccount
      .where({ id: orderedIds[1]!, userId })
      .forNoKeyUpdate()
      .first();

    const accountsById = new Map<string, NonNullable<typeof lockedFirst>>();
    if (lockedFirst) accountsById.set(lockedFirst.id, lockedFirst);
    if (lockedSecond) accountsById.set(lockedSecond.id, lockedSecond);

    const source = accountsById.get(input.sourceAccountId);
    const destination = accountsById.get(input.destinationAccountId);

    if (!source) {
      throw new AppError(404, "SOURCE_ACCOUNT_NOT_FOUND", "Cuenta origen no encontrada.");
    }
    if (!destination) {
      throw new AppError(
        404,
        "DESTINATION_ACCOUNT_NOT_FOUND",
        "Cuenta destino no encontrada.",
      );
    }
    if (!source.isActive || !destination.isActive) {
      throw new AppError(
        422,
        "ACCOUNT_INACTIVE",
        "Ambas cuentas deben estar activas para realizar una transferencia.",
      );
    }

    if (source.currency !== destination.currency && !input.exchangeRate) {
      throw new AppError(
        400,
        "EXCHANGE_RATE_REQUIRED",
        `Se requiere 'exchangeRate' para transferir entre ${source.currency} y ${destination.currency}.`,
      );
    }

    const effectiveRate = input.exchangeRate ?? ONE;
    const sourceBalance = new Decimal(source.currentBalance);
    if (sourceBalance.lt(input.amount)) {
      throw new AppError(
        422,
        "INSUFFICIENT_BALANCE",
        `Saldo insuficiente en "${source.name}". Disponible: ${source.currentBalance} ${source.currency}.`,
      );
    }

    const creditedAmount = input.amount.mul(effectiveRate).toDecimalPlaces(6);
    if (creditedAmount.lte(0)) {
      throw new AppError(
        400,
        "INVALID_CONVERTED_AMOUNT",
        "El monto convertido debe ser mayor a 0.",
      );
    }

    const newSourceBalance = sourceBalance.minus(input.amount);
    const newDestBalance = new Decimal(destination.currentBalance).plus(
      creditedAmount,
    );
    const transferLinkId = randomUUID();

    const updatedSource = await tx.orm.public.WalletAccount
      .where({ id: source.id, userId })
      .update({ currentBalance: toDbDecimal(newSourceBalance, 6) });

    const updatedDestination = await tx.orm.public.WalletAccount
      .where({ id: destination.id, userId })
      .update({ currentBalance: toDbDecimal(newDestBalance, 6) });

    const outgoingTransaction = await tx.orm.public.WalletTransaction.create({
      accountId: source.id,
      userId,
      type: "TRANSFER_OUT",
      amount: toDbDecimal(input.amount, 6),
      currency: source.currency,
      exchangeRate: toDbDecimal(effectiveRate, 6),
      amountEquivalent: toDbDecimal(creditedAmount, 6),
      movementDate: input.movementDate,
      category: input.category,
      description: input.description,
      transferLinkId,
      destinationAccountId: destination.id,
    });

    const incomingTransaction = await tx.orm.public.WalletTransaction.create({
      accountId: destination.id,
      userId,
      type: "TRANSFER_IN",
      amount: toDbDecimal(creditedAmount, 6),
      currency: destination.currency,
      exchangeRate: toDbDecimal(effectiveRate, 6),
      amountEquivalent: toDbDecimal(input.amount, 6),
      movementDate: input.movementDate,
      category: input.category,
      description: input.description,
      transferLinkId,
      destinationAccountId: source.id,
    });

    return {
      transferLinkId,
      sourceAccount: updatedSource ?? source,
      destinationAccount: updatedDestination ?? destination,
      outgoingTransaction,
      incomingTransaction,
    };
  });
}
