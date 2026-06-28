// app/api/casper/deploy-status/route.ts
import { getDeployStatus } from "@/lib/cspr-cloud"

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const hash = url.searchParams.get("hash")

    if (!hash) {
      return Response.json({ error: "hash parameter is required" }, { status: 400 })
    }

    const result = await getDeployStatus(hash)
    return Response.json(result)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch deploy status"
    return Response.json({ error: message }, { status: 500 })
  }
}
