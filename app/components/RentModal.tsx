"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"

interface RentModalProps {
  listingId: string
  ownerId: string
  pricePerDay: number
  depositAmount: number
}

export default function RentModal({
  listingId,
  ownerId,
  pricePerDay,
  depositAmount,
}: RentModalProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [pickupContact, setPickupContact] = useState("")
  const [loading, setLoading] = useState(false)
  const [publicKey, setPublicKey] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [isOwner, setIsOwner] = useState(false)

  useEffect(() => {
    const key = localStorage.getItem("casper_public_key")
    const uid = localStorage.getItem("user_id")
    setPublicKey(key)
    setUserId(uid)
    setIsOwner(!!uid && uid === ownerId)
  }, [ownerId])

  const days =
    startDate && endDate
      ? Math.max(
          1,
          Math.ceil(
            (new Date(endDate).getTime() - new Date(startDate).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        )
      : 0

  const total = days * pricePerDay + depositAmount

  async function handleConfirm() {
    if (!startDate || !endDate) {
      toast.error("Please select start and end dates")
      return
    }

    const userId = localStorage.getItem("user_id")
    if (!userId) {
      toast.error("Please sign up first")
      router.push("/signup")
      return
    }

    if (!publicKey) {
      toast.error("Please connect your Casper Wallet first")
      return
    }

    setLoading(true)
    try {
      // 1. Build rent deploy on the backend
      const buildRes = await fetch("/api/casper/build-rent-deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          renterPublicKey: publicKey,
          itemId: listingId,
          days,
          depositCspr: total,
        }),
      })

      if (!buildRes.ok) {
        const err = await buildRes.json().catch(() => ({}))
        throw new Error(err.error ?? "Failed to build contract transaction")
      }

      const { deployJson } = await buildRes.json()

      // 2. Sign and send via Casper Wallet
      const { signAndPutDeploy } = await import("@/lib/casper")
      toast.loading("Signing transaction in wallet...", { id: "signing" })
      const txHash = await signAndPutDeploy(deployJson, publicKey)
      toast.success("Transaction submitted to Casper!", { id: "signing" })

      // 3. Confirm and save rental details in backend
      const res = await fetch("/api/rent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          renterId: userId,
          startDate,
          endDate,
          renterWallet: publicKey,
          pickupContact: pickupContact.trim() || null,
          txHash,
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error ?? "Failed to create rental")
      }

      toast.success("Rental confirmed!")
      setOpen(false)
      router.push("/dashboard")
    } catch (err: unknown) {
      toast.dismiss("signing")
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {isOwner ? (
        <div className="w-full py-3 rounded-lg border border-emerald-800/50 bg-emerald-950/30 text-emerald-400 text-sm font-semibold text-center">
          ✦ This is your listing
        </div>
      ) : !userId ? (
        <button
          onClick={() => {
            toast.error("Please sign in first to rent items")
            router.push("/login")
          }}
          className="w-full py-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 border border-gray-700 font-semibold transition-colors"
        >
          Sign In to Rent
        </button>
      ) : !publicKey ? (
        <button
          onClick={async () => {
            try {
              const { getCasperWallet } = await import("@/lib/casper")
              const wallet = getCasperWallet()
              if (!wallet) {
                toast.error("Please install Casper Wallet extension")
                window.open("https://www.casperwallet.io/", "_blank")
                return
              }
              await wallet.requestConnection()
              const key = await wallet.getActivePublicKey()
              setPublicKey(key)
              localStorage.setItem("casper_public_key", key)
              toast.success("Wallet connected!")
            } catch {
              toast.error("Failed to connect wallet")
            }
          }}
          className="w-full py-3 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400 font-semibold hover:bg-emerald-900/40 transition-colors"
        >
          Connect Wallet to Rent
        </button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="w-full py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold transition-colors"
        >
          Rent This Item
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 w-full max-w-md mx-4">
            <h2 className="text-white text-lg font-semibold mb-4">
              Confirm Rental
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-gray-400 text-sm mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  min={new Date().toISOString().split("T")[0]}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-gray-400 text-sm mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || new Date().toISOString().split("T")[0]}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              {days > 0 && (
                <div className="bg-gray-800 rounded-lg p-3 space-y-1 text-sm">
                  <div className="flex justify-between text-gray-400">
                    <span>
                      {days} day{days !== 1 ? "s" : ""} x ${pricePerDay}
                    </span>
                    <span>${days * pricePerDay}</span>
                  </div>
                  <div className="flex justify-between text-gray-400">
                    <span>Deposit</span>
                    <span>{depositAmount} CSPR</span>
                  </div>
                  <div className="flex justify-between text-white font-semibold pt-1 border-t border-gray-700">
                    <span>Total</span>
                    <span>{total} CSPR</span>
                  </div>
                </div>
              )}

              {/* JIT Pickup Contact */}
              <div>
                <label className="block text-gray-400 text-sm mb-1">
                  Pickup Contact <span className="text-gray-600 font-normal">(shared only with the owner)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. @telegram_handle or +1234567890"
                  value={pickupContact}
                  onChange={(e) => setPickupContact(e.target.value)}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-emerald-500"
                />
                <p className="text-gray-600 text-xs mt-1">Optional — helps the owner coordinate the handoff with you.</p>
              </div>

              {!publicKey ? (
                <p className="text-amber-400 text-sm">
                  Connect your Casper Wallet to proceed.
                </p>
              ) : null}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setOpen(false)}
                className="flex-1 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-600 text-sm transition-colors"
              >
                Cancel
              </button>
              {publicKey ? (
                <button
                  onClick={handleConfirm}
                  disabled={loading || !startDate || !endDate}
                  className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm transition-colors disabled:opacity-50"
                >
                  {loading ? "Processing..." : "Confirm Rental"}
                </button>
              ) : (
                <button
                  onClick={() => {
                    setOpen(false)
                    document
                      .querySelector<HTMLButtonElement>("[data-wallet-btn]")
                      ?.click()
                  }}
                  className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm transition-colors"
                >
                  Connect Wallet to Rent
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
