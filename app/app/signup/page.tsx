"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import toast from "react-hot-toast"

export default function SignupPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleWalletConnect() {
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

      const res = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: publicKey }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Failed to connect wallet")

      localStorage.setItem("user_id", data.userId)
      localStorage.setItem("casper_public_key", publicKey)

      if (data.isNew) {
        toast.success("Welcome to PeerRent! Account created.")
      } else {
        toast.success("Welcome back!")
      }
      router.push("/")
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to connect wallet")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="mb-10 text-center">
          <Link href="/" className="text-2xl font-bold text-emerald-400">PeerRent</Link>
          <h1 className="text-3xl font-bold text-white mt-4">Get Started</h1>
          <p className="mt-2 text-gray-400 text-sm">
            Connect your Casper Wallet to sign up or log in — no forms, no passwords.
          </p>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 space-y-6 relative overflow-hidden">
          {/* Subtle glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-24 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Steps */}
          <div className="space-y-3">
            {[
              { icon: "🦊", title: "Install Casper Wallet", desc: "Browser extension from casperwallet.io" },
              { icon: "🪙", title: "Get Testnet CSPR", desc: "Free tokens from testnet.cspr.live/tools/faucet" },
              { icon: "✦", title: "Connect & Go", desc: "One click — you're in. No email. No password." },
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-gray-800/50">
                <span className="text-xl">{step.icon}</span>
                <div>
                  <p className="text-white text-sm font-semibold">{step.title}</p>
                  <p className="text-gray-500 text-xs">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* CTA */}
          <button
            onClick={handleWalletConnect}
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm transition-all shadow-lg hover:shadow-emerald-500/20 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="animate-pulse">Connecting...</span>
            ) : (
              <>✦ Connect Casper Wallet</>
            )}
          </button>

          <p className="text-center text-gray-600 text-xs">
            No personal data is collected or stored. Your identity is your wallet.
          </p>
        </div>

        <div className="mt-6 text-center text-xs text-gray-500">
          Already connected?{" "}
          <Link href="/login" className="text-emerald-400 hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
