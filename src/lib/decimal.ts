import Decimal from "decimal.js";

Decimal.set({
  precision: 34,
  rounding: Decimal.ROUND_HALF_UP,
});

export { Decimal };

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);

export function toDecimal(value: string | number | Decimal): Decimal {
  try {
    const d = new Decimal(value);
    if (!d.isFinite()) {
      throw new Error("Non-finite decimal");
    }
    return d;
  } catch {
    throw new Error(`Valor decimal inválido: ${String(value)}`);
  }
}

/**
 * Serializa un Decimal a string sin notación científica para PostgreSQL (`pg/numeric@1`)
 * y respuestas JSON deterministas.
 */
export function toDbDecimal(value: Decimal, decimalPlaces?: number): string {
  const normalized =
    decimalPlaces !== undefined ? value.toDecimalPlaces(decimalPlaces) : value;
  const fixed = normalized.toFixed();
  // Normaliza "-0" a "0"
  return fixed === "-0" ? "0" : fixed;
}

export function sumDecimals(values: readonly Decimal[]): Decimal {
  return values.reduce((acc, current) => acc.plus(current), ZERO);
}
