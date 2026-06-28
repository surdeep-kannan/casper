"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import toast from "react-hot-toast"
import { Rental } from "@/lib/types"

interface Message {
  id: string
  sender_id: string
  content: string
  created_at: string
}

export default function ChatPage(props: PageProps<"/chat/[id]">) {
  const router = useRouter()
  const [chatId, setChatId] = useState("")
  const [rental, setRental] = useState<Rental | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState("")
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    props.params.then(({ id }) => {
      setChatId(id)
      const currentUserId = localStorage.getItem("user_id")
      setUserId(currentUserId)
      fetchRental(id)
      fetchMessages(id)
    })
  }, [])

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // Poll for new messages every 3 seconds
  useEffect(() => {
    if (!chatId) return
    const interval = setInterval(() => {
      fetchMessages(chatId)
    }, 3000)
    return () => clearInterval(interval)
  }, [chatId])

  async function fetchRental(id: string) {
    try {
      const res = await fetch(`/api/rent/${id}`)
      if (res.ok) {
        const data = await res.json()
        setRental(data.rental ?? data ?? null)
      }
    } catch {
      toast.error("Failed to load rental details")
    } finally {
      setLoading(false)
    }
  }

  async function fetchMessages(id: string) {
    try {
      const res = await fetch(`/api/chat/${id}`)
      if (res.ok) {
        const data = await res.json()
        setMessages(data)
      }
    } catch {
      // quietly fail polling
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault()
    if (!newMessage.trim() || !userId || !chatId) return

    const messageText = newMessage
    setNewMessage("")

    try {
      const res = await fetch(`/api/chat/${chatId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: userId,
          content: messageText,
        }),
      })

      if (res.ok) {
        const msg = await res.json()
        setMessages((prev) => [...prev, msg])
      } else {
        toast.error("Message failed to send")
      }
    } catch {
      toast.error("Network error sending message")
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-950 text-gray-400 flex items-center justify-center">Loading chat room...</div>
  }

  if (!rental) {
    return (
      <div className="min-h-screen bg-gray-950 text-center py-24 px-4 text-gray-400">
        <p>Chat room not found or expired.</p>
        <Link href="/dashboard" className="text-emerald-400 mt-4 inline-block hover:underline">
          Back to Dashboard
        </Link>
      </div>
    )
  }

  const isOwner = rental.listings ? true : false // or verify user ID relation
  const title = rental.listings?.title || "Rental Chat"
  
  // Format JIT hyperlink nicely
  const pickupLink = rental.pickup_contact?.startsWith("@") 
    ? `https://t.me/${rental.pickup_contact.replace("@", "")}`
    : rental.pickup_contact?.startsWith("http")
      ? rental.pickup_contact
      : `tel:${rental.pickup_contact}`

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col max-w-3xl mx-auto border-x border-gray-900 shadow-2xl">
      {/* Top Bar */}
      <div className="bg-gray-900/60 border-b border-gray-800 p-4 sticky top-0 backdrop-blur-md z-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="text-gray-400 hover:text-white transition-colors">
            ←
          </Link>
          <div>
            <h1 className="text-white text-sm font-semibold leading-tight">{title}</h1>
            <p className="text-[10px] text-gray-500 mt-0.5">
              Status: <span className="text-emerald-400 capitalize">{rental.status}</span>
            </p>
          </div>
        </div>
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[50vh]">
        {/* Welcome message */}
        <div className="text-center py-4 text-gray-600 text-xs">
          🛡 Escrow locked. Welcome to the secure coordination chat room.
        </div>

        {/* Dynamic JIT contact disclosure block */}
        {rental.status === "active" || rental.status === "pending_verification" || rental.status === "returned" ? (
          <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-4 space-y-2 text-center text-xs">
            <span className="text-xl">🤝</span>
            <p className="text-white font-semibold">Contact Info Unlocked!</p>
            <p className="text-gray-400">Since both accepted, you can now contact each other directly to coordinate:</p>
            {rental.pickup_contact ? (
              <a
                href={pickupLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-2 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors"
              >
                📞 Contact: {rental.pickup_contact}
              </a>
            ) : (
              <span className="text-gray-500 italic block mt-1">No contact provided by renter</span>
            )}
          </div>
        ) : (
          <div className="bg-amber-950/10 border border-amber-900/20 rounded-xl p-4 text-center text-xs text-amber-300">
            🔒 Contact details will be unlocked once the owner **Accepts** the rental request.
          </div>
        )}

        {/* Message bubbles */}
        {messages.map((msg) => {
          const isMe = msg.sender_id === userId
          return (
            <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-md rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                  isMe
                    ? "bg-emerald-600 text-white rounded-br-none"
                    : "bg-gray-900 border border-gray-800 text-gray-300 rounded-bl-none"
                }`}
              >
                <p className="break-words leading-relaxed">{msg.content}</p>
                <span className={`block text-[9px] mt-1 text-right ${isMe ? "text-emerald-300" : "text-gray-500"}`}>
                  {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            </div>
          )
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form Bar */}
      <form onSubmit={handleSendMessage} className="bg-gray-900/60 border-t border-gray-850 p-4 sticky bottom-0 backdrop-blur-md z-10 flex gap-2">
        <input
          type="text"
          placeholder="Type a message to coordinate handoff..."
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={!newMessage.trim()}
          className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm transition-colors disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  )
}
