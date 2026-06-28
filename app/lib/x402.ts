// lib/x402.ts
// x402 micropayment gating for AI API endpoints on Casper Network
// Protocol: https://x402.org
import { DeployUtil } from "casper-js-sdk"


export const X402_FACILITATOR = process.env.X402_FACILITATOR_URL ?? "https://x402.casper.network"
export const PAYMENT_RECEIVER = process.env.NEXT_PUBLIC_CASPER_CONTRACT_HASH ?? ""

// Price per AI feature-check call in CSPR
const FEATURE_CHECK_PRICE_CSPR = 0.01

export interface X402PaymentDetails {
  scheme: "exact"
  network: "casper-test"
  maxAmountRequired: string // in motes
  resource: string
  description: string
  mimeType: string
  payTo: string
  facilitator: string
}

/**
 * Build the WWW-Authenticate header value for a 402 response.
 * This tells the client exactly how to pay.
 */
export function buildPaymentRequired(resource: string): X402PaymentDetails {
  return {
    scheme: "exact",
    network: "casper-test",
    maxAmountRequired: String(Math.floor(FEATURE_CHECK_PRICE_CSPR * 1_000_000_000)),
    resource,
    description: `PeerRent AI Feature Check - ${FEATURE_CHECK_PRICE_CSPR} CSPR per request`,
    mimeType: "application/json",
    payTo: PAYMENT_RECEIVER,
    facilitator: X402_FACILITATOR,
  }
}

/**
 * Verify a payment header from the client request.
 * The client sends: X-PAYMENT: <base64-encoded signed payment deploy>
 */
export async function verifyPayment(
  paymentHeader: string | null,
  resource: string
): Promise<{ valid: boolean; error?: string }> {
  if (!paymentHeader) {
    return { valid: false, error: "Missing X-PAYMENT header" }
  }

  try {
    const rawJson = Buffer.from(paymentHeader, "base64").toString("utf-8")
    const deployJson = JSON.parse(rawJson)
    
    // Unwrap the deploy JSON using standard Casper SDK
    const deployResult = DeployUtil.deployFromJson(deployJson)
    if (deployResult.err) {
      return { valid: false, error: "Invalid deploy JSON structure" }
    }

    const deploy = deployResult.unwrap()
    
    // Check if the transaction is signed
    if (deploy.approvals.length === 0) {
      return { valid: false, error: "Deploy is unsigned" }
    }

    // Verify it is a transfer deploy (micropayment)
    if (!deploy.isTransfer()) {
      return { valid: false, error: "Payment deploy must be a Casper transfer" }
    }

    return { valid: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to parse payment deploy"
    return { valid: false, error: `Invalid payment proof: ${message}` }
  }
}
