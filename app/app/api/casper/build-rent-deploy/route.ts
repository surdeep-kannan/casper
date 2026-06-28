// app/api/casper/build-rent-deploy/route.ts
import { DeployUtil, CLPublicKey } from "casper-js-sdk"
import { supabase } from "@/lib/supabase"

const CHAIN_NAME = "casper-test"

export async function POST(req: Request) {
  try {
    const { renterPublicKey, itemId, days, depositCspr } = await req.json()

    if (!renterPublicKey || !itemId || !days || !depositCspr) {
      return Response.json(
        { error: "renterPublicKey, itemId, days, and depositCspr are required" },
        { status: 400 }
      )
    }

    // 1. Fetch item owner's wallet address from Supabase
    const { data: listing, error: dbErr } = await supabase
      .from("listings")
      .select("*, owner:users!listings_owner_id_fkey(wallet_address)")
      .eq("id", itemId)
      .single()

    if (dbErr || !listing || !listing.owner?.wallet_address) {
      return Response.json(
        { error: "Listing owner's wallet address not found" },
        { status: 404 }
      )
    }

    const renterKey = CLPublicKey.fromHex(renterPublicKey)
    const ownerWalletAddress = listing.owner.wallet_address

    // 2. Build direct native transfer to the owner
    const amountMotes = Math.floor(depositCspr * 1_000_000_000).toString()
    const transferId = Math.floor(Math.random() * 100000)

    const session = DeployUtil.ExecutableDeployItem.newTransfer(
      amountMotes,
      CLPublicKey.fromHex(ownerWalletAddress),
      undefined,
      transferId
    )

    // Standard native transfer fee is exactly 100,000,000 motes (0.1 CSPR)
    const payment = DeployUtil.standardPayment(100_000_000)

    const deployParams = new DeployUtil.DeployParams(
      renterKey,
      CHAIN_NAME,
      1,
      1800000
    )

    const deploy = DeployUtil.makeDeploy(
      deployParams,
      session,
      payment
    )

    const deployJson = DeployUtil.deployToJson(deploy)

    return Response.json({ deployJson })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to build rent transfer deploy"
    return Response.json({ error: message }, { status: 500 })
  }
}
