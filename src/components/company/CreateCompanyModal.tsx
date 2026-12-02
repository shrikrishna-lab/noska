import React, { useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { X, Building2, ArrowRight, Loader2, Check, Sparkles, Globe, AlignLeft } from "lucide-react"
import { useCompany } from "../../contexts/CompanyContext"
import { slugifyCompany, isSlugAvailable } from "../../lib/company"

interface CreateCompanyModalProps {
  onClose: () => void
}

export function CreateCompanyModal({ onClose }: CreateCompanyModalProps) {
  const { createCompany } = useCompany()
  const [step, setStep] = useState<"details" | "creating" | "done">("details")
  const [name, setName] = useState("")
  const [slug, setSlug] = useState("")
  const [description, setDescription] = useState("")
  const [slugAvailable, setSlugAvailable] = useState(true)
  const [checkingSlug, setCheckingSlug] = useState(false)
  const [error, setError] = useState("")

  const handleNameChange = useCallback((value: string) => {
    setName(value)
    const newSlug = slugifyCompany(value)
    setSlug(newSlug)
    if (newSlug) {
      setCheckingSlug(true)
      isSlugAvailable(newSlug)
        .then(setSlugAvailable)
        .finally(() => setCheckingSlug(false))
    }
  }, [])

  const handleSlugChange = useCallback((value: string) => {
    const cleaned = value.toLowerCase().replace(/[^a-z0-9-]/g, "")
    setSlug(cleaned)
    if (cleaned) {
      setCheckingSlug(true)
      isSlugAvailable(cleaned)
        .then(setSlugAvailable)
        .finally(() => setCheckingSlug(false))
    }
  }, [])

  const handleCreate = async () => {
    if (!name.trim() || !slug || !slugAvailable) return

    setStep("creating")
    setError("")

    try {
      await createCompany(name.trim(), slug, description)
      setStep("done")
      setTimeout(onClose, 1000)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create organization")
      setStep("details")
    }
  }

  const canCreate = name.trim().length >= 2 && slug.trim().length >= 2 && slugAvailable && step === "details"

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-[var(--text)]/35 backdrop-blur-sm p-4 select-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="w-full max-w-[460px] bg-[var(--surface-1)] border border-[var(--border)] rounded-3xl shadow-[0_30px_70px_-15px_rgba(28,27,24,0.22)] overflow-hidden flex flex-col text-[var(--text)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[var(--border)] bg-[var(--surface-1)]/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text)]">
              <Building2 size={18} />
            </div>
            <div>
              <h2 className="font-serif text-xl font-normal text-[var(--text)] leading-tight">
                Create Teamspace
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Set up your teamspace &amp; shared workspace
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content */}
        {step === "done" ? (
          <div className="px-6 py-12 text-center space-y-3">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="w-14 h-14 rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--text)]"
            >
              <Check size={24} strokeWidth={2.2} />
            </motion.div>
            <h3 className="font-serif text-xl font-normal text-[var(--text)]">Teamspace Created</h3>
            <p className="text-xs text-[var(--text-secondary)]">Opening your new workspace...</p>
          </div>
        ) : (
          <div className="px-6 py-5 space-y-4">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text)]">
                Teamspace Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Product Design, Noska Research"
                maxLength={64}
                className="w-full px-3.5 py-2.5 bg-[var(--surface-1)] border border-[var(--border)] focus:border-[var(--border-hover)] focus:bg-[var(--surface-1)] rounded-xl text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition-colors"
                autoFocus
              />
            </div>

            {/* Slug */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text)]">
                Workspace URL Slug
              </label>
              <div className="flex items-center px-3.5 py-2.5 bg-[var(--surface-1)] border border-[var(--border)] focus-within:border-[var(--text)] focus-within:bg-[var(--surface-1)] rounded-xl text-xs transition-colors">
                <span className="text-[var(--text-muted)] select-none mr-0.5">noska.me/</span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  placeholder="product-design"
                  className="flex-1 bg-transparent text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none min-w-0"
                />
                {slug && (
                  checkingSlug ? (
                    <Loader2 size={13} className="animate-spin text-[var(--text-muted)] shrink-0" />
                  ) : slugAvailable ? (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--text)] bg-[var(--surface-2)] px-2 py-0.5 rounded-full shrink-0">
                      <Check size={11} strokeWidth={2.5} /> Available
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full shrink-0">
                      Taken
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text)]">
                Description <span className="text-[var(--text-muted)] font-normal">(optional)</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does your team or organization work on?"
                maxLength={200}
                rows={2}
                className="w-full px-3.5 py-2.5 bg-[var(--surface-1)] border border-[var(--border)] focus:border-[var(--border-hover)] focus:bg-[var(--surface-1)] rounded-xl text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition-colors resize-none"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3.5 py-2 rounded-xl">
                {error}
              </p>
            )}
          </div>
        )}

        {/* Footer */}
        {step !== "done" && (
          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[var(--border)] bg-[var(--surface-1)]">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]/60 rounded-xl transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={!canCreate}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--text)] hover:bg-[#33312b] text-white rounded-xl text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c1b18]"
            >
              {step === "creating" ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Creating Teamspace...</span>
                </>
              ) : (
                <>
                  <span>Create Teamspace</span>
                  <ArrowRight size={13} />
                </>
              )}
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
