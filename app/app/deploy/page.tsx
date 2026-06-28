"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import { DeployUtil, CLPublicKey, RuntimeArgs, CLValueBuilder } from "casper-js-sdk"

export default function DeployPage() {
  const [walletConnected, setWalletConnected] = useState(false)
  const [publicKey, setPublicKey] = useState<string | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<string>("")
  const [deployHash, setDeployHash] = useState<string | null>(null)
  const [contractHash, setContractHash] = useState<string | null>(null)

  useEffect(() => {
    checkConnection()
  }, [])

  async function checkConnection() {
    const { getCasperWallet } = await import("@/lib/casper")
    const wallet = getCasperWallet()
    if (wallet) {
      try {
        const connected = await wallet.isConnected()
        if (connected) {
          const key = await wallet.getActivePublicKey()
          setPublicKey(key)
          setWalletConnected(true)
          fetchBalance(key)
        }
      } catch (err) {
        console.warn("Failed to check Casper Wallet status:", err)
      }
    }
  }

  async function fetchBalance(key: string) {
    try {
      const res = await fetch(`/api/casper/balance?publicKey=${key}`)
      if (res.ok) {
        const data = await res.json()
        setBalance(data.balanceCspr)
      }
    } catch (err) {
      console.error("Failed to fetch balance:", err)
    }
  }

  async function connectWallet() {
    const { getCasperWallet } = await import("@/lib/casper")
    const wallet = getCasperWallet()
    if (!wallet) {
      window.open("https://www.casperwallet.io/", "_blank")
      return
    }

    try {
      await wallet.requestConnection()
      const key = await wallet.getActivePublicKey()
      setPublicKey(key)
      setWalletConnected(true)
      fetchBalance(key)
      toast.success("Wallet connected!")
    } catch {
      toast.error("Connection request rejected.")
    }
  }

  async function handleDeploy() {
    if (!publicKey) {
      toast.error("Please connect your Casper Wallet first.")
      return
    }

    setLoading(true)
    setStatus("Fetching contract WASM from server...")

    try {
      // 1. Get WASM binary base64
      const wasmRes = await fetch("/api/casper/contract-wasm")
      if (!wasmRes.ok) {
        const err = await wasmRes.json()
        throw new Error(err.error ?? "Failed to fetch WASM binary")
      }
      const { wasm: base64Wasm } = await wasmRes.json()
      
      // Browser-safe base64 to Uint8Array conversion
      const binaryString = window.atob(base64Wasm)
      const wasmBytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        wasmBytes[i] = binaryString.charCodeAt(i)
      }

      setStatus("Building Casper deploy structure...")
      const senderPublicKey = CLPublicKey.fromHex(publicKey)

      // Casper contract deployment uses newModuleBytes
      // 350 CSPR is the recommended minimum payment/gas for custom WASM installations
      const deployParams = new DeployUtil.DeployParams(
        senderPublicKey,
        "casper-test",
        1,
        1800000
      )

      const deployArgs = RuntimeArgs.fromMap({
        odra_cfg_constructor: CLValueBuilder.string("init"),
        odra_cfg_package_hash_key_name: CLValueBuilder.string("peerrent_package_hash"),
        odra_cfg_allow_key_override: CLValueBuilder.bool(true),
        odra_cfg_is_upgradable: CLValueBuilder.bool(false),
        odra_cfg_is_upgrade: CLValueBuilder.bool(false),
      })

      const deploy = DeployUtil.makeDeploy(
        deployParams,
        DeployUtil.ExecutableDeployItem.newModuleBytes(
          wasmBytes,
          deployArgs
        ),
        DeployUtil.standardPayment(350 * 1_000_000_000) // 350 CSPR in motes
      )

      setStatus("Requesting Casper Wallet signature...")
      const deployJson = DeployUtil.deployToJson(deploy)

      const { getCasperWallet } = await import("@/lib/casper")
      const wallet = getCasperWallet()
      if (!wallet) {
        throw new Error("Casper Wallet extension not found.")
      }

      const signResult = await wallet.sign(
        JSON.stringify(deployJson),
        publicKey
      )

      if (signResult.cancelled) {
        throw new Error("Transaction cancelled by user.")
      }

      setStatus("Sending signed deploy to Casper Node...")
      const sendRes = await fetch("/api/casper/send-deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deployJson,
          signature: signResult.signature,
          signerPublicKey: publicKey,
        }),
      })

      if (!sendRes.ok) {
        const err = await sendRes.json()
        throw new Error(err.error ?? "Failed to send deploy")
      }

      const { deployHash: returnedHash } = await sendRes.json()
      setDeployHash(returnedHash)
      setStatus(`Deploy sent! Hash: ${returnedHash}. Waiting for confirmation...`)
      toast.success("Transaction submitted!")

      // Start polling status
      pollDeployStatus(returnedHash)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Deployment failed")
      setLoading(false)
      setStatus("")
    }
  }

  async function pollDeployStatus(hash: string) {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/casper/deploy-status?hash=${hash}`)
        if (res.ok) {
          const data = await res.json()
          if (data.status === "success") {
            clearInterval(interval)
            setStatus("Transaction verified! Extracting contract hash...")
            fetchContractHash(hash)
          } else if (data.status === "failed") {
            clearInterval(interval)
            setStatus(`Transaction failed: ${data.errorMessage ?? "Reverted"}`)
            setLoading(false)
            toast.error("Contract installation failed")
          }
        }
      } catch (err) {
        console.error("Polling error:", err)
      }
    }, 5000)
  }

  async function fetchContractHash(txHash: string) {
    try {
      // Find the contract hash via our backend deploy-status endpoint (avoids CORS)
      const res = await fetch(`/api/casper/deploy-status?hash=${txHash}`)
      if (!res.ok) {
        throw new Error("Could not fetch details from deploy status proxy")
      }

      const data = await res.json()
      // Casper deploys return the created contract hash inside execution_results -> transform
      const transforms = data?.execution_results?.[0]?.result?.Success?.effect?.transforms
      let contractHashResult = null

      // 1. Try Casper v2 (ContractPackage version write)
      const packageTransform = transforms?.find(
        (t: any) => t.kind?.Write?.ContractPackage?.versions?.length > 0
      )
      if (packageTransform) {
        const versions = packageTransform.kind.Write.ContractPackage.versions
        const latest = versions[versions.length - 1]
        if (latest?.contract_hash) {
          contractHashResult = latest.contract_hash.replace("contract-", "hash-")
        }
      }

      // 2. Fallback to Casper v1 (WriteContract transform)
      if (!contractHashResult) {
        contractHashResult = transforms?.find(
          (t: any) => t.key?.startsWith("hash-") && t.transform === "WriteContract"
        )?.key
      }

      if (contractHashResult) {
        setContractHash(contractHashResult)
        setStatus("Contract successfully deployed!")
        toast.success("Contract deployed successfully!")
        
        // Auto-save the contract hash into .env.local
        saveHashToServer(contractHashResult)
      } else {
        setStatus("Deployment succeeded, but could not auto-resolve contract hash. Please check your account on Casper.live.")
        setLoading(false)
      }
    } catch (err) {
      console.error(err)
      setStatus("Deployment succeeded. Failed to retrieve contract hash automatically.")
      setLoading(false)
    }
  }

  async function saveHashToServer(hash: string) {
    try {
      const res = await fetch("/api/casper/save-contract-hash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractHash: hash }),
      })

      if (res.ok) {
        toast.success("Contract hash saved to .env.local automatically!")
      }
      setLoading(false)
    } catch (err) {
      console.error(err)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-black text-gray-100 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-lg bg-gray-900 border border-gray-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden">
        {/* Glow effect */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
          <span>🛡️</span> Casper Contract Deployer
        </h1>
        <p className="text-gray-400 text-sm mb-6">
          Deploy the PeerRent contract to Casper Testnet and save the config automatically.
        </p>

        <div className="space-y-6">
          {/* Wallet status */}
          <div className="bg-gray-800/40 border border-gray-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-400 text-sm">Wallet Status</span>
              {walletConnected ? (
                <span className="text-emerald-400 text-sm font-semibold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Connected
                </span>
              ) : (
                <span className="text-amber-400 text-sm font-semibold">Disconnected</span>
              )}
            </div>

            {publicKey && (
              <div className="flex justify-between items-center border-t border-gray-800/60 pt-3">
                <span className="text-gray-400 text-sm">Public Key</span>
                <span className="text-white text-xs font-mono bg-black/40 px-2.5 py-1 rounded border border-gray-800/80 max-w-[200px] truncate" title={publicKey}>
                  {publicKey}
                </span>
              </div>
            )}

            {walletConnected && (
              <div className="flex justify-between items-center border-t border-gray-800/60 pt-3">
                <span className="text-gray-400 text-sm">CSPR Balance</span>
                <span className="text-white text-sm font-bold">
                  {balance !== null ? `${balance.toFixed(2)} CSPR` : "Loading..."}
                </span>
              </div>
            )}
          </div>

          {/* Action button */}
          {!walletConnected ? (
            <button
              onClick={connectWallet}
              className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold transition-all hover:scale-[1.01] active:scale-[0.99] shadow-lg shadow-emerald-500/10 cursor-pointer"
            >
              Connect Casper Wallet
            </button>
          ) : (
            <div className="space-y-3">
              {balance !== null && balance < 350 && (
                <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs rounded-xl p-3.5 leading-relaxed">
                  ⚠️ <strong>Insufficient Balance:</strong> Deploying the smart contract requires approximately <strong>350 CSPR</strong> to cover gas. Get free testnet tokens from the Faucet:{" "}
                  <a
                    href="https://testnet.cspr.live/tools/faucet"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-emerald-400 hover:text-emerald-300 font-semibold"
                  >
                    Casper Testnet Faucet
                  </a>
                </div>
              )}

              <button
                onClick={handleDeploy}
                disabled={loading || (balance !== null && balance < 350)}
                className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-emerald-500/10 cursor-pointer"
              >
                {loading ? "Deploying..." : "Deploy PeerRent Contract"}
              </button>
            </div>
          )}

          {/* Progress / logs status */}
          {status && (
            <div className="bg-black/50 border border-gray-800 rounded-xl p-4">
              <span className="block text-gray-500 text-[10px] font-semibold uppercase tracking-wider mb-2">
                Deployment Console Logs
              </span>
              <div className="flex gap-3 items-center">
                {loading && (
                  <div className="w-4 h-4 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin flex-shrink-0" />
                )}
                <p className="text-gray-300 text-xs leading-relaxed font-mono">
                  {status}
                </p>
              </div>
            </div>
          )}

          {/* Succeeded info */}
          {contractHash && (
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4 space-y-3">
              <span className="block text-emerald-400 text-xs font-semibold">
                🎉 Contract Deployed successfully!
              </span>
              <div className="space-y-1">
                <span className="block text-gray-500 text-[10px] uppercase font-semibold">Contract Hash</span>
                <span className="block text-white text-xs font-mono select-all bg-black/40 px-2 py-1.5 rounded border border-gray-800">
                  {contractHash}
                </span>
              </div>
              <div className="pt-2 border-t border-emerald-500/10 flex justify-between items-center text-xs">
                <span className="text-gray-400">Environment configuration</span>
                <span className="text-emerald-400 font-semibold">Updated & Saved! ✅</span>
              </div>
              <Link
                href="/list"
                className="block text-center w-full py-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-semibold text-xs transition-colors mt-2"
              >
                Proceed to List Items
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
