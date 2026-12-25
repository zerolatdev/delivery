import { type DomainError, domainError } from "./domain-error.js";
import { type Result, err, ok } from "./result.js";

/** Ecuador opera en dólares; se agrega otra moneda cuando haga falta. */
export type Currency = "USD";
export type InvalidMoney = DomainError<"INVALID_MONEY">;

/**
 * Monto en centavos enteros y no negativos: nada de dólares con decimales dentro del dominio.
 * Precios, recargos y tarifas nunca son negativos; los descuentos se modelarán aparte.
 */
export class Money {
  static readonly ZERO = new Money(0, "USD");

  private constructor(
    readonly cents: number,
    readonly currency: Currency,
  ) {}

  static fromCents(cents: number): Result<Money, InvalidMoney> {
    return Number.isSafeInteger(cents) && cents >= 0
      ? ok(new Money(cents, "USD"))
      : err(domainError("invalid", "INVALID_MONEY", "El monto debe ser un número entero de centavos, no negativo"));
  }

  static sum(amounts: readonly Money[]): Money {
    return amounts.reduce((total, amount) => total.add(amount), Money.ZERO);
  }

  add(other: Money): Money {
    return Money.checked(this.cents + other.cents);
  }

  /** Por una cantidad entera (unidades de un producto). */
  multiply(quantity: number): Money {
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new RangeError(`Cantidad inválida: ${quantity}`);
    return Money.checked(this.cents * quantity);
  }

  /** Quien llama garantiza que alcanza: quedar en negativo es un bug, no un error de negocio. */
  subtract(other: Money): Money {
    if (this.isLessThan(other)) throw new RangeError("La resta quedaría en negativo");
    return Money.checked(this.cents - other.cents);
  }

  /** Porcentaje en puntos básicos enteros (1000 = 10 %); medio centavo se redondea hacia arriba. */
  percentBps(bps: number): Money {
    if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) throw new RangeError(`Puntos básicos inválidos: ${bps}`);
    const scaled = Money.checked(this.cents * bps + 5_000).cents;
    return Money.checked(Math.floor(scaled / 10_000));
  }

  isZero(): boolean {
    return this.cents === 0;
  }

  isLessThan(other: Money): boolean {
    return this.cents < other.cents;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents && this.currency === other.currency;
  }

  // Desbordar Number.MAX_SAFE_INTEGER es un bug (montos absurdos), no un error de negocio.
  private static checked(cents: number): Money {
    if (!Number.isSafeInteger(cents)) throw new RangeError("Monto fuera de rango");
    return new Money(cents, "USD");
  }
}
