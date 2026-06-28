import { supabase } from "@/lib/supabase"

export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const rentalId = formData.get("rentalId") as string
    const renterNotes = (formData.get("renterNotes") as string) || ""
    const afterPhotos = formData.getAll("afterPhotos") as File[]

    if (!rentalId) {
      return Response.json({ error: "rentalId is required" }, { status: 400 })
    }

    const { data: rental, error: rentalError } = await supabase
      .from("rentals")
      .select("*, listing:listings!rentals_listing_id_fkey(owner_id, photos)")
      .eq("id", rentalId)
      .single()

    if (rentalError || !rental) {
      return Response.json({ error: "Rental not found" }, { status: 404 })
    }

    if (rental.status !== "active") {
      return Response.json({ error: "Rental is not active" }, { status: 409 })
    }

    // Upload after-photos
    const afterPhotoUrls: string[] = []
    for (const photo of afterPhotos) {
      const arrayBuffer = await photo.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      const ext = photo.name.split(".").pop() || "jpg"
      const fileName = `returns/${rentalId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from("peerrent-photos")
        .upload(fileName, buffer, { contentType: photo.type || "image/jpeg", upsert: false })

      if (uploadError) {
        return Response.json({ error: `Photo upload failed: ${uploadError.message}` }, { status: 500 })
      }

      const { data: urlData } = supabase.storage.from("peerrent-photos").getPublicUrl(fileName)
      afterPhotoUrls.push(urlData.publicUrl)
    }

    // Set to pending_verification — owner must physically inspect and approve
    const { error: updateError } = await supabase
      .from("rentals")
      .update({
        after_photos: afterPhotoUrls,
        renter_notes: renterNotes,
        status: "pending_verification",
      })
      .eq("id", rentalId)

    if (updateError) {
      return Response.json({ error: updateError.message }, { status: 500 })
    }

    return Response.json({ success: true, status: "pending_verification" })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to process return"
    return Response.json({ error: message }, { status: 500 })
  }
}
