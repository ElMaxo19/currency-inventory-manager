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
  getInventoryQuerySchema,
  inventoryPostBodySchema,
  updateProductSchema,
} from "@/src/features/inventory/schemas/inventory.schema";
import {
  adjustInventoryStock,
  createInventoryBatch,
  createProduct,
  getInventoryData,
  updateProduct,
} from "@/src/features/inventory/services/inventory.service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) {
      return fail("UNAUTHORIZED", "Autenticación requerida.", 401);
    }

    const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = getInventoryQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Parámetros de consulta inválidos.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const data = await getInventoryData(userId, parsed.data);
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
    const parsed = inventoryPostBodySchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Datos inválidos para operación de inventario.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const payload = parsed.data;
    switch (payload.action) {
      case "CREATE_PRODUCT": {
        const product = await createProduct(userId, payload);
        return ok(product, 201);
      }
      case "CREATE_BATCH": {
        const result = await createInventoryBatch(userId, payload);
        return ok(result, 201);
      }
      case "ADJUST_STOCK": {
        const result = await adjustInventoryStock(userId, payload);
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
    const parsed = updateProductSchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        "VALIDATION_ERROR",
        "Datos inválidos para actualizar producto.",
        400,
        z.flattenError(parsed.error),
      );
    }

    const updated = await updateProduct(userId, parsed.data);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
