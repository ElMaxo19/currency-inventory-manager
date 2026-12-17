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
  createSaleSchema,
  getSalesQuerySchema,
} from "@/src/features/sales/schemas/sales.schema";
import {
  executeFifoSale,
  getSalesHistory,
} from "@/src/features/sales/services/sales.service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) {
      return fail("UNAUTHORIZED", "Autenticación requerida.", 401);
    }

    const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = getSalesQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Parámetros de consulta inválidos.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const data = await getSalesHistory(userId, parsed.data);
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
    const parsed = createSaleSchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Datos inválidos para registrar venta.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const result = await executeFifoSale(userId, parsed.data);
    return ok(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
