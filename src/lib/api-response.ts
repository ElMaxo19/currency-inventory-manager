import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { AppError } from "./errors";

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: ApiErrorPayload };

export function ok<T>(
  data: T,
  status = 200,
): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ success: true, data }, { status });
}

export function fail(
  code: string,
  message: string,
  status = 400,
  details?: unknown,
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    {
      success: false,
      error: details !== undefined ? { code, message, details } : { code, message },
    },
    { status },
  );
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "INVALID_JSON", "El cuerpo de la petición no es un JSON válido.");
  }
}

export function handleApiError(error: unknown): NextResponse<ApiResponse<never>> {
  if (error instanceof AppError) {
    return fail(error.code, error.message, error.statusCode, error.details);
  }

  if (error instanceof ZodError) {
    return fail("VALIDATION_ERROR", "Datos de entrada inválidos.", 400, z.flattenError(error));
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
  ) {
    const pgCode = (error as { code: string }).code;
    if (pgCode === "23505") {
      return fail(
        "CONFLICT",
        "Ya existe un registro con los mismos identificadores únicos.",
        409,
      );
    }
    if (pgCode === "23503") {
      return fail(
        "REFERENCE_CONFLICT",
        "La operación referencia un registro inexistente o protegido.",
        409,
      );
    }
  }

  console.error("[API_UNHANDLED_ERROR]", error);
  return fail(
    "INTERNAL_SERVER_ERROR",
    "Error interno al procesar la solicitud.",
    500,
  );
}
