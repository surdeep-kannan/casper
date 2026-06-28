import { supabase } from "@/lib/supabase"

// GET /api/chat/[id] — Fetch all messages for a rental chat room
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!id) {
      return Response.json({ error: "Rental ID is required" }, { status: 400 })
    }

    const { data: messages, error } = await supabase
      .from("messages")
      .select("*")
      .eq("rental_id", id)
      .order("created_at", { ascending: true })

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json(messages)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch messages"
    return Response.json({ error: message }, { status: 500 })
  }
}

// POST /api/chat/[id] — Send a new message in the chat room
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const { senderId, content } = await req.json()

    if (!id || !senderId || !content?.trim()) {
      return Response.json({ error: "rental_id, sender_id, and content are required" }, { status: 400 })
    }

    const { data: message, error } = await supabase
      .from("messages")
      .insert({
        rental_id: id,
        sender_id: senderId,
        content: content.trim(),
      })
      .select("*")
      .single()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json(message)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to send message"
    return Response.json({ error: message }, { status: 500 })
  }
}
