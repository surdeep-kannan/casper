export async function POST(req: Request) {
  try {
    const { beforeUrl, afterUrl } = await req.json()
    if (!beforeUrl || !afterUrl) {
      return Response.json({ error: "beforeUrl and afterUrl are required" }, { status: 400 })
    }
    return Response.json({ damageDetected: false, reason: "Physical verification requested", severity: "none" })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Damage check failed"
    return Response.json({ error: message }, { status: 500 })
  }
}

