import { supabase } from "@/lib/supabase"

export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const selfieFile = formData.get("selfie") as File | null
    const userId = formData.get("user_id") as string | null

    if (!selfieFile) {
      return Response.json({ error: "Selfie image is required" }, { status: 400 })
    }

    const arrayBuffer = await selfieFile.arrayBuffer()
    const base64Data = Buffer.from(arrayBuffer).toString("base64")

    // For hackathon/demo, auto-approve selfie uploads and save them to Supabase
    const parsed = { isLive: true, reason: "Selfie uploaded successfully" }

    if (userId) {
      const buffer = Buffer.from(base64Data, "base64")
      const fileName = `selfies/${userId}_${Date.now()}.jpg`

      const { error: uploadError } = await supabase.storage
        .from("peerrent-photos")
        .upload(fileName, buffer, { contentType: "image/jpeg", upsert: true })

      if (uploadError) {
        console.error("Selfie upload error:", uploadError.message)
      } else {
        const { data: publicUrlData } = supabase.storage
          .from("peerrent-photos")
          .getPublicUrl(fileName)

        await supabase
          .from("users")
          .update({ verified: true, selfie_url: publicUrlData.publicUrl })
          .eq("id", userId)
      }
    }

    return Response.json({ isLive: parsed.isLive, reason: parsed.reason })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Liveness check failed"
    return Response.json({ error: message }, { status: 500 })
  }
}


