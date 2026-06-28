"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import { Listing, Rental } from "@/lib/types"

function RentalTimeline({ status, createdAt }: { status: string; createdAt: string }) {
  const steps = [
    {
      label: "Escrow Locked",
      desc: "Renter deposited CSPR to smart contract",
      done: true,
      time: new Date(createdAt).toLocaleDateString(),
    },
    {
      label: "Owner Approved",
      desc: "Rental request accepted",
      done: status !== "pending_approval" && status !== "declined",
    },
    {
      label: "Lease Active",
      desc: "Renter has physically received the item",
      done: status === "active" || status === "pending_verification" || status === "returned",
    },
    {
      label: "Returned & Settled",
      desc: "Deposit released & rent paid out",
      done: status === "returned" || status === "disputed",
    },
  ]

  return (
    <div className="pt-3 border-t border-gray-800/80 mt-3.5 space-y-2.5">
      <p className="text-[10px] text-gray-500 uppercase font-semibold tracking-wider">Lease Progress Timeline</p>
      <div className="relative pl-4 border-l border-gray-800 space-y-3.5 text-xs">
        {steps.map((step, i) => (
          <div key={i} className="relative">
            {/* Dot */}
            <div className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 transition-all ${
              step.done
                ? "bg-emerald-500 border-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]"
                : "bg-gray-900 border-gray-700"
            }`} />
            
            <div>
              <p className={`font-semibold ${step.done ? "text-gray-200" : "text-gray-600"}`}>
                {step.label} {step.time && <span className="text-[9px] font-normal text-gray-500 font-mono ml-1.5">{step.time}</span>}
              </p>
              <p className={`text-[10px] ${step.done ? "text-gray-400" : "text-gray-600"}`}>{step.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}


export default function DashboardPage() {
  const [userId, setUserId] = useState<string | null>(null)
  const [listings, setListings] = useState<Listing[]>([])
  const [rentals, setRentals] = useState<Rental[]>([])
  const [pendingVerifications, setPendingVerifications] = useState<Rental[]>([])
  const [rentedOut, setRentedOut] = useState<Rental[]>([])
  const [incomingRequests, setIncomingRequests] = useState<Rental[]>([])
  const [loadingListings, setLoadingListings] = useState(true)
  const [loadingRentals, setLoadingRentals] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [respondingId, setRespondingId] = useState<string | null>(null)

  useEffect(() => {
    const id = localStorage.getItem("user_id")
    setUserId(id)
    if (id) {
      fetchListings(id)
      fetchRentals(id)
    } else {
      setLoadingListings(false)
      setLoadingRentals(false)
    }
  }, [])

  async function fetchListings(id: string) {
    try {
      const res = await fetch(`/api/listings?owner_id=${id}`)
      if (res.ok) {
        const data = await res.json()
        const myListings: Listing[] = data.listings ?? data ?? []
        setListings(myListings)
        fetchOwnerRentals(myListings)
      }
    } catch {
      // silently fail
    } finally {
      setLoadingListings(false)
    }
  }

  async function fetchOwnerRentals(myListings: Listing[]) {
    try {
      const res = await fetch(`/api/rent`)
      if (res.ok) {
        const data = await res.json()
        const all: Rental[] = data.rentals ?? data ?? []
        const listingIds = new Set(myListings.map((l) => l.id))
        const ownedRentals = all.filter((r) => listingIds.has(r.listing_id))
        
        setPendingVerifications(ownedRentals.filter((r) => r.status === "pending_verification"))
        setRentedOut(ownedRentals.filter((r) => r.status === "active"))
        setIncomingRequests(ownedRentals.filter((r) => r.status === "pending_approval"))
      }
    } catch {
      // silently fail
    }
  }

  async function handleRespondRequest(rentalId: string, action: "accept" | "decline") {
    if (!userId) return
    setRespondingId(rentalId)
    try {
      const res = await fetch("/api/rent/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rentalId, ownerId: userId, action }),
      })
      if (res.ok) {
        toast.success(action === "accept" ? "Rental request approved!" : "Rental request declined.")
        fetchListings(userId)
      } else {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error ?? "Failed to respond")
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setRespondingId(null)
    }
  }

  async function deleteListing(id: string) {
    if (!confirm("Delete this listing? This cannot be undone.")) return
    setDeletingId(id)
    try {
      const res = await fetch(`/api/listings/${id}`, { method: "DELETE" })
      if (res.ok) {
        setListings((prev) => prev.filter((l) => l.id !== id))
      }
    } catch {
      // silently fail
    } finally {
      setDeletingId(null)
    }
  }

  async function toggleAvailability(listing: Listing) {
    setTogglingId(listing.id)
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: !listing.is_available }),
      })
      if (res.ok) {
        setListings((prev) =>
          prev.map((l) => l.id === listing.id ? { ...l, is_available: !l.is_available } : l)
        )
      }
    } catch {
      // silently fail
    } finally {
      setTogglingId(null)
    }
  }

  async function fetchRentals(id: string) {
    try {
      const res = await fetch(`/api/rent?renter_id=${id}`)
      if (res.ok) {
        const data = await res.json()
        setRentals(data.rentals ?? data ?? [])
      }
    } catch {
      // silently fail
    } finally {
      setLoadingRentals(false)
    }
  }

  if (!userId) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center">
        <p className="text-gray-400 text-lg">Please sign up to access your dashboard.</p>
        <Link href="/signup" className="mt-4 inline-block px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm transition-colors">
          Sign Up
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 space-y-12">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-white">Dashboard</h1>
        <Link href="/list" className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm transition-colors">
          + List New Item
        </Link>
      </div>

      {/* ⚡ Incoming Rental Requests */}
      {incomingRequests.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            <h2 className="text-xl font-semibold text-white">Incoming Rental Requests</h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-900/50 text-blue-400 text-xs font-semibold">
              {incomingRequests.length}
            </span>
          </div>
          <div className="space-y-3">
            {incomingRequests.map((rental) => (
              <div key={rental.id} className="bg-gray-900 border border-gray-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-white text-sm font-semibold">
                    Request for {rental.listings?.title || `Rental #${rental.id.slice(0, 8)}`}
                  </p>
                  <p className="text-gray-400 text-xs">
                    Requested Dates: <span className="text-gray-300 font-medium">{rental.start_date} to {rental.end_date}</span>
                  </p>
                  <p className="text-gray-500 text-xs truncate max-w-md">
                    Renter Public Key: {rental.renter_id}
                  </p>
                  <span className="inline-block text-[10px] text-amber-500 bg-amber-950/40 border border-amber-900/30 px-2 py-0.5 rounded-full mt-1.5">
                    🛡 Escrow Funds Locked
                  </span>
                </div>
                <div className="flex gap-2.5">
                  <button
                    onClick={() => handleRespondRequest(rental.id, "decline")}
                    disabled={respondingId === rental.id}
                    className="px-4 py-2 rounded-lg border border-red-900 text-red-500 hover:bg-red-950/20 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Decline
                  </button>
                  <button
                    onClick={() => handleRespondRequest(rental.id, "accept")}
                    disabled={respondingId === rental.id}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Accept & Disclose Contact
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ⚡ Pending Verifications — owner action required */}
      {pendingVerifications.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <h2 className="text-xl font-semibold text-white">Needs Your Verification</h2>
            <span className="px-2 py-0.5 rounded-full bg-amber-900/50 text-amber-400 text-xs font-semibold">
              {pendingVerifications.length}
            </span>
          </div>
          <div className="space-y-3">
            {pendingVerifications.map((rental) => (
              <div key={rental.id} className="bg-amber-950/20 border border-amber-800/50 rounded-xl p-4 flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-white text-sm font-semibold">Return request for {rental.listings?.title || `Rental #${rental.id.slice(0, 8)}`}</p>
                  <p className="text-gray-400 text-xs">{rental.start_date} → {rental.end_date}</p>
                  {rental.renter_notes && (
                    <p className="text-amber-300 text-xs">Renter noted: &quot;{rental.renter_notes.slice(0, 80)}{rental.renter_notes.length > 80 ? "..." : ""}&quot;</p>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <Link
                    href={`/chat/${rental.id}`}
                    className="px-4 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-600 text-xs font-semibold transition-colors"
                  >
                    💬 Chat
                  </Link>
                  <Link
                    href={`/verify/${rental.id}`}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition-colors whitespace-nowrap"
                  >
                    Inspect & Verify →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ⚡ Currently Rented Out — active incoming rentals */}
      {rentedOut.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <h2 className="text-xl font-semibold text-white">Currently Rented Out</h2>
            <span className="px-2 py-0.5 rounded-full bg-emerald-900/50 text-emerald-400 text-xs font-semibold">
              {rentedOut.length}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rentedOut.map((rental) => (
              <div key={rental.id} className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-white font-semibold text-sm">{rental.listings?.title || `Rental #${rental.id.slice(0, 8)}`}</h3>
                    <p className="text-gray-500 text-xs mt-1">
                      Rental Period: <span className="text-gray-300 font-medium">{rental.start_date} to {rental.end_date}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/chat/${rental.id}`}
                      className="px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 text-gray-300 text-[10px] font-semibold transition-colors"
                    >
                      💬 Chat
                    </Link>
                    <span className="text-emerald-400 bg-emerald-950/50 border border-emerald-800/30 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">
                      Active
                    </span>
                  </div>
                </div>
                
                {/* JIT Contact details shown only to the owner */}
                <div className="bg-gray-950 rounded-lg p-3 border border-gray-800/50 text-xs space-y-1.5">
                  <p className="text-gray-400">Renter Contact:</p>
                  <p className="text-white font-medium flex items-center gap-1.5">
                    {rental.pickup_contact ? (
                      <>
                        <span className="text-emerald-400">📞</span>
                        <span>{rental.pickup_contact}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-amber-400">⚠️</span>
                        <span className="text-gray-500">No contact provided by renter</span>
                      </>
                    )}
                  </p>
                  <p className="text-gray-500 text-[10px] leading-tight">
                    Use this to coordinate pick-up and return handoff.
                  </p>
                </div>
                <RentalTimeline status={rental.status} createdAt={rental.created_at} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* My Listings */}
      <section>
        <h2 className="text-xl font-semibold text-white mb-4">My Listings</h2>
        {loadingListings ? (
          <div className="text-gray-500 text-sm">Loading...</div>
        ) : listings.length === 0 ? (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-8 text-center">
            <p className="text-gray-500 text-sm">You haven&apos;t listed anything yet.</p>
            <Link href="/list" className="mt-3 inline-block text-emerald-400 hover:text-emerald-300 text-sm">
              Create your first listing
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {listings.map((listing) => {
              const isActiveRental = rentedOut.some(r => r.listing_id === listing.id)
              return (
                <div key={listing.id} className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                  <div className="aspect-[16/9] bg-gray-800 overflow-hidden">
                    {listing.photos?.[0] ? (
                      <img src={listing.photos[0]} alt={listing.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">No photo</div>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-white text-sm font-semibold truncate">{listing.title}</p>
                    <p className="text-emerald-400 text-xs mt-1">{listing.price_per_day} CSPR / day</p>
                    <p className="text-xs mt-1">
                      <span className={isActiveRental ? "text-amber-400 animate-pulse font-medium" : listing.is_available ? "text-emerald-400" : "text-gray-400"}>
                        {isActiveRental ? "● Rented Out" : listing.is_available ? "● Available" : "○ Unlisted"}
                      </span>
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => toggleAvailability(listing)}
                        disabled={togglingId === listing.id || isActiveRental}
                        className={`flex-1 text-xs py-1.5 rounded-lg border transition-colors disabled:opacity-50 ${
                          isActiveRental
                            ? "border-gray-800 text-gray-600 cursor-not-allowed"
                            : listing.is_available
                              ? "border-amber-700 text-amber-400 hover:bg-amber-900/20"
                              : "border-emerald-700 text-emerald-400 hover:bg-emerald-900/20"
                        }`}
                      >
                        {togglingId === listing.id ? "..." : isActiveRental ? "Rented" : listing.is_available ? "Unlist" : "Relist"}
                      </button>
                      <button
                        onClick={() => deleteListing(listing.id)}
                        disabled={deletingId === listing.id || isActiveRental}
                        className={`flex-1 text-xs py-1.5 rounded-lg border transition-colors disabled:opacity-50 ${
                          isActiveRental
                            ? "border-gray-800 text-gray-600 cursor-not-allowed"
                            : "border-red-900 text-red-500 hover:bg-red-900/20"
                        }`}
                      >
                        {deletingId === listing.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* My Rentals */}
      <section>
        <h2 className="text-xl font-semibold text-white mb-4">My Rentals</h2>
        {loadingRentals ? (
          <div className="text-gray-500 text-sm">Loading...</div>
        ) : (() => {
          const activeRentals = rentals.filter(r => r.status === "active" || r.status === "pending_verification" || r.status === "pending_approval")
          const pastRentals = rentals.filter(r => r.status === "returned" || r.status === "disputed" || r.status === "declined")

          return (
            <>
              {activeRentals.length === 0 && pastRentals.length === 0 ? (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-8 text-center">
                  <p className="text-gray-500 text-sm">You haven&apos;t rented anything yet.</p>
                  <Link href="/" className="mt-3 inline-block text-emerald-400 hover:text-emerald-300 text-sm">
                    Browse items to rent
                  </Link>
                </div>
              ) : (
                <>
                  {activeRentals.length > 0 && (
                    <div className="space-y-3 mb-6">
                      {activeRentals.map((rental) => (
                        <div key={rental.id} className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-white text-sm font-semibold">{rental.listings?.title || `Rental #${rental.id.slice(0, 8)}`}</p>
                              <p className="text-gray-500 text-xs">{rental.start_date} to {rental.end_date}</p>
                              <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${
                                rental.status === "active" ? "bg-emerald-900/50 text-emerald-400"
                                : rental.status === "pending_approval" ? "bg-blue-900/50 text-blue-400"
                                : "bg-amber-900/50 text-amber-400"
                              }`}>
                                {rental.status === "pending_verification" ? "⏳ Awaiting owner verification"
                                 : rental.status === "pending_approval" ? "⏳ Awaiting owner approval"
                                 : "● active"}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {rental.status !== "pending_approval" && (
                                <Link
                                  href={`/chat/${rental.id}`}
                                  className="px-4 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-600 text-xs font-semibold transition-colors"
                                >
                                  💬 Chat
                                </Link>
                              )}
                              {rental.status === "active" && (
                                <Link href={`/return/${rental.id}`}
                                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-xs transition-colors whitespace-nowrap">
                                  Return Item
                                </Link>
                              )}
                            </div>
                          </div>
                          <RentalTimeline status={rental.status} createdAt={rental.created_at} />
                        </div>
                      ))}
                    </div>
                  )}

                  {pastRentals.length > 0 && (
                    <details className="group">
                      <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-400 mb-3 list-none flex items-center gap-2">
                        <span className="group-open:rotate-90 transition-transform inline-block">▶</span>
                        Rental History ({pastRentals.length})
                      </summary>
                      <div className="space-y-2 mt-2">
                        {pastRentals.map((rental) => (
                          <div key={rental.id} className="bg-gray-900/50 border border-gray-800/50 rounded-xl p-4 flex items-center justify-between opacity-60">
                            <div className="space-y-1">
                              <p className="text-white text-sm font-semibold">{rental.listings?.title || `Rental #${rental.id.slice(0, 8)}`}</p>
                              <p className="text-gray-600 text-xs">{rental.start_date} to {rental.end_date}</p>
                              <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${
                                rental.status === "returned" ? "bg-gray-800 text-gray-400" : "bg-red-900/50 text-red-400"
                              }`}>
                                {rental.status === "returned" ? "✓ returned" : "⚠ disputed"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </>
              )}
            </>
          )
        })()}
      </section>
    </div>
  )
}
