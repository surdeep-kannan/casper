import { supabase } from "@/lib/supabase"

export async function POST(req: Request) {
  try {
    const { walletAddress, phone } = await req.json()

    if (walletAddress) {
      // 1. Wallet-based login
      const { data: user, error } = await supabase
        .from("users")
        .select("id, phone, wallet_address, verified")
        .eq("wallet_address", walletAddress)
        .maybeSingle()

      if (error) {
        return Response.json({ error: error.message }, { status: 500 })
      }

      if (!user) {
        return Response.json(
          { error: "No account found with this wallet address. Please sign up first." },
          { status: 404 }
        )
      }

      return Response.json({ success: true, userId: user.id, user })
    }

    if (phone) {
      // 2. Phone-based lookup (OTP is verified client-side or mocked)
      const { data: user, error } = await supabase
        .from("users")
        .select("id, phone, wallet_address, verified")
        .eq("phone", phone)
        .maybeSingle()

      if (error) {
        return Response.json({ error: error.message }, { status: 500 })
      }

      if (!user) {
        return Response.json(
          { error: "No account found with this phone number. Please sign up first." },
          { status: 404 }
        )
      }

      return Response.json({ success: true, userId: user.id, user })
    }

    return Response.json({ error: "walletAddress or phone is required" }, { status: 400 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to login"
    return Response.json({ error: message }, { status: 500 })
  }
}
