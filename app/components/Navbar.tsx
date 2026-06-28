"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import toast from "react-hot-toast"
import WalletButton from "./WalletButton"

export default function Navbar() {
  const router = useRouter()
  const [isLoggedIn, setIsLoggedIn] = useState(false)

  useEffect(() => {
    const checkAuth = () => {
      setIsLoggedIn(!!localStorage.getItem("user_id"))
    }
    checkAuth()
    // Poll every 1s to handle SPA state sync
    const interval = setInterval(checkAuth, 1000)
    return () => clearInterval(interval)
  }, [])

  function handleLogout() {
    localStorage.removeItem("user_id")
    localStorage.removeItem("casper_public_key")
    setIsLoggedIn(false)
    toast.success("Logged out")
    router.push("/")
  }

  return (
    <nav className="sticky top-0 z-50 bg-gray-950 border-b border-gray-800">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link
          href="/"
          className="text-xl font-bold text-white tracking-tight hover:text-emerald-400 transition-colors"
        >
          PeerRent
        </Link>

        <div className="flex items-center gap-5">
          <Link
            href="/"
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            Browse
          </Link>

          {isLoggedIn ? (
            <>
              <Link
                href="/list"
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                List Item
              </Link>
              <Link
                href="/dashboard"
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                Dashboard
              </Link>
              <WalletButton />
              <button
                onClick={handleLogout}
                className="text-sm text-gray-400 hover:text-red-400 transition-colors"
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <WalletButton />
              <Link
                href="/login"
                className="text-sm text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
