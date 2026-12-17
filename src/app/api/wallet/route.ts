import { getAuthenticatedUserId } from "@/src/lib/auth";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  fail,
  handleApiError,
  ok,
  parseJsonBody,
} from "@/src/lib/api-response";
import {
  getWalletQuerySchema,
  updateWalletAccountSchema,
  walletPostBodySchema,
} from "@/src/features/wallet/schemas/wallet.schema";
import {
  createWalletAccount,
  getWalletData,
  recordWalletTransaction,
  transferBetweenWalletAccounts,
  updateWalletAccount,
} from "@/src/features/wallet/services/wallet.service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) {
      return fail("UNAUTHORIZED", "Autenticación requerida.", 401);
    }

    const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = getWalletQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Parámetros de consulta inválidos.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const data = await getWalletData(userId, parsed.data);
    return ok(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) {
      return fail("UNAUTHORIZED", "Autenticación requerida.", 401);
    }

    const body = await parseJsonBody(request);
    const parsed = walletPostBodySchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Datos inválidos para operación de billetera.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const payload = parsed.data;
    switch (payload.action) {
      case "CREATE_ACCOUNT": {
        const account = await createWalletAccount(userId, payload);
        return ok(account, 201);
      }
      case "TRANSACTION": {
        const result = await recordWalletTransaction(userId, payload);
        return ok(result, 201);
      }
      case "TRANSFER": {
        const result = await transferBetweenWalletAccounts(userId, payload);
        return ok(result, 201);
      }
    }
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) {
      return fail("UNAUTHORIZED", "Autenticación requerida.", 401);
    }

    const body = await parseJsonBody(request);
    const parsed = updateWalletAccountSchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Datos inválidos para actualizar cuenta.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const updated = await updateWalletAccount(userId, parsed.data);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
