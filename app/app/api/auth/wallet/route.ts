import { supabase } from "@/lib/supabase"

// Unified wallet-auth: auto-registers on first connect, logs in on subsequent connects
export async function POST(req: Request) {
  try {
    const { walletAddress } = await req.json()
    if (!walletAddress) {
      return Response.json({ error: "walletAddress is required" }, { status: 400 })
    }

    // Check if user already exists
    const { data: existing, error: lookupErr } = await supabase
      .from("users")
      .select("id, wallet_address")
      .eq("wallet_address", walletAddress)
      .maybeSingle()

    if (lookupErr) {
      return Response.json({ error: lookupErr.message }, { status: 500 })
    }

    if (existing) {
      // Existing user — just log them in
      return Response.json({ success: true, userId: existing.id, isNew: false })
    }

    // New user — auto-register with just their wallet address
    const { data: created, error: insertErr } = await supabase
      .from("users")
      .insert({ wallet_address: walletAddress, verified: true })
      .select("id")
      .single()

    if (insertErr) {
      return Response.json({ error: insertErr.message }, { status: 500 })
    }

    return Response.json({ success: true, userId: created.id, isNew: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Wallet auth failed"
    return Response.json({ error: message }, { status: 500 })
  }
}
