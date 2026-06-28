// app/api/mcp/route.ts
// Model Context Protocol (MCP) Server for the Casper Network
// Allows LLMs to query contract state, balance, and transaction status.

import { getContractState, getAccountBalance, getDeployStatus } from "@/lib/cspr-cloud"

// List of available MCP tools
const TOOLS = [
  {
    name: "check_item_status",
    description: "Check if an item is rented or available on-chain in the PeerRent contract",
    inputSchema: {
      type: "object",
      properties: {
        itemId: {
          type: "string",
          description: "The unique ID of the listing item (e.g. camera-01)",
        },
      },
      required: ["itemId"],
    },
  },
  {
    name: "get_account_balance",
    description: "Retrieve the CSPR balance of a Casper account using its public key",
    inputSchema: {
      type: "object",
      properties: {
        publicKeyHex: {
          type: "string",
          description: "The hexadecimal public key of the Casper account",
        },
      },
      required: ["publicKeyHex"],
    },
  },
  {
    name: "verify_transaction",
    description: "Check the status of a Casper deploy (transaction) by its hash",
    inputSchema: {
      type: "object",
      properties: {
        deployHash: {
          type: "string",
          description: "The deploy hash of the transaction to verify",
        },
      },
      required: ["deployHash"],
    },
  },
]

export async function GET() {
  // Returns list of tools (MCP standard)
  return Response.json({ tools: TOOLS })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { method, params } = body

    // Support standard JSON-RPC format or simple POST format
    const toolName = body.name ?? params?.name ?? method
    const toolArgs = body.arguments ?? params?.arguments ?? body.args ?? {}

    if (!toolName) {
      return Response.json({ error: "Missing tool name" }, { status: 400 })
    }

    let result = {}

    switch (toolName) {
      case "check_item_status": {
        const { itemId } = toolArgs
        if (!itemId) {
          return Response.json({ error: "itemId is required" }, { status: 400 })
        }

        const contractHash = process.env.NEXT_PUBLIC_CASPER_CONTRACT_HASH ?? ""
        if (!contractHash) {
          result = { error: "Contract hash not configured in .env.local" }
          break
        }

        try {
          const state = await getContractState(contractHash)
          // Look up named keys or state variables in the contract dictionary
          const isRentedKey = `item_is_rented_${itemId}`
          const isRented = state?.named_keys?.find((k: any) => k.name === isRentedKey)?.value ?? false

          result = {
            itemId,
            contractHash,
            isRented,
            status: isRented ? "Rented" : "Available",
          }
        } catch (err: any) {
          result = { error: `Failed to query contract: ${err.message}` }
        }
        break
      }

      case "get_account_balance": {
        const { publicKeyHex } = toolArgs
        if (!publicKeyHex) {
          return Response.json({ error: "publicKeyHex is required" }, { status: 400 })
        }

        const balanceData = await getAccountBalance(publicKeyHex)
        result = {
          publicKeyHex,
          balanceCspr: balanceData.balanceCspr,
          balanceMotes: balanceData.balanceMotes,
        }
        break
      }

      case "verify_transaction": {
        const { deployHash } = toolArgs
        if (!deployHash) {
          return Response.json({ error: "deployHash is required" }, { status: 400 })
        }

        const statusData = await getDeployStatus(deployHash)
        result = {
          deployHash,
          status: statusData.status,
          errorMessage: statusData.errorMessage ?? null,
        }
        break
      }

      default:
        return Response.json({ error: `Unknown tool: ${toolName}` }, { status: 404 })
    }

    return Response.json({
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to execute tool"
    return Response.json({ error: message }, { status: 500 })
  }
}
