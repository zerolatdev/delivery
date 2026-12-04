import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { type CheckoutQuoteRequest, checkoutQuoteRequestSchema, type CheckoutQuoteResponse } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { QuoteCheckout } from "../../application/quote-checkout/quote-checkout.handler.js";
import { toPricedLineDto, toPricingDto } from "./order.presenter.js";

@RequireRoles("customer")
@Controller("checkout")
export class CheckoutController {
  constructor(private readonly quoteCheckout: QuoteCheckout) {}

  /** Cotiza sin crear el pedido. Los problemas del carrito van en `issues` (200), no como error. */
  @Post("quote")
  @HttpCode(200)
  async quote(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(checkoutQuoteRequestSchema)) body: CheckoutQuoteRequest,
  ): Promise<CheckoutQuoteResponse> {
    const quote = unwrapOrThrow(await this.quoteCheckout.execute({ customerId: principal.accountId, ...body }, new Date()));
    return {
      lines: quote.lines.map(toPricedLineDto),
      pricing: quote.pricing && toPricingDto(quote.pricing),
      menuVersion: quote.menuVersion,
      issues: [...quote.issues],
    };
  }
}
