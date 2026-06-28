"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import PhotoUpload from "@/components/PhotoUpload"
import { Rental } from "@/lib/types"

export default function ReturnPage(props: PageProps<"/return/[id]">) {
  const router = useRouter()
  const [rentalId, setRentalId] = useState("")
  const [rental, setRental] = useState<Rental | null>(null)
  const [afterPhotos, setAfterPhotos] = useState<File[]>([])
  const [renterNotes, setRenterNotes] = useState("")
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)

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
      // silently fail
    }
  }

  async function handleReturn() {
    if (!afterPhotos.length) {
      toast.error("Please upload at least one after-photo")
      return
    }
    setLoading(true)
    try {
      const form = new FormData()
      form.append("rentalId", rentalId)
      form.append("renterNotes", renterNotes)
      afterPhotos.forEach((f) => form.append("afterPhotos", f))

      const res = await fetch("/api/return", { method: "POST", body: form })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error ?? "Return failed")
      }
      setSubmitted(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  if (submitted) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center">
        <div className="text-5xl mb-4">⏳</div>
        <h1 className="text-2xl font-bold text-white mb-3">Return Submitted!</h1>
        <p className="text-gray-400 text-sm mb-6">
          The owner will physically inspect the item and verify the return.
          You&apos;ll be updated once they approve or flag any issues.
        </p>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-left mb-6">
          <p className="text-gray-400 text-xs uppercase tracking-wider font-semibold mb-2">What happens next</p>
          <ul className="text-gray-300 text-sm space-y-2">
            <li>✅ Meet the owner at the agreed location</li>
            <li>✅ Owner inspects the item in person</li>
            <li>✅ Owner approves return → deposit released</li>
            <li>⚠️ Owner reports damage → deposit held & dispute opened</li>
          </ul>
        </div>
        <button
          onClick={() => router.push("/dashboard")}
          className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm transition-colors"
        >
          Back to Dashboard
        </button>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Return Item</h1>
        <p className="mt-2 text-gray-400 text-sm">
          Upload photos of the item as it is now, then meet the owner for in-person verification.
        </p>
      </div>

      {/* Before photos reference */}
      {rental?.before_photos?.length ? (
        <div className="mb-6 bg-gray-900 border border-gray-800 rounded-xl p-5">
          <h2 className="text-gray-400 text-xs uppercase tracking-wider font-semibold mb-3">
            📷 Photos at Pickup (for reference)
          </h2>
          <div className="flex gap-2 flex-wrap">
            {rental.before_photos.map((url, i) => (
              <img
                key={i}
                src={url}
                alt={`Before ${i + 1}`}
                className="w-24 h-24 object-cover rounded-lg border border-gray-700"
              />
            ))}
          </div>
          <p className="text-gray-600 text-xs mt-2">Try to take after-photos from similar angles.</p>
        </div>
      ) : null}

      <div className="space-y-5">
        {/* After photos */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-3">
          <h2 className="text-white font-semibold text-sm">
            After Photos <span className="text-red-400">*</span>
          </h2>
          <p className="text-gray-500 text-xs">Upload clear photos of the item from multiple angles.</p>
          <PhotoUpload onChange={setAfterPhotos} />
        </div>

        {/* Renter notes */}
        <div className="bg-gray-900 border border-amber-900/40 rounded-xl p-5 space-y-3">
          <h2 className="text-white font-semibold text-sm">Issues or Notes <span className="text-gray-500 text-xs font-normal">(optional)</span></h2>
          <p className="text-gray-500 text-xs">Mention anything not working, missing, or damaged before the owner inspects.</p>
          <textarea
            placeholder="e.g. The battery drains faster than normal. One of the lens caps is missing."
            value={renterNotes}
            onChange={(e) => setRenterNotes(e.target.value)}
            rows={3}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-amber-500 resize-none"
          />
        </div>

        {/* Info box */}
        <div className="bg-blue-950/30 border border-blue-900/40 rounded-xl p-4">
          <p className="text-blue-300 text-sm font-semibold mb-1">📍 In-person verification required</p>
          <p className="text-blue-400/70 text-xs">
            After submitting, arrange to meet the owner. They will inspect the item and approve the return in the app.
            Your deposit is released only after their approval.
          </p>
        </div>

        <button
          onClick={handleReturn}
          disabled={loading || !afterPhotos.length}
          className="w-full py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold transition-colors disabled:opacity-50"
        >
          {loading ? "Submitting..." : "Submit Return"}
        </button>
      </div>
    </div>
  )
}
