// app/api/casper/save-contract-hash/route.ts
import fs from "fs"
import path from "path"

export async function POST(req: Request) {
  try {
    const { contractHash } = await req.json()

    if (!contractHash) {
      return Response.json({ error: "contractHash is required" }, { status: 400 })
    }

    const formattedHash = contractHash.startsWith("hash-")
      ? contractHash
      : `hash-${contractHash}`

    const envPath = path.join(process.cwd(), ".env.local")
    let envContent = ""

    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, "utf8")
    }

    // Replace or append CASPER_CONTRACT_HASH
    const regex = /^NEXT_PUBLIC_CASPER_CONTRACT_HASH=.*$/m
    if (regex.test(envContent)) {
      envContent = envContent.replace(
        regex,
        `NEXT_PUBLIC_CASPER_CONTRACT_HASH=${formattedHash}`
      )
    } else {
      envContent += `\nNEXT_PUBLIC_CASPER_CONTRACT_HASH=${formattedHash}\n`
    }

    fs.writeFileSync(envPath, envContent, "utf8")

    return Response.json({ success: true, contractHash: formattedHash })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to save contract hash"
    return Response.json({ error: message }, { status: 500 })
  }
}
