import { zohoTextPrompt, isZohoConfigured, getAccessToken } from "@/lib/zoho"

async function searchWebSpecs(productName: string): Promise<string> {
  try {
    const query = encodeURIComponent(`${productName} specs key features`)
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${query}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    })
    if (!res.ok) return ""
    const html = await res.text()
    const matches = html.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)
    if (!matches || matches.length === 0) return ""

    return matches
      .slice(0, 4)
      .map((snippet) => {
        return snippet
          .replace(/<[^>]*>/g, "")
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, "&")
          .replace(/&#x27;/g, "'")
          .trim()
      })
      .join("\n\n")
  } catch (e) {
    console.error("Web search failed:", e)
    return ""
  }
}

function extractJSONArray(text: string): string[] | null {
  let cleanText = text.replace(/```json/gi, "").replace(/```/g, "").trim()

  const startIndex = cleanText.indexOf("[")
  if (startIndex === -1) return null

  const endIndex = cleanText.lastIndexOf("]")
  if (endIndex === -1 || endIndex < startIndex) return null

  const jsonSub = cleanText.slice(startIndex, endIndex + 1)
  try {
    return JSON.parse(jsonSub) as string[]
  } catch {
    const nonGreedyMatch = cleanText.match(/\[[\s\S]*?\]/)
    if (nonGreedyMatch) {
      try {
        return JSON.parse(nonGreedyMatch[0]) as string[]
      } catch {
        return null
      }
    }
    return null
  }
}

function containsPlaceholders(arr: string[]): boolean {
  const placeholders = ["feature a", "feature b", "feature 1", "feature 2", "string 1", "string 2", "placeholder", "string"]
  return arr.some((item) => {
    const val = item.toLowerCase().trim()
    return placeholders.some((p) => val.includes(p))
  })
}

export async function POST(req: Request) {
  try {
    // ── x402 Micropayment Gate ─────────────────────────────────────────────
    // AI feature checks cost 0.01 CSPR per call, paid via Casper x402 protocol.
    // In development mode, payment is bypassed automatically.
    const { buildPaymentRequired, verifyPayment } = await import("@/lib/x402")
    const paymentHeader = req.headers.get("x-payment")
    const resource = new URL(req.url).pathname

    const paymentCheck = await verifyPayment(paymentHeader, resource)
    if (!paymentCheck.valid) {
      const paymentDetails = buildPaymentRequired(resource)
      return Response.json(
        { error: "Payment required", x402: paymentDetails },
        {
          status: 402,
          headers: {
            "X-Payment-Required": JSON.stringify(paymentDetails),
            "Access-Control-Expose-Headers": "X-Payment-Required",
          },
        }
      )
    }
    // ── End x402 Gate ──────────────────────────────────────────────────────

    const { productName } = await req.json()
    if (!productName?.trim()) {
      return Response.json({ error: "productName is required" }, { status: 400 })
    }

    if (!isZohoConfigured()) {
      console.warn("[Features] Zoho not configured — returning empty list")
      return Response.json({ features: [], source: "fallback" })
    }

    const webInfo = await searchWebSpecs(productName)

    try {
      const prompt = `Specs:\n${webInfo}\n\nList exactly 6 key features or components of ${productName} as a JSON array of short strings. Example format: ["Carbon fiber frame", "11-speed gears", "Hydraulic disc brakes"]. Respond ONLY with the JSON array.`

      const systemMessage = "You are a product spec generator. Do NOT show reasoning or output thinking. Do NOT use placeholders. Output ONLY the raw JSON array."
      
      const token = await getAccessToken()
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "Authorization": `Zoho-oauthtoken ${token}`,
        "CATALYST-ORG": process.env.ZOHO_CATALYST_ORG || "",
      }
      if (process.env.ZOHO_GLM_ENDPOINT_KEY) {
        headers["X-QUICKML-ENDPOINT-KEY"] = process.env.ZOHO_GLM_ENDPOINT_KEY
      }

      const res = await fetch(process.env.ZOHO_GLM_ENDPOINT_URL!, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: "crm-di-glm47b_30b_it",
          messages: [
            { role: "system", content: systemMessage },
            { role: "user", content: prompt }
          ],
          max_tokens: 2048,
          temperature: 0.1
        })
      })

      if (!res.ok) {
        throw new Error(`Zoho API error ${res.status}`)
      }

      const data = await res.json()
      let text: string = data?.output ?? data?.text ?? data?.response ?? data?.result ?? ""
      
      const thinkEndIndex = text.indexOf("</think>")
      if (thinkEndIndex !== -1) {
        text = text.slice(thinkEndIndex + "</think>".length)
      }

      const features = extractJSONArray(text)
      if (features && features.length > 0 && !containsPlaceholders(features)) {
        return Response.json({ features, source: "zoho" })
      }
      throw new Error("Could not parse response or returned placeholders")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ""
      console.warn("[Features] Zoho error:", msg, "— returning empty list")
      return Response.json({ features: [], source: "fallback" })
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch features"
    return Response.json({ error: message }, { status: 500 })
  }
}




