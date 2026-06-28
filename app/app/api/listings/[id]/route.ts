import { supabase } from "@/lib/supabase"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!id) {
      return Response.json({ error: "Listing ID is required" }, { status: 400 })
    }

    const { data, error } = await supabase
      .from("listings")
      .select(
        `
        *,
        owner:users!listings_owner_id_fkey (
          id,
          phone,
          wallet_address,
          verified
        )
      `
      )
      .eq("id", id)
      .single()

    if (error) {
      if (error.code === "PGRST116") {
        return Response.json({ error: "Listing not found" }, { status: 404 })
      }
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json(data)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch listing"
    return Response.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    if (!id) {
      return Response.json({ error: "Listing ID is required" }, { status: 400 })
    }

    // Only allow updating is_available for now
    const allowedFields: Record<string, unknown> = {}
    if (typeof body.is_available === "boolean") {
      allowedFields.is_available = body.is_available
    }

    if (Object.keys(allowedFields).length === 0) {
      return Response.json({ error: "No valid fields to update" }, { status: 400 })
    }

    const { error } = await supabase
      .from("listings")
      .update(allowedFields)
      .eq("id", id)

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update listing"
    return Response.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!id) {
      return Response.json({ error: "Listing ID is required" }, { status: 400 })
    }

    // Delete any associated rentals first (FK constraint)
    await supabase.from("rentals").delete().eq("listing_id", id)

    // Delete the listing
    const { error } = await supabase.from("listings").delete().eq("id", id)

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete listing"
    return Response.json({ error: message }, { status: 500 })
  }
}
