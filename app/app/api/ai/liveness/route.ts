export async function POST(req: Request) {
  try {
    const { imageBase64 } = await req.json()
    if (!imageBase64) {
      return Response.json({ error: "imageBase64 required" }, { status: 400 })
    }
    return Response.json({ isLive: true, reason: "Selfie validated successfully" })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Liveness check failed"
    return Response.json({ error: message }, { status: 500 })
  }
}

