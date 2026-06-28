// app/api/casper/balance/route.ts
import { getAccountBalance } from "@/lib/cspr-cloud"

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const publicKeyHex = url.searchParams.get("publicKey")

    if (!publicKeyHex) {
      return Response.json({ error: "publicKey is required" }, { status: 400 })
    }

    const { balanceCspr, balanceMotes } = await getAccountBalance(publicKeyHex)
    return Response.json({ balanceCspr, balanceMotes })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch balance"
    return Response.json({ error: message }, { status: 500 })
  }
}
