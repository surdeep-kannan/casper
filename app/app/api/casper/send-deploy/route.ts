// app/api/casper/send-deploy/route.ts
// Backend proxy to send a signed Casper deploy to the testnet RPC.
// The frontend can't call the RPC directly due to CORS restrictions.

import { CasperClient, DeployUtil, CLPublicKey } from "casper-js-sdk"

const NODE_URL = process.env.NEXT_PUBLIC_CASPER_NODE_URL ?? "https://rpc.testnet.casperlabs.io"

export async function POST(req: Request) {
  try {
    const { deployJson, signature, signerPublicKey } = await req.json()

    if (!deployJson || !signature || !signerPublicKey) {
      return Response.json(
        { error: "deployJson, signature, and signerPublicKey are required" },
        { status: 400 }
      )
    }

    // Reconstruct deploy from JSON
    const deploy = DeployUtil.deployFromJson(deployJson).unwrap()

    // Robustly convert the signature to a Uint8Array
    let signatureBytes: Uint8Array
    if (typeof signature === "string") {
      signatureBytes = Uint8Array.from(Buffer.from(signature, "hex"))
    } else if (signature && typeof signature === "object") {
      const sigObj = signature as any
      if (sigObj.type === "Buffer" && Array.isArray(sigObj.data)) {
        signatureBytes = Uint8Array.from(sigObj.data)
      } else {
        signatureBytes = Uint8Array.from(Object.values(sigObj))
      }
    } else {
      throw new Error("Invalid signature format received from wallet")
    }

    // Attach the signature from the wallet
    const publicKey = CLPublicKey.fromHex(signerPublicKey)
    const signedDeploy = DeployUtil.setSignature(deploy, signatureBytes, publicKey)

    // Serialize to standard JSON format expected by Casper RPC
    const signedDeployJson = DeployUtil.deployToJson(signedDeploy)

    // Send directly via native fetch to bypass isomorphic-fetch bundler issues
    const targetUrl = NODE_URL.endsWith("/rpc") ? NODE_URL : `${NODE_URL}/rpc`
    const rpcRes = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "account_put_deploy",
        params: signedDeployJson
      })
    })

    if (!rpcRes.ok) {
      const text = await rpcRes.text()
      throw new Error(`Casper node RPC error: ${text}`)
    }

    const rpcData = await rpcRes.json()
    if (rpcData.error) {
      throw new Error(`Casper node RPC error: ${rpcData.error.message || JSON.stringify(rpcData.error)}`)
    }

    const deployHash = rpcData.result?.deploy_hash
    if (!deployHash) {
      throw new Error("RPC response did not return a deploy_hash")
    }

    return Response.json({ deployHash })
  } catch (error: unknown) {
    console.error("send-deploy error:", error)
    const message = error instanceof Error ? error.message : "Failed to send deploy"
    return Response.json({ error: message }, { status: 500 })
  }
}
