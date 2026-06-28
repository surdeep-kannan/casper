// Zoho Catalyst GLM-4.7-Flash client (text tasks)

const ZOHO_GLM_ENDPOINT = process.env.ZOHO_GLM_ENDPOINT_URL || ""
const ZOHO_GLM_KEY = process.env.ZOHO_GLM_ENDPOINT_KEY || ""
const ZOHO_ORG = process.env.ZOHO_CATALYST_ORG || ""

let cachedToken = ""
let tokenExpiry = 0

export async function getAccessToken(): Promise<string> {
  const clientId = process.env.ZOHO_CLIENT_ID || ""
  const clientSecret = process.env.ZOHO_CLIENT_SECRET || ""
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN || ""

  // If dynamic credentials are not fully configured, fall back to static token
  if (!clientId || !clientSecret || !refreshToken) {
    if (process.env.ZOHO_OAUTH_TOKEN) {
      return process.env.ZOHO_OAUTH_TOKEN
    }
    throw new Error("Zoho Catalyst credentials not configured (ZOHO_OAUTH_TOKEN or OAuth Client/Refresh credentials required)")
  }

  if (cachedToken && Date.now() < tokenExpiry) {
    return cachedToken
  }

  // Detect region based on endpoint URL
  const isIndia = ZOHO_GLM_ENDPOINT.includes(".zoho.in")
  const accountsDomain = isIndia ? "accounts.zoho.in" : "accounts.zoho.com"

  const url = `https://${accountsDomain}/oauth/v2/token?refresh_token=${refreshToken}&client_id=${clientId}&client_secret=${clientSecret}&grant_type=refresh_token`

  const res = await fetch(url, { method: "POST" })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Failed to refresh Zoho token: ${err}`)
  }

  const data = await res.json()
  if (!data.access_token) {
    throw new Error(`Zoho token response did not contain access_token: ${JSON.stringify(data)}`)
  }

  cachedToken = data.access_token
  const expiresIn = data.expires_in || 3600
  tokenExpiry = Date.now() + (expiresIn - 300) * 1000 // Buffer by 5 minutes

  return cachedToken
}

export interface ZohoTextResponse {
  text: string
  source: "zoho" | "fallback"
}

export async function zohoTextPrompt(prompt: string): Promise<ZohoTextResponse> {
  if (!ZOHO_GLM_ENDPOINT || !ZOHO_ORG) {
    throw new Error("Zoho Catalyst endpoint or org ID not configured")
  }

  const token = await getAccessToken()

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Zoho-oauthtoken ${token}`,
    "CATALYST-ORG": ZOHO_ORG,
  }

  // Include endpoint key if provided (required in some Zoho regions/configurations)
  if (ZOHO_GLM_KEY) {
    headers["X-QUICKML-ENDPOINT-KEY"] = ZOHO_GLM_KEY
  }

  const res = await fetch(ZOHO_GLM_ENDPOINT, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: "crm-di-glm47b_30b_it",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 2048,
      temperature: 0.1
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Zoho API error ${res.status}: ${err}`)
  }

  const data = await res.json()
  // GLM returns response in `output`, `text`, `response`, or `result` fields
  let text: string =
    data?.output ?? data?.text ?? data?.response ?? data?.result ?? JSON.stringify(data)

  // Strip Zoho GLM-4.7 thinking/reasoning blocks if present
  const thinkEndIndex = text.indexOf("</think>")
  if (thinkEndIndex !== -1) {
    text = text.slice(thinkEndIndex + "</think>".length)
  }

  return { text: text.trim(), source: "zoho" }
}

export function isZohoConfigured(): boolean {
  const hasDirectToken = !!(ZOHO_GLM_ENDPOINT && ZOHO_ORG && process.env.ZOHO_OAUTH_TOKEN)
  const hasClientCredentials = !!(
    ZOHO_GLM_ENDPOINT &&
    ZOHO_ORG &&
    process.env.ZOHO_CLIENT_ID &&
    process.env.ZOHO_CLIENT_SECRET &&
    process.env.ZOHO_REFRESH_TOKEN
  )
  return hasDirectToken || hasClientCredentials
}
