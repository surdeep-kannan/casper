// Seed script: creates 1 owner, 1 listing, 1 renter, 1 rental
import { createClient } from "@supabase/supabase-js"
import { readFileSync } from "fs"
import { fileURLToPath } from "url"
import path from "path"

// Read .env.local manually
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const envFile = readFileSync(path.join(__dirname, ".env.local"), "utf-8")
const env = Object.fromEntries(
  envFile
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => {
      const idx = l.indexOf("=")
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()]
    })
)

const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_KEY
)

async function seed() {
  console.log("🌱 Seeding database...\n")

  // 1. Create owner user
  const { data: owner, error: ownerErr } = await supabase
    .from("users")
    .insert({
      phone: "+1-555-000-0001",
      wallet_address: null,
      verified: true,
    })
    .select("id")
    .single()

  if (ownerErr) {
    console.error("❌ Owner insert failed:", ownerErr.message)
    process.exit(1)
  }
  console.log("✅ Owner created:", owner.id)

  // 2. Create a listing
  const { data: listing, error: listingErr } = await supabase
    .from("listings")
    .insert({
      owner_id: owner.id,
      title: "Sony A7III Camera",
      description:
        "Full-frame mirrorless camera, great for photography and video. Includes 28-70mm kit lens, 2 batteries, and charger.",
      price_per_day: 35,
      deposit_amount: 200,
      photos: [
        "https://images.unsplash.com/photo-1606983340126-99ab4feaa64a?w=800",
      ],
      casper_item_id: null,
      is_available: true,
    })
    .select("id")
    .single()

  if (listingErr) {
    console.error("❌ Listing insert failed:", listingErr.message)
    process.exit(1)
  }
  console.log("✅ Listing created:", listing.id)

  // 3. Create renter user
  const { data: renter, error: renterErr } = await supabase
    .from("users")
    .insert({
      phone: "+1-555-000-0002",
      wallet_address: null,
      verified: true,
    })
    .select("id")
    .single()

  if (renterErr) {
    console.error("❌ Renter insert failed:", renterErr.message)
    process.exit(1)
  }
  console.log("✅ Renter created:", renter.id)

  // 4. Create rental
  const { data: rental, error: rentalErr } = await supabase
    .from("rentals")
    .insert({
      listing_id: listing.id,
      renter_id: renter.id,
      start_date: "2026-06-28",
      end_date: "2026-07-02",
      before_photos: [
        "https://images.unsplash.com/photo-1606983340126-99ab4feaa64a?w=800",
      ],
      after_photos: [],
      status: "active",
      damage_detected: null,
    })
    .select("id")
    .single()

  if (rentalErr) {
    console.error("❌ Rental insert failed:", rentalErr.message)
    process.exit(1)
  }
  console.log("✅ Rental created:", rental.id)

  // 5. Mark listing as unavailable
  await supabase
    .from("listings")
    .update({ is_available: false })
    .eq("id", listing.id)

  console.log("\n🎉 Done!")
  console.log("─────────────────────────────")
  console.log("Owner ID  :", owner.id)
  console.log("Listing ID:", listing.id)
  console.log("Renter ID :", renter.id)
  console.log("Rental ID :", rental.id)
  console.log("Dates     : 2026-06-28 → 2026-07-02 (4 days)")
  console.log("Item      : Sony A7III Camera @ $35/day + $200 deposit")
}

seed().catch(console.error)
