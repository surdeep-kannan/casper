import { supabase } from "@/lib/supabase"

export async function POST(req: Request) {
  try {
    const { rentalId, ownerId, action, ownerNotes, txHash } = await req.json()

    if (!rentalId || !ownerId || !action) {
      return Response.json({ error: "rentalId, ownerId, and action are required" }, { status: 400 })
    }

    if (!["approve", "dispute"].includes(action)) {
      return Response.json({ error: "action must be 'approve' or 'dispute'" }, { status: 400 })
    }

    // Fetch rental + verify owner
    const { data: rental, error: rentalError } = await supabase
      .from("rentals")
      .select("*, listing:listings!rentals_listing_id_fkey(id, owner_id)")
      .eq("id", rentalId)
      .single()

    if (rentalError || !rental) {
      return Response.json({ error: "Rental not found" }, { status: 404 })
    }

    if (rental.listing?.owner_id !== ownerId) {
      return Response.json({ error: "Only the item owner can verify this return" }, { status: 403 })
    }

    if (rental.status !== "pending_verification") {
      return Response.json({ error: "This rental is not pending verification" }, { status: 409 })
    }

    const newStatus = action === "approve" ? "returned" : "disputed"

    // Update rental status
    const updatePayload: Record<string, any> = {
      status: newStatus,
      damage_detected: action === "dispute",
      owner_verification_notes: ownerNotes || null,
    }

    if (txHash) {
      updatePayload.tx_hash = txHash
    }

    const { error: updateError } = await supabase
      .from("rentals")
      .update(updatePayload)
      .eq("id", rentalId)

    if (updateError) {
      return Response.json({ error: updateError.message }, { status: 500 })
    }

    return Response.json({
      success: true,
      status: newStatus,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Verification failed"
    return Response.json({ error: message }, { status: 500 })
  }
}
