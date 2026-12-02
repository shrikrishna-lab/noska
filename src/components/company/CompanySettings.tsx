import React, { useState, useEffect, useCallback } from "react"
import { motion } from "framer-motion"
import { X, Users, Shield, Settings, FileText, Loader2, Check, AlertTriangle } from "lucide-react"
import { useCompany } from "../../contexts/CompanyContext"
import {
  updateCompany,
  deleteCompany,
  type Company,
} from "../../lib/company"
import {
  isCompanyOwner,
  isCompanyAdmin,
  canDeleteCompany,
  getVisibleSettingsTabs,
  type CompanySettingsTab,
} from "../../lib/companyAuth"
import { CompanyMembers } from "./CompanyMembers"
import { CompanyTeams } from "./CompanyTeams"
import { CompanyInvitations } from "./CompanyInvitations"
import { CompanyAuditLog } from "./CompanyAuditLog"
import { FloatingPortal } from "../ui/FloatingPortal"

interface CompanySettingsProps {
  onClose: () => void
  initialTab?: CompanySettingsTab
}

const TAB_CONFIG: Record<CompanySettingsTab, { label: string; icon: React.FC<{ size: number }> }> = {
  general: { label: "General", icon: Settings },
  members: { label: "Members", icon: Users },
  teams: { label: "Teams", icon: Users },
  permissions: { label: "Permissions", icon: Shield },
  security: { label: "Security", icon: Shield },
  billing: { label: "Billing", icon: FileText },
  integrations: { label: "Integrations", icon: Settings },
  audit: { label: "Audit Log", icon: FileText },
}

export function CompanySettings({ onClose, initialTab = "general" }: CompanySettingsProps) {
  const { currentCompany, currentMember, refreshCompany } = useCompany()
  const [tab, setTab] = useState<CompanySettingsTab>(initialTab)
  const [name, setName] = useState(currentCompany?.name || "")
  const [description, setDescription] = useState(currentCompany?.description || "")
  const [logoUrl, setLogoUrl] = useState(currentCompany?.logo_url || "")
  const [saving, setSaving] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState("")

  const visibleTabs = getVisibleSettingsTabs(currentMember, currentCompany)

  useEffect(() => {
    if (currentCompany) {
      setName(currentCompany.name)
      setDescription(currentCompany.description)
      setLogoUrl(currentCompany.logo_url || "")
    }
  }, [currentCompany])

  const handleSaveGeneral = async () => {
    if (!currentCompany) return
    setSaving(true)
    try {
      await updateCompany(currentCompany.id, { name, description, logo_url: logoUrl || null })
      await refreshCompany()
    } catch (e) {
      console.error("Failed to update company:", e)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCompany = async () => {
    if (!currentCompany || deleteConfirmText !== currentCompany.name) return
    try {
      await deleteCompany(currentCompany.id)
      onClose()
    } catch (e) {
      console.error("Failed to delete company:", e)
    }
  }

  if (!currentCompany) return null

  return (
    <FloatingPortal onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] pointer-events-auto flex items-center justify-center bg-[var(--text)]/35 backdrop-blur-sm p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[720px] max-h-[82vh] bg-white border border-[var(--border)] rounded-3xl shadow-[0_30px_70px_-15px_rgba(28,27,24,0.22)] flex overflow-hidden text-[var(--text)]"
      >
        {/* Sidebar */}
        <div className="w-[196px] border-r border-[var(--border)] bg-[var(--surface-1)] p-3 shrink-0 space-y-0.5">
          <div className="text-xs font-medium text-[var(--text-secondary)] px-2.5 py-2">
            Company Settings
          </div>
          {visibleTabs.map((t) => {
            const config = TAB_CONFIG[t]
            const Icon = config.icon
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#1c1b18] ${
                  tab === t
                    ? "bg-[var(--surface-2)] text-[var(--text)] font-medium"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)]/60 hover:text-[var(--text)]"
                }`}
              >
                <Icon size={13} />
                {config.label}
              </button>
            )
          })}
        </div>

        {/* Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0">
            <h2 className="font-serif text-xl font-normal text-[var(--text)]">
              {TAB_CONFIG[tab]?.label}
            </h2>
            <button
              onClick={onClose}
              aria-label="Close company settings"
              className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
            >
              <X size={14} />
            </button>
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {tab === "general" && (
              <div className="space-y-4 max-w-[420px]">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text)]">Company Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[var(--surface-1)] border border-[var(--border)] rounded-xl text-xs text-[var(--text)] outline-none focus:border-[var(--border-hover)] focus:bg-white transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text)]">Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    className="w-full px-3.5 py-2.5 bg-[var(--surface-1)] border border-[var(--border)] rounded-xl text-xs text-[var(--text)] outline-none focus:border-[var(--border-hover)] focus:bg-white transition-colors resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text)]">URL Slug</label>
                  <div className="px-3.5 py-2.5 bg-[var(--surface-1)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-secondary)]">
                    /{currentCompany.slug}
                  </div>
                </div>

                <button
                  onClick={handleSaveGeneral}
                  disabled={saving || name === currentCompany.name && description === currentCompany.description && logoUrl === (currentCompany.logo_url || "")}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[var(--text)] hover:bg-[#33312b] text-white rounded-xl text-xs font-medium transition-colors disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  Save Changes
                </button>

                {/* Danger Zone */}
                {canDeleteCompany(currentMember, currentCompany) && (
                  <div className="mt-8 pt-5 border-t border-rose-200">
                    <h4 className="text-xs font-semibold text-rose-700 mb-2">Danger Zone</h4>
                    {!showDeleteConfirm ? (
                      <button
                        onClick={() => setShowDeleteConfirm(true)}
                        className="px-3.5 py-2 border border-rose-300 text-rose-700 rounded-xl text-xs font-medium hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Delete Company
                      </button>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="text-xs text-[var(--text-secondary)]">
                          Type <span className="font-mono font-semibold text-rose-700">{currentCompany.name}</span> to confirm:
                        </p>
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-[var(--surface-1)] border border-rose-300 rounded-xl text-xs text-[var(--text)] outline-none focus:border-rose-600 transition-colors"
                          placeholder={currentCompany.name}
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmText("") }}
                            className="px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={handleDeleteCompany}
                            disabled={deleteConfirmText !== currentCompany.name}
                            className="px-3.5 py-2 bg-rose-600 text-white rounded-xl text-xs font-medium hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
                          >
                            Delete Forever
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === "members" && <CompanyMembers />}
            {tab === "teams" && <CompanyTeams />}
            {tab === "audit" && <CompanyAuditLog />}

            {tab === "permissions" && (
              <div className="text-center py-12 text-xs text-[var(--text-secondary)]">
                Permission settings coming soon
              </div>
            )}
            {tab === "security" && (
              <div className="text-center py-12 text-xs text-[var(--text-secondary)]">
                Security settings coming soon
              </div>
            )}
            {tab === "billing" && (
              <div className="text-center py-12 text-xs text-[var(--text-secondary)]">
                Billing settings coming soon
              </div>
            )}
            {tab === "integrations" && (
              <div className="text-center py-12 text-xs text-[var(--text-secondary)]">
                Integration settings coming soon
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
    </FloatingPortal>
  )
}
