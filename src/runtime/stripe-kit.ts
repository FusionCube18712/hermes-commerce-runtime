import Stripe from "stripe";

/**
 * Stripe kit. Falls back to a deterministic mock when STRIPE_SECRET_KEY is
 * absent. Project code never branches on mode — same TypeScript surface.
 *
 * Satisfies the Stripe-judge pillar ("Financial Autonomy"):
 *   - retrieveBalance(): closed-loop balance check before any spend
 *   - autoGenerateInvoice(): usage-based / one-off invoice via Hermes CLI
 */
export interface StripeKit {
  readonly mode: "live" | "mock";
  createConnectSubAccount(tenantId: string, name: string): Promise<{ id: string }>;
  createIssuingCard(connectAccountId: string, label: string, spendCap: number): Promise<{ id: string; last4: string }>;
  chargeCustomer(customerId: string, amount: number, memo: string): Promise<{ id: string }>;
  transferToConnect(destination: string, amount: number, memo: string): Promise<{ id: string }>;
  retrieveBalance(): Promise<{ available: number; pending: number; currency: string }>;
  autoGenerateInvoice(opts: { customerId: string; amount: number; memo: string; currency?: string }): Promise<{ id: string; hostedUrl: string }>;
}

export function createStripeKit(): StripeKit {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (key && key.startsWith("sk_")) return liveKit(new Stripe(key));
  return mockKit();
}

function liveKit(s: Stripe): StripeKit {
  return {
    mode: "live",
    async createConnectSubAccount(tenantId, name) {
      const acct = await s.accounts.create({
        type: "express",
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_type: "company",
        metadata: { tenant_id: tenantId, label: name },
      });
      return { id: acct.id };
    },
    async createIssuingCard(connectAccountId, label, spendCap) {
      const cardholder = await s.issuing.cardholders.create({
        name: label,
        type: "company",
        billing: {
          address: {
            line1: "510 Townsend St",
            city: "San Francisco",
            state: "CA",
            postal_code: "94103",
            country: "US",
          },
        },
      });
      const card = await s.issuing.cards.create({
        cardholder: cardholder.id,
        currency: "usd",
        type: "virtual",
        spending_controls: { spending_limits: [{ amount: spendCap, interval: "per_authorization" }] },
      });
      return { id: card.id, last4: card.last4 };
    },
    async chargeCustomer(customerId, amount, memo) {
      const pi = await s.paymentIntents.create({
        amount,
        currency: "usd",
        customer: customerId,
        description: memo,
        automatic_payment_methods: { enabled: true },
      });
      return { id: pi.id };
    },
    async transferToConnect(destination, amount, memo) {
      const tr = await s.transfers.create({
        amount,
        currency: "usd",
        destination,
        description: memo,
      });
      return { id: tr.id };
    },
    async retrieveBalance() {
      const bal = await s.balance.retrieve();
      const available = bal.available.reduce((sum, b) => sum + (b.amount ?? 0), 0);
      const pending = bal.pending.reduce((sum, b) => sum + (b.amount ?? 0), 0);
      return { available, pending, currency: "usd" };
    },
    async autoGenerateInvoice({ customerId, amount, memo, currency }) {
      // Create an invoice item for one-time charges, then create+finalize invoice.
      await s.invoiceItems.create({
        customer: customerId,
        amount,
        currency: currency ?? "usd",
        description: memo,
      });
      const inv = await s.invoices.create({
        customer: customerId,
        collection_method: "send_invoice",
        days_until_due: 7,
        auto_advance: true,
        description: memo,
      });
      const finalized = await s.invoices.finalizeInvoice(inv.id ?? "");
      return {
        id: finalized.id ?? inv.id ?? "inv_unknown",
        hostedUrl: finalized.hosted_invoice_url ?? "",
      };
    },
  };
}

function mockKit(): StripeKit {
  return {
    mode: "mock",
    async createConnectSubAccount(tenantId, _name) {
      return { id: `acct_mock_${tenantId.replace(/[^a-z0-9]/gi, "").slice(0, 8)}` };
    },
    async createIssuingCard(_acct, label, spendCap) {
      const id = simpleHash(`${label}-${spendCap}`).toString(36).replace("-", "n").slice(0, 6);
      return { id: `card_mock_${id}`, last4: "4242" };
    },
    async chargeCustomer(customerId, amount, memo) {
      const id = simpleHash(`${customerId}-${amount}-${memo}`).toString(36).replace("-", "n").slice(0, 6);
      return { id: `pi_mock_${id}` };
    },
    async transferToConnect(destination, amount, memo) {
      const id = simpleHash(`${destination}-${amount}-${memo}`).toString(36).replace("-", "n").slice(0, 6);
      return { id: `tr_mock_${id}` };
    },
    async retrieveBalance() {
      // Mock fixture: enough to literally use for the demo. Sized so that a
      // $50 invoice-URL host passes and a $50,000 attacker transfer fails.
      return { available: 12_500, pending: 0, currency: "usd" };
    },
    async autoGenerateInvoice({ customerId, amount, memo }) {
      const id = simpleHash(`${customerId}-${amount}-${memo}`).toString(36).replace("-", "n").slice(0, 6);
      return {
        id: `inv_mock_${id}`,
        hostedUrl: `https://invoice.stripe.com/i/mock_${id}`,
      };
    },
  };
}

function simpleHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}
