// lib/cspr-cloud.ts
// Wrapper around the CSPR.cloud REST API (testnet)
// Docs: https://api.cspr.cloud

const BASE_URL = "https://api.testnet.cspr.cloud"
const API_KEY = process.env.CSPR_CLOUD_API_KEY ?? ""

async function csprFetch(path: string) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      authorization: API_KEY,
      accept: "application/json",
    },
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`CSPR.cloud error ${res.status}: ${text}`)
  }
  return res.json()
}

import { NODE_URL } from "./casper"

export async function getDeployStatus(deployHash: string): Promise<{
  status: "pending" | "success" | "failed"
  errorMessage?: string
  execution_results?: any[]
}> {
  try {
    const targetUrl = NODE_URL.endsWith("/rpc") ? NODE_URL : `${NODE_URL}/rpc`
    const rpcRes = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "info_get_deploy",
        params: {
          deploy_hash: deployHash
        }
      })
    })

    if (!rpcRes.ok) {
      return { status: "pending" }
    }

    const rpcData = await rpcRes.json()
    if (rpcData.error) {
      return { status: "pending" }
    }

    const executionResults = rpcData.result?.execution_results
    if (!executionResults || executionResults.length === 0) {
      return { status: "pending" }
    }

    const result = executionResults[0]?.result
    if (result?.Success) {
      return {
        status: "success",
        execution_results: executionResults
      }
    } else if (result?.Failure) {
      return {
        status: "failed",
        errorMessage: result.Failure?.error_message ?? "Unknown error",
        execution_results: executionResults
      }
    }

    return { status: "pending" }
  } catch {
    return { status: "pending" }
  }
}

/**
 * Get the CSPR balance of an account by its public key hex.
 * Returns balance in motes.
 */
export async function getAccountBalance(publicKeyHex: string): Promise<{
  balanceMotes: string
  balanceCspr: number
}> {
  const data = await csprFetch(`/accounts/${publicKeyHex}`)
  const balanceMotes = data?.data?.balance ?? "0"
  return {
    balanceMotes,
    balanceCspr: Number(balanceMotes) / 1_000_000_000,
  }
}

/**
 * Get a list of deploys (transactions) for an account.
 */
export async function getAccountDeploys(publicKeyHex: string, limit = 10) {
  const data = await csprFetch(
    `/accounts/${publicKeyHex}/deploys?limit=${limit}&order_direction=DESC`
  )
  return data?.data ?? []
}

/**
 * Get contract named keys (useful for reading contract state).
 */
export async function getContractState(contractHash: string) {
  const data = await csprFetch(`/contracts/${contractHash}`)
  return data
}
