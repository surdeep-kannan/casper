"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import toast from "react-hot-toast"

export default function LoginPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleWalletLogin() {
    const { getCasperWallet } = await import("@/lib/casper")
    const wallet = getCasperWallet()
    if (!wallet) {
      toast.error("Casper Wallet not found. Please install it first.")
      window.open("https://www.casperwallet.io/", "_blank")
      return
    }

    setLoading(true)
    try {
      await wallet.requestConnection()
      const publicKey = await wallet.getActivePublicKey()

      // Wallet auth: auto-registers if new, logs in if existing
      const res = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: publicKey }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Failed to authenticate")

      localStorage.setItem("user_id", data.userId)
      localStorage.setItem("casper_public_key", publicKey)

      toast.success(data.isNew ? "Welcome to PeerRent!" : "Welcome back!")
      router.push("/")
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to connect wallet")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="text-2xl font-bold text-emerald-400">PeerRent</Link>
          <h1 className="text-3xl font-bold text-white mt-4">Sign In</h1>
          <p className="mt-2 text-gray-400 text-sm">
            Use your Casper Wallet — no password needed.
          </p>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 space-y-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-36 h-36 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          <button
            onClick={handleWalletLogin}
            disabled={loading}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm transition-all shadow-lg hover:shadow-emerald-500/20 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="animate-pulse">Connecting wallet...</span>
            ) : (
              <>✦ Connect Casper Wallet</>
            )}
          </button>

          <p className="text-center text-gray-600 text-xs pt-2">
            No email. No password. Your wallet is your identity.
          </p>
        </div>

        <p className="text-center text-gray-500 text-xs mt-6">
          New here?{" "}
          <Link href="/signup" className="text-emerald-400 hover:underline">
            Get started
          </Link>
        </p>
      </div>
    </div>
  )
}
