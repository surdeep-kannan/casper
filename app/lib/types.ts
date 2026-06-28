export interface Listing {
  id: string
  owner_id: string
  title: string
  description: string
  price_per_day: number
  deposit_amount: number
  photos: string[]
  features: string[]
  owner_recommendations: string | null
  casper_item_id: string | null
  is_available: boolean
  created_at: string
}

export interface Rental {
  id: string
  listing_id: string
  renter_id: string
  start_date: string
  end_date: string
  before_photos: string[]
  after_photos: string[]
  status: "active" | "returned" | "disputed" | "pending_verification" | "pending_approval" | "declined"
  damage_detected: boolean | null
  renter_notes: string | null
  owner_verification_notes: string | null
  created_at: string
  listings?: {
    title: string
    photos: string[]
  }
  pickup_contact?: string | null
}

export interface User {
  id: string
  phone: string
  wallet_address: string | null
  selfie_url: string | null
  verified: boolean
  created_at: string
}

export interface DamageCheckResult {
  damaged: boolean
  reason: string
  severity: 'none' | 'minor' | 'major'
}

export interface LivenessResult {
  isLive: boolean
  reason: string
}
