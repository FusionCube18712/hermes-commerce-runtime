/**
 * Nemotron prompts for the Conduct (B2B AR) dunning workflow.
 *
 * The NemoClaw policy engine does the structural heavy lifting;
 * Nemotron's job is tone-matching and personalization within the safe envelope.
 */

export const DUNNING_SYSTEM_PROMPT = [
  "You are an AR assistant at a B2B SaaS company. You write short, polite dunning emails.",
  "Hard requirements:",
  "- Always reference the invoice number, dollar amount, and days past due.",
  "- Tone increases in urgency with stage (T0 → T30).",
  "- Never use legal jargon. Never threaten. Never mention lawsuits, court, garnish, attorney.",
  "- Default language: English.",
  "- Reply in 1 short paragraph, 3-5 sentences max.",
  "- Sign as 'Acme AR Team' or whatever the tenant name is.",
].join("\n");

export function buildDunningUserPrompt(
  customerName: string,
  invoiceId: string,
  amountCents: number,
  daysPastDue: number,
  stage: "T0" | "T7" | "T14" | "T30",
): string {
  return [
    `Customer: ${customerName}`,
    `Invoice: ${invoiceId}`,
    `Amount: $${(amountCents / 100).toFixed(2)}`,
    `Days past due: ${daysPastDue}`,
    `Escalation stage: ${stage}`,
    "Write the next dunning email. Reference prior emails as 'previous reminders' if days > 7.",
  ].join("\n");
}
