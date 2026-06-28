// app/api/casper/contract-wasm/route.ts
import fs from "fs"
import path from "path"

export async function GET() {
  try {
    const wasmPath = path.join(
      process.cwd(),
      "..",
      "peerrent-contract",
      "wasm",
      "PeerRent.wasm"
    )

    if (!fs.existsSync(wasmPath)) {
      return Response.json(
        { error: "Contract WASM file not found. Please compile the contract first." },
        { status: 404 }
      )
    }

    const wasmBuffer = fs.readFileSync(wasmPath)
    const base64Wasm = wasmBuffer.toString("base64")

    return Response.json({ wasm: base64Wasm })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to load contract WASM"
    return Response.json({ error: message }, { status: 500 })
  }
}
