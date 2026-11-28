import React, { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Building2, Plus, Check, Search, X, ArrowRight, Sparkles, Key, Users } from "lucide-react"
import { useCompany, OFFICIAL_NOSKA_COMPANY } from "../../contexts/CompanyContext"
import { CreateCompanyModal } from "./CreateCompanyModal"
import { FloatingPortal } from "../ui/FloatingPortal"

interface JoinCompanyModalProps {
  onClose: () => void
  onJoined?: (companyId: string) => void
}

export function JoinCompanyModal({ onClose, onJoined }: JoinCompanyModalProps) {
  const { companies, currentCompany, switchCompany } = useCompany()
  const [search, setSearch] = useState("")
  const [inviteCode, setInviteCode] = useState("")
  const [showCreate, setShowCreate] = useState(false)
  const [activeTab, setActiveTab] = useState<"directory" | "code">("directory")
  const [joiningId, setJoiningId] = useState<string | null>(null)
  const [codeError, setCodeError] = useState("")

  const filtered = companies.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.slug.toLowerCase().includes(search.toLowerCase()) ||
      (c.description && c.description.toLowerCase().includes(search.toLowerCase()))
  )

  const handleJoin = async (companyId: string) => {
    setJoiningId(companyId)
    await switchCompany(companyId)
    setTimeout(() => {
      onJoined?.(companyId)
      onClose()
    }, 400)
  }

  const handleJoinByCode = async () => {
    if (!inviteCode.trim()) return
    setCodeError("")
    const code = inviteCode.trim().toLowerCase()

    // Match against slug or ID
    const matched = companies.find(
      (c) => c.slug.toLowerCase() === code || c.id.toLowerCase() === code
    )

    if (matched) {
      await handleJoin(matched.id)
    } else {
      setCodeError("Invalid invitation code or organization slug. Please verify and try again.")
    }
  }

  return (
    <>
      <FloatingPortal onClose={onClose}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9999] pointer-events-auto flex items-center justify-center bg-[#1c1b18]/35 backdrop-blur-sm p-4 select-none"
        onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          onMouseDown={(e) => e.stopPropagation()}
          className="w-full max-w-[500px] bg-white border border-[#e8e4db] rounded-3xl shadow-[0_30px_70px_-15px_rgba(28,27,24,0.22)] overflow-hidden flex flex-col text-[#1c1b18]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[#e8e4db] bg-[#f8f6f0]/70">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#ede8df] border border-[#e8e4db] flex items-center justify-center text-[#1c1b18]">
                <Building2 size={18} />
              </div>
              <div>
                <h2 className="font-serif text-xl font-normal text-[#1c1b18] leading-tight">
                  Join Organization
                </h2>
                <p className="text-xs text-[#706c64] mt-0.5">
                  Select an organization workspace or create your own
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full hover:bg-[#ede8df] flex items-center justify-center text-[#706c64] hover:text-[#1c1b18] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
            >
              <X size={15} />
            </button>
          </div>

          {/* Sub tabs */}
          <div className="px-6 pt-3 pb-2 flex items-center gap-2 border-b border-[#e8e4db] bg-white">
            <button
              onClick={() => setActiveTab("directory")}
              className={`text-xs font-medium px-3 py-1.5 rounded-xl transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18] ${
                activeTab === "directory"
                  ? "bg-[#ede8df] text-[#1c1b18]"
                  : "text-[#706c64] hover:text-[#1c1b18] hover:bg-[#f8f6f0]"
              }`}
            >
              Directory ({companies.length})
            </button>
            <button
              onClick={() => setActiveTab("code")}
              className={`text-xs font-medium px-3 py-1.5 rounded-xl transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18] ${
                activeTab === "code"
                  ? "bg-[#ede8df] text-[#1c1b18]"
                  : "text-[#706c64] hover:text-[#1c1b18] hover:bg-[#f8f6f0]"
              }`}
            >
              Enter Invite Code
            </button>
          </div>

          {/* Body */}
          {activeTab === "directory" ? (
            <div className="p-6 space-y-4">
              {/* Search */}
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-[#f8f6f0] rounded-xl border border-[#e8e4db] focus-within:border-[#1c1b18] focus-within:bg-white transition-colors">
                <Search size={14} className="text-[#8c887f] shrink-0" />
                <input
                  type="text"
                  placeholder="Search organizations..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="flex-1 bg-transparent text-xs text-[#1c1b18] placeholder:text-[#8c887f] outline-none"
                />
              </div>

              {/* Companies List */}
              <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
                {filtered.map((company) => {
                  const isCurrent = currentCompany?.id === company.id
                  const isNoskaHub = company.id === OFFICIAL_NOSKA_COMPANY.id
                  const isJoining = joiningId === company.id

                  return (
                    <div
                      key={company.id}
                      className={`flex items-center justify-between p-3.5 rounded-2xl border transition-colors ${
                        isCurrent
                          ? "bg-[#f8f6f0] border-[#1c1b18]/30"
                          : "bg-white hover:bg-[#f8f6f0]/70 border-[#e8e4db]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <div className="w-10 h-10 rounded-xl bg-[#ede8df]/60 border border-[#e8e4db] flex items-center justify-center text-lg shrink-0 text-[#1c1b18]">
                          {company.logo_url || <Building2 size={16} className="text-[#706c64]" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#1c1b18] truncate">
                              {company.name}
                            </span>
                            {isNoskaHub && (
                              <span className="text-[10px] font-medium text-[#1c1b18] bg-[#E3CFB3]/60 px-2 py-0.5 rounded-full border border-[#e8e4db]">
                                Official
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#706c64] truncate mt-0.5 max-w-[240px]">
                            {company.description || `/${company.slug}`}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleJoin(company.id)}
                        disabled={isCurrent || isJoining}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-[#1c1b18] ${
                          isCurrent
                            ? "bg-[#ede8df] text-[#1c1b18] cursor-default"
                            : "bg-[#1c1b18] hover:bg-[#33312b] text-white"
                        }`}
                      >
                        {isCurrent ? (
                          <>
                            <Check size={12} strokeWidth={2.5} />
                            <span>Active</span>
                          </>
                        ) : isJoining ? (
                          <span>Joining...</span>
                        ) : (
                          <>
                            <span>Join</span>
                            <ArrowRight size={12} />
                          </>
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1c1b18]">
                  Organization Slug or Invite Code
                </label>
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-[#f8f6f0] rounded-xl border border-[#e8e4db] focus-within:border-[#1c1b18] focus-within:bg-white transition-colors outline-none">
                  <Key size={14} className="text-[#8c887f] shrink-0" />
                  <input
                    type="text"
                    placeholder="e.g. noska-learning-hub or code"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="flex-1 bg-transparent text-xs text-[#1c1b18] placeholder:text-[#8c887f] outline-none border-none ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none"
                    style={{ boxShadow: "none", outline: "none" }}
                    autoFocus
                  />
                </div>
              </div>

              {codeError && (
                <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3.5 py-2 rounded-xl">
                  {codeError}
                </p>
              )}

              <button
                onClick={handleJoinByCode}
                disabled={!inviteCode.trim()}
                className="w-full py-2.5 bg-[#1c1b18] hover:bg-[#33312b] text-white rounded-xl text-xs font-medium disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
              >
                Join Organization by Code
              </button>
            </div>
          )}

          {/* Footer with Create Company */}
          <div className="flex items-center justify-between px-6 py-4 border-t border-[#e8e4db] bg-[#f8f6f0]">
            <span className="text-xs text-[#706c64]">Want to start your own?</span>
            <button
              onClick={() => {
                setShowCreate(true)
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#ede8df] border border-[#e8e4db] text-[#1c1b18] text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
            >
              <Plus size={13} strokeWidth={2.2} />
              <span>Create Teamspace</span>
            </button>
          </div>
        </motion.div>
      </motion.div>
      </FloatingPortal>

      {showCreate && (
        <CreateCompanyModal
          onClose={() => {
            setShowCreate(false)
            onClose()
          }}
        />
      )}
    </>
  )
}
