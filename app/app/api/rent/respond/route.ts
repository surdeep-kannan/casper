import { supabase } from "@/lib/supabase"

export async function POST(req: Request) {
  try {
    const { rentalId, ownerId, action } = await req.json()

    if (!rentalId || !ownerId || !action) {
      return Response.json({ error: "rentalId, ownerId, and action are required" }, { status: 400 })
    }

    if (!["accept", "decline"].includes(action)) {
      return Response.json({ error: "action must be 'accept' or 'decline'" }, { status: 400 })
    }

    // Fetch rental details + confirm ownership of listing
    const { data: rental, error: rentalError } = await supabase
      .from("rentals")
      .select("*, listing:listings!rentals_listing_id_fkey(id, owner_id, title)")
      .eq("id", rentalId)
      .single()

    if (rentalError || !rental) {
      return Response.json({ error: "Rental request not found" }, { status: 404 })
    }

    if (rental.listing?.owner_id !== ownerId) {
      return Response.json({ error: "Only the item owner can respond to this request" }, { status: 403 })
    }

    if (rental.status !== "pending_approval") {
      return Response.json({ error: "This request has already been processed" }, { status: 409 })
    }

    const newStatus = action === "accept" ? "active" : "declined"

    // Update rental status
    const { error: updateError } = await supabase
      .from("rentals")
      .update({ status: newStatus })
      .eq("id", rentalId)

    if (updateError) {
      return Response.json({ error: updateError.message }, { status: 500 })
    }

    // If accepted — mark listing as rented (unavailable)
    if (action === "accept") {
      const { error: listingError } = await supabase
        .from("listings")
        .update({ is_available: false })
        .eq("id", rental.listing?.id)

      if (listingError) {
        console.error("Failed to mark listing unavailable:", listingError.message)
      }
    }

    return Response.json({
      success: true,
      status: newStatus,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to respond to request"
    return Response.json({ error: message }, { status: 500 })
  }
}
