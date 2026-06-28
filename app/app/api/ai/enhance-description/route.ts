import { zohoTextPrompt, isZohoConfigured } from "@/lib/zoho"

export async function POST(req: Request) {
  try {
    const { productName, description, confirmedFeatures, issuesText } = await req.json()

    if (!issuesText?.trim()) {
      return Response.json({ enhancedDescription: description })
    }

    if (!isZohoConfigured()) {
      const fallback = `${description || ""}${description ? "\n\n" : ""}Note: ${issuesText}`
      return Response.json({ enhancedDescription: fallback, source: "fallback" })
    }

    try {
      const featuresStr = confirmedFeatures?.length ? confirmedFeatures.join(", ") : "not specified"
      const prompt = `You are helping a rental marketplace owner update their product listing description.

Product: "${productName}"
Current description: "${description || "No description provided."}"
Confirmed working features: ${featuresStr}
Owner reports these issues/problems: "${issuesText}"

Your task:
1. Start with the current description as a base.
2. If the owner reports something is broken/not working, find any mention of that feature in the description and either remove it or add a note like "(not working)" next to it.
3. If the issue is not mentioned in the description, add a clear note at the end like "Note: [issue]".
4. Keep the tone factual and honest.
5. Do NOT add marketing fluff. Keep it concise.
6. Return ONLY the updated description text, no JSON, no extra formatting.`

      const { text } = await zohoTextPrompt(prompt)
      return Response.json({ enhancedDescription: text.trim(), source: "zoho" })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ""
      console.warn("[EnhanceDesc] Zoho error:", msg, "— appending issues manually")
      const fallback = `${description || ""}${description ? "\n\n" : ""}Note: ${issuesText}`
      return Response.json({ enhancedDescription: fallback, source: "fallback" })
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to enhance description"
    return Response.json({ error: message }, { status: 500 })
  }
}
