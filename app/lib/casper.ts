// lib/casper.ts
// Helpers for interacting with the PeerRent smart contract on Casper Testnet

interface CasperWalletProviderInstance {
  requestConnection: () => Promise<boolean>
  disconnectFromSite: () => Promise<boolean>
  getActivePublicKey: () => Promise<string>
  sign: (deployJson: string, signingPublicKeyHex: string) => Promise<{ cancelled: boolean; signature: string }>
  isConnected: () => Promise<boolean>
}

declare global {
  interface Window {
    CasperWalletProvider?: () => CasperWalletProviderInstance
  }
}

export function getCasperWallet(): CasperWalletProviderInstance | null {
  try {
    if (typeof window !== "undefined" && typeof (window as any).CasperWalletProvider === "function") {
      return (window as any).CasperWalletProvider()
    }
  } catch (err) {
    console.warn("Failed to instantiate CasperWalletProvider:", err)
  }
  return null
}

const NODE_URL = process.env.NEXT_PUBLIC_CASPER_NODE_URL ?? "https://rpc.testnet.casperlabs.io"
export const CHAIN_NAME = "casper-test"
export const CONTRACT_HASH = process.env.NEXT_PUBLIC_CASPER_CONTRACT_HASH ?? ""

/** Convert CSPR (human-readable) to motes (1 CSPR = 1,000,000,000 motes) */
export function toMotes(cspr: number): bigint {
  return BigInt(Math.floor(cspr * 1_000_000_000))
}

/** Convert motes to CSPR */
export function fromMotes(motes: string | number): number {
  return Number(motes) / 1_000_000_000
}

/**
 * Ask Casper Wallet to sign and send a raw deploy JSON.
 * Returns the deploy hash (tx_hash).
 */
export async function signAndPutDeploy(deployJson: object, signerPublicKey: string): Promise<string> {
  const wallet = getCasperWallet()
  if (!wallet) {
    throw new Error("Casper Wallet extension not found. Please install it.")
  }

  const signResult = await wallet.sign(
    JSON.stringify(deployJson),
    signerPublicKey
  )

  if (signResult.cancelled) {
    throw new Error("Transaction cancelled by user")
  }

  // Send signed deploy to node via our backend (avoids CORS on the testnet RPC)
  const res = await fetch("/api/casper/send-deploy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deployJson, signature: signResult.signature, signerPublicKey }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error ?? "Failed to send deploy")
  }

  const { deployHash } = await res.json()
  return deployHash
}

import { DeployUtil, CLPublicKey } from "casper-js-sdk"

export async function createAndSignMicroPayment(
  payToHex: string,
  amountMotes: string,
  resource: string
): Promise<string> {
  const wallet = getCasperWallet()
  if (!wallet) {
    throw new Error("Casper Wallet extension not found. Please install it.")
  }

  const activeKey = await wallet.getActivePublicKey()
  const senderPublicKey = CLPublicKey.fromHex(activeKey)

  const deployParams = new DeployUtil.DeployParams(
    senderPublicKey,
    CHAIN_NAME,
    1, // gas price
    1800000 // ttl
  )

  // Use the sender themselves as the target if payTo is not a valid public key hex
  let targetPublicKey: CLPublicKey
  try {
    const cleanPayTo = payToHex.replace("hash-", "")
    targetPublicKey = CLPublicKey.fromHex(cleanPayTo)
  } catch {
    targetPublicKey = senderPublicKey
  }

  const id = Date.now()
  const session = DeployUtil.ExecutableDeployItem.newTransfer(
    amountMotes,
    targetPublicKey,
    undefined,
    id
  )

  const payment = DeployUtil.standardPayment(100_000_000) // Casper Network transfer fee is 0.1 CSPR (100,000,000 motes)
  const deploy = DeployUtil.makeDeploy(deployParams, session, payment)
  const deployJson = DeployUtil.deployToJson(deploy)

  const signResult = await wallet.sign(
    JSON.stringify(deployJson),
    activeKey
  )

  if (signResult.cancelled) {
    throw new Error("Payment signature cancelled by user")
  }

  // Reconstruct deploy and set signature
  const reconstructed = DeployUtil.deployFromJson(deployJson).unwrap()
  const signed = DeployUtil.setSignature(
    reconstructed,
    Uint8Array.from(Buffer.from(signResult.signature, "hex")),
    senderPublicKey
  )

  const signedJson = DeployUtil.deployToJson(signed)
  return Buffer.from(JSON.stringify(signedJson)).toString("base64")
}

export { NODE_URL }

