"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"

interface PendingReturn {
  id: string
  renter_id: string
  start_date: string
  end_date: string
  renter_notes: string | null
  before_photos: string[]
  after_photos: string[]
  listing_id: string
  listing_title?: string
}

export default function VerifyReturnPage(props: PageProps<"/verify/[id]">) {
  const router = useRouter()
  const [rentalId, setRentalId] = useState("")
  const [rental, setRental] = useState<PendingReturn | null>(null)
  const [loading, setLoading] = useState(true)
  const [action, setAction] = useState<"approve" | "dispute" | null>(null)
  const [ownerNotes, setOwnerNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [selectedBefore, setSelectedBefore] = useState(0)
  const [selectedAfter, setSelectedAfter] = useState(0)
  const [showRelistModal, setShowRelistModal] = useState(false)
  const [relistLoading, setRelistLoading] = useState(false)

  useEffect(() => {
    props.params.then(({ id }) => {
      setRentalId(id)
      fetchRental(id)
    })
  }, [])

  async function fetchRental(id: string) {
    try {
      const res = await fetch(`/api/rent/${id}`)
      if (res.ok) {
        const data = await res.json()
        setRental(data.rental ?? data ?? null)
      }
    } catch {
      toast.error("Could not load rental")
    } finally {
      setLoading(false)
    }
  }

  const [publicKey, setPublicKey] = useState<string | null>(null)

  useEffect(() => {
    setPublicKey(localStorage.getItem("casper_public_key"))
  }, [])

  async function handleVerify() {
    if (!action) return
    if (action === "dispute" && !ownerNotes.trim()) {
      toast.error("Please describe the damage before reporting")
      return
    }
    const userId = localStorage.getItem("user_id")
    if (!userId) {
      toast.error("Please sign up first")
      return
    }
    if (!publicKey) {
      toast.error("Please connect your Casper Wallet to verify the return on-chain")
      return
    }

    setSubmitting(true)
    try {
      // 1. Build the return deploy on the backend
      const buildRes = await fetch("/api/casper/build-return-deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerPublicKey: publicKey,
          itemId: rental?.listing_id,
          damage: action === "dispute",
        }),
      })

      if (!buildRes.ok) {
        const err = await buildRes.json().catch(() => ({}))
        throw new Error(err.error ?? "Failed to build return transaction")
      }

      const { deployJson } = await buildRes.json()

      // 2. Sign and send via Casper Wallet
      const { signAndPutDeploy } = await import("@/lib/casper")
      toast.loading("Signing return transaction in wallet...", { id: "signing-return" })
      const txHash = await signAndPutDeploy(deployJson, publicKey)
      toast.success("Transaction submitted to Casper!", { id: "signing-return" })

      // 3. Update database record with the txHash
      const res = await fetch("/api/verify-return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rentalId, ownerId: userId, action, ownerNotes, txHash }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Verification failed")

      if (action === "approve") {
        // Ask owner if they want to relist
        setShowRelistModal(true)
      } else {
        toast.success("Damage reported and recorded on-chain.")
        router.push("/dashboard")
      }
    } catch (err: unknown) {
      toast.dismiss("signing-return")
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRelist(relist: boolean) {
    setRelistLoading(true)
    try {
      if (relist && rental?.listing_id) {
        await fetch(`/api/listings/${rental.listing_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_available: true }),
        })
        toast.success("Item relisted! It's now available for rent again.")
      } else {
        toast.success("Return approved. Item kept unlisted.")
      }
      router.push("/dashboard")
    } catch {
      router.push("/dashboard")
    } finally {
      setRelistLoading(false)
    }
  }

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-24 text-center text-gray-500">Loading...</div>
  }

  if (!rental) {
    return <div className="max-w-4xl mx-auto px-4 py-24 text-center text-gray-400">Rental not found.</div>
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">

      {/* Relist Modal */}
      {showRelistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 w-full max-w-sm mx-4 text-center space-y-5 shadow-2xl">
            <div className="text-4xl">🔄</div>
            <h2 className="text-white text-xl font-bold">Relist this item?</h2>
            <p className="text-gray-400 text-sm">
              The return has been approved. Do you want to make this item available for rent again?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => handleRelist(false)}
                disabled={relistLoading}
                className="flex-1 py-3 rounded-xl border border-gray-700 text-gray-400 hover:text-white hover:border-gray-600 text-sm font-semibold transition-colors"
              >
                Keep Unlisted
              </button>
              <button
                onClick={() => handleRelist(true)}
                disabled={relistLoading}
                className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors disabled:opacity-50"
              >
                {relistLoading ? "Relisting..." : "Yes, Relist It!"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Verify Return</h1>
        <p className="mt-2 text-gray-400 text-sm">
          Inspect the item in person, then approve or report damage below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Before photos */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <h2 className="text-gray-400 text-xs uppercase tracking-wider font-semibold mb-3">
            📷 Before (at pickup)
          </h2>
          {rental.before_photos?.length ? (
            <>
              <div className="aspect-[4/3] bg-gray-800 rounded-lg overflow-hidden mb-2">
                <img src={rental.before_photos[selectedBefore]} alt="Before" className="w-full h-full object-cover" />
              </div>
              {rental.before_photos.length > 1 && (
                <div className="flex gap-2">
                  {rental.before_photos.map((url, i) => (
                    <button key={i} onClick={() => setSelectedBefore(i)}
                      className={`w-14 h-14 rounded-lg overflow-hidden border-2 transition-colors ${selectedBefore === i ? "border-emerald-500" : "border-gray-700"}`}>
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : <p className="text-gray-600 text-sm">No before photos</p>}
        </div>

        {/* After photos */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <h2 className="text-gray-400 text-xs uppercase tracking-wider font-semibold mb-3">
            📷 After (returned by renter)
          </h2>
          {rental.after_photos?.length ? (
            <>
              <div className="aspect-[4/3] bg-gray-800 rounded-lg overflow-hidden mb-2">
                <img src={rental.after_photos[selectedAfter]} alt="After" className="w-full h-full object-cover" />
              </div>
              {rental.after_photos.length > 1 && (
                <div className="flex gap-2">
                  {rental.after_photos.map((url, i) => (
                    <button key={i} onClick={() => setSelectedAfter(i)}
                      className={`w-14 h-14 rounded-lg overflow-hidden border-2 transition-colors ${selectedAfter === i ? "border-emerald-500" : "border-gray-700"}`}>
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : <p className="text-gray-600 text-sm">No after photos submitted</p>}
        </div>
      </div>

      {/* Renter notes */}
      {rental.renter_notes && (
        <div className="bg-amber-950/30 border border-amber-900/40 rounded-xl p-4 mb-6">
          <p className="text-amber-400 text-xs uppercase tracking-wider font-semibold mb-1">Renter's Notes</p>
          <p className="text-amber-200 text-sm">{rental.renter_notes}</p>
        </div>
      )}

      {/* Rental info */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-6 text-sm text-gray-400">
        <span>Rental period: </span>
        <span className="text-white">{rental.start_date} → {rental.end_date}</span>
      </div>

      {/* Verdict */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-5">
        <h2 className="text-white font-semibold">Your Verdict</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setAction("approve")}
            className={`py-4 rounded-xl border-2 text-sm font-semibold transition-all ${
              action === "approve"
                ? "bg-emerald-900/40 border-emerald-500 text-emerald-300"
                : "border-gray-700 text-gray-400 hover:border-gray-600"
            }`}
          >
            ✅ Approve Return<br />
            <span className="text-xs font-normal opacity-70">Deposit released to renter</span>
          </button>
          <button
            onClick={() => setAction("dispute")}
            className={`py-4 rounded-xl border-2 text-sm font-semibold transition-all ${
              action === "dispute"
                ? "bg-red-900/40 border-red-500 text-red-300"
                : "border-gray-700 text-gray-400 hover:border-gray-600"
            }`}
          >
            ⚠️ Report Damage<br />
            <span className="text-xs font-normal opacity-70">Deposit held for dispute</span>
          </button>
        </div>

        {action === "dispute" && (
          <div>
            <label className="block text-gray-300 text-sm font-medium mb-1">
              Describe the damage <span className="text-red-400">*</span>
            </label>
            <textarea
              placeholder="e.g. Screen is cracked, lens cap missing, dent on the top panel..."
              value={ownerNotes}
              onChange={(e) => setOwnerNotes(e.target.value)}
              rows={3}
              className="w-full bg-gray-800 border border-red-900/50 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-red-500 resize-none"
            />
          </div>
        )}

        {action && (
          <button
            onClick={handleVerify}
            disabled={submitting}
            className={`w-full py-3 rounded-lg font-semibold text-sm transition-colors disabled:opacity-50 ${
              action === "approve"
                ? "bg-emerald-500 hover:bg-emerald-400 text-white"
                : "bg-red-600 hover:bg-red-500 text-white"
            }`}
          >
            {submitting ? "Submitting..." : action === "approve" ? "Confirm Approval" : "Confirm Damage Report"}
          </button>
        )}
      </div>
    </div>
  )
}
