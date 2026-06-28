// app/api/casper/build-return-deploy/route.ts
import { DeployUtil, CLPublicKey } from "casper-js-sdk"
import { supabase } from "@/lib/supabase"

const CHAIN_NAME = "casper-test"

export async function POST(req: Request) {
  try {
    const { ownerPublicKey, itemId, damage } = await req.json()

    if (!ownerPublicKey || !itemId || damage === undefined) {
      return Response.json(
        { error: "ownerPublicKey, itemId, and damage are required" },
        { status: 400 }
      )
    }

    // 1. Fetch active rental details, renter address, and deposit amount
    const { data: rental, error: dbErr } = await supabase
      .from("rentals")
      .select("*, renter:users!rentals_renter_id_fkey(wallet_address), listing:listings(deposit_amount)")
      .eq("listing_id", itemId)
      .in("status", ["pending_verification", "active"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (dbErr || !rental || !rental.renter?.wallet_address) {
      return Response.json(
        { error: "Active rental or renter wallet address not found" },
        { status: 404 }
      )
    }

    const renterWalletAddress = rental.renter.wallet_address
    const depositAmount = rental.listing?.deposit_amount || 0

    // If damage is reported, the owner keeps the deposit. No refund transfer is required!
    // We will build a tiny 0.001 CSPR mock transfer to satisfy the signature flow so the owner still signs on-chain,
    // or we can transfer the exact deposit back if no damage.
    const refundCspr = damage ? 0.001 : Number(depositAmount)
    const amountMotes = Math.floor(refundCspr * 1_000_000_000).toString()
    const transferId = Math.floor(Math.random() * 100000)

    // 2. Build native transfer refunding deposit back to renter
    const session = DeployUtil.ExecutableDeployItem.newTransfer(
      amountMotes,
      CLPublicKey.fromHex(renterWalletAddress),
      undefined,
      transferId
    )

    // Standard native transfer fee is exactly 100,000,000 motes (0.1 CSPR)
    const payment = DeployUtil.standardPayment(100_000_000)

    const deployParams = new DeployUtil.DeployParams(
      CLPublicKey.fromHex(ownerPublicKey),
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
    const message = error instanceof Error ? error.message : "Failed to build return refund deploy"
    return Response.json({ error: message }, { status: 500 })
  }
}
