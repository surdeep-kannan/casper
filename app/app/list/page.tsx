"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import PhotoUpload from "@/components/PhotoUpload"

export default function ListPage() {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [pricePerDay, setPricePerDay] = useState("")
  const [depositAmount, setDepositAmount] = useState("")
  const [photos, setPhotos] = useState<File[]>([])
  const [loading, setLoading] = useState(false)

  // Feature checker
  const [features, setFeatures] = useState<string[]>([])
  const [checkedFeatures, setCheckedFeatures] = useState<Set<string>>(new Set())
  const [fetchingFeatures, setFetchingFeatures] = useState(false)
  const [fetchingStage, setFetchingStage] = useState("")
  const [featureSource, setFeatureSource] = useState<"ai" | "fallback" | null>(null)

  // Issues & recommendations
  const [issuesText, setIssuesText] = useState("")
  const [recommendationsText, setRecommendationsText] = useState("")
  const [enhancingDesc, setEnhancingDesc] = useState(false)

  // Custom x402 payment modal states
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false)
  const [paymentData, setPaymentData] = useState<any>(null)

  async function handleFetchFeatures() {
    if (!title.trim()) {
      toast.error("Enter a product title first")
      return
    }
    setFetchingFeatures(true)
    setFeatures([])
    setCheckedFeatures(new Set())
    
    // Simulate step timing since fetch is a single promise
    setFetchingStage("🔍 Searching specs...")
    const stageTimer = setTimeout(() => {
      setFetchingStage("⚡ Extracting features...")
    }, 1200)

    try {
      const res = await fetch("/api/ai/features", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productName: title }),
      })

      if (res.status === 402) {
        const data = await res.json()
        const x402 = data.x402
        if (!x402) {
          throw new Error("Payment required, but no payment details returned")
        }
        setPaymentData(x402)
        setShowPaymentConfirm(true)
        return
      }

      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Failed to fetch features")
      setFeatures(data.features ?? [])
      setCheckedFeatures(new Set(data.features ?? []))
      setFeatureSource(data.source ?? "ai")
      if (data.source === "fallback") {
        toast("Showing suggested features. Deselect any that don't apply.", { icon: "💡" })
      } else {
        toast.success("Features loaded! Deselect any your item doesn't have.")
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not fetch features")
    } finally {
      clearTimeout(stageTimer)
      setFetchingFeatures(false)
      setFetchingStage("")
    }
  }

  async function executePaymentAndFetch(x402: any) {
    setShowPaymentConfirm(false)
    setFetchingFeatures(true)
    setFetchingStage("💳 Requesting signature...")
    
    try {
      const { createAndSignMicroPayment } = await import("@/lib/casper")
      const paymentReceipt = await createAndSignMicroPayment(
        x402.payTo,
        x402.maxAmountRequired,
        x402.resource
      )

      setFetchingStage("✦ Fetching features...")
      const res = await fetch("/api/ai/features", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Payment": paymentReceipt,
        },
        body: JSON.stringify({ productName: title }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Failed to fetch features")
      setFeatures(data.features ?? [])
      setCheckedFeatures(new Set(data.features ?? []))
      setFeatureSource(data.source ?? "ai")
      if (data.source === "fallback") {
        toast("Showing suggested features. Deselect any that don't apply.", { icon: "💡" })
      } else {
        toast.success("Features loaded! Deselect any your item doesn't have.")
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not fetch features")
    } finally {
      setFetchingFeatures(false)
      setFetchingStage("")
    }
  }

  function toggleFeature(f: string) {
    setCheckedFeatures((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const userId = localStorage.getItem("user_id")
    if (!userId) {
      toast.error("Please sign up first")
      router.push("/signup")
      return
    }

    if (!title || !description.trim() || !pricePerDay || !depositAmount) {
      toast.error("Please fill in all required fields (Title, Description, Price, and Deposit)")
      return
    }

    setLoading(true)
    try {
      // Step 1: If owner typed issues, enhance the description with AI
      let finalDescription = description
      if (issuesText.trim()) {
        setEnhancingDesc(true)
        try {
          const enhRes = await fetch("/api/ai/enhance-description", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productName: title,
              description,
              confirmedFeatures: Array.from(checkedFeatures),
              issuesText,
            }),
          })
          const enhData = await enhRes.json()
          if (enhRes.ok && enhData.enhancedDescription) {
            finalDescription = enhData.enhancedDescription
          }
        } catch {
          // silently fall back to original description
        } finally {
          setEnhancingDesc(false)
        }
      }

      // Step 2: Submit listing
      const form = new FormData()
      form.append("title", title)
      form.append("description", finalDescription)
      form.append("price_per_day", pricePerDay)
      form.append("deposit_amount", depositAmount)
      form.append("owner_id", userId)
      form.append("owner_recommendations", recommendationsText)
      Array.from(checkedFeatures).forEach((f) => form.append("features", f))
      photos.forEach((f) => form.append("photos", f))

      const res = await fetch("/api/listings", {
        method: "POST",
        body: form,
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error ?? "Failed to create listing")
      }

      toast.success("Listing created!")
      router.push("/dashboard")
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
      setEnhancingDesc(false)
    }
  }

  const confirmedCount = checkedFeatures.size
  const totalFeatures = features.length

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">List an Item</h1>
        <p className="mt-2 text-gray-400">
          Share your gear and earn CSPR when others rent it.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Title + Feature Checker */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
          <h2 className="text-white font-semibold text-sm uppercase tracking-wider">Product Info</h2>

          <div>
            <label className="block text-gray-300 text-sm font-medium mb-1">
              Title <span className="text-red-400">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. Canon EOS R5 Camera"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleFetchFeatures}
                disabled={fetchingFeatures || !title.trim()}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap flex items-center gap-1.5"
              >
                {fetchingFeatures ? fetchingStage : (
                  <>
                    <span>✦ Check Features</span>
                    <span className="text-[10px] opacity-75 bg-emerald-800 px-1.5 py-0.5 rounded-full font-mono">0.01 CSPR</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-gray-500 text-xs mt-1">
              ⚡ Gated via **Casper x402 Micropayments**. A prompt will request a one-time signature for 0.01 CSPR.
            </p>
          </div>

          {/* Feature Checklist */}
          {features.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-gray-300 text-sm font-medium">
                  {featureSource === "fallback" ? "⚠️ Suggested Features" : "✦ AI-detected Features"}
                </label>
                <span className="text-xs text-gray-500">
                  {confirmedCount}/{totalFeatures} selected
                </span>
              </div>
              <p className="text-gray-500 text-xs">Deselect any features your item does NOT have.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {features.map((f) => {
                  const checked = checkedFeatures.has(f)
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleFeature(f)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm text-left transition-all ${
                        checked
                          ? "bg-emerald-900/40 border-emerald-600 text-emerald-300"
                          : "bg-gray-800/50 border-gray-700 text-gray-500 line-through"
                      }`}
                    >
                      <span className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border ${
                        checked ? "bg-emerald-500 border-emerald-500" : "border-gray-600"
                      }`}>
                        {checked && <span className="text-white text-xs">✓</span>}
                      </span>
                      {f}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-gray-300 text-sm font-medium mb-1">
              Description <span className="text-red-400">*</span>
            </label>
            <textarea
              placeholder="Describe the item, condition, what's included..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              rows={3}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-emerald-500 resize-none"
            />
          </div>
        </div>

        {/* Issues — AI processes this into the description */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-3">
          <div>
            <h2 className="text-white font-semibold text-sm uppercase tracking-wider">Known Issues</h2>
            <p className="text-gray-500 text-xs mt-1">
              AI will update the description to reflect these issues — removing or noting broken features.
            </p>
          </div>
          <textarea
            placeholder="e.g. The autofocus is broken, lens cap is missing, battery 2 doesn't hold charge..."
            value={issuesText}
            onChange={(e) => setIssuesText(e.target.value)}
            rows={3}
            className="w-full bg-gray-800 border border-amber-900/50 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-amber-500 resize-none"
          />
          {enhancingDesc && (
            <p className="text-amber-400 text-xs animate-pulse">✦ AI is updating the description...</p>
          )}
        </div>

        {/* Owner Recommendations — stored as-is */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-3">
          <div>
            <h2 className="text-white font-semibold text-sm uppercase tracking-wider">Recommendations for Renter</h2>
            <p className="text-gray-500 text-xs mt-1">
              Tips on how to use, maintain, or handle this item. Shown to renters as-is.
            </p>
          </div>
          <textarea
            placeholder="e.g. Always store the camera in the bag when not in use. Clean the lens with the included cloth only. Charge fully before use."
            value={recommendationsText}
            onChange={(e) => setRecommendationsText(e.target.value)}
            rows={3}
            className="w-full bg-gray-800 border border-blue-900/50 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-blue-500 resize-none"
          />
        </div>

        {/* Pricing */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
          <h2 className="text-white font-semibold text-sm uppercase tracking-wider">Pricing</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-gray-300 text-sm font-medium mb-1">
                Price per Day (CSPR) <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="10"
                value={pricePerDay}
                onChange={(e) => setPricePerDay(e.target.value)}
                required
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-gray-300 text-sm font-medium mb-1">
                Deposit Amount (CSPR) <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="50"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                required
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Photos */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-3">
          <h2 className="text-white font-semibold text-sm uppercase tracking-wider">Photos</h2>
          <PhotoUpload onChange={setPhotos} />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold transition-colors disabled:opacity-50"
        >
          {loading
            ? enhancingDesc
              ? "AI updating description..."
              : "Creating listing..."
            : "Create Listing"}
        </button>
      </form>

      {/* x402 Micropayment Confirm Modal */}
      {showPaymentConfirm && paymentData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 w-full max-w-sm mx-4 text-center space-y-5 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
            <div className="text-4xl">✦</div>
            <h2 className="text-white text-xl font-bold">AI Specs Checker</h2>
            <p className="text-gray-400 text-sm leading-relaxed">
              This feature automatically extracts product specs from the web using Zoho GLM. It requires a micro-fee payment.
            </p>
            <div className="bg-gray-850 rounded-xl p-3 border border-gray-800 space-y-1.5 text-xs text-left">
              <div className="flex justify-between text-gray-400">
                <span>Fee Amount</span>
                <span className="text-emerald-400 font-mono font-bold">0.01 CSPR</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Payment Standard</span>
                <span className="text-white">Casper x402</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowPaymentConfirm(false)
                  toast.error("Payment cancelled by user")
                }}
                className="flex-1 py-3 rounded-xl border border-gray-700 text-gray-400 hover:text-white hover:border-gray-600 text-sm font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executePaymentAndFetch(paymentData)}
                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-bold transition-all shadow-lg hover:shadow-emerald-500/20"
              >
                Approve & Sign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
