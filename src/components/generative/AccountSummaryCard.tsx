"use client";

import { formatCurrency } from "@/types/banking";

// ── Types ────────────────────────────────────────────────────────
interface AccountSummaryCardProps {
  accountId: string;
  label: string;
  balance: number;
  iban: string;
  currency: string;
  type: string;
  lastActivity: string;
  onNavigate?: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────
const ACCOUNT_TYPE_CONFIG: Record<
  string,
  { icon: string; label: string; color: string; bg: string }
> = {
  current:  { icon: "◈", label: "Courant",    color: "#E6B422", bg: "rgba(230,180,34,0.1)"  },
  savings:  { icon: "◇", label: "Épargne",    color: "#48BB78", bg: "rgba(72,187,120,0.1)"  },
  joint:    { icon: "⬡", label: "Joint",      color: "#4299E1", bg: "rgba(66,153,225,0.1)"  },
  business: { icon: "▣", label: "Business",   color: "#9F7AEA", bg: "rgba(159,122,234,0.1)" },
};

function formatIban(iban: string): string {
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

function formatRelativeDate(iso: string): string {
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const days = Math.floor(diff / 86_400_000);
    if (days === 0) return "Aujourd'hui";
    if (days === 1) return "Hier";
    if (days < 7)  return `Il y a ${days} jours`;
    return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  } catch {
    return "—";
  }
}

// ── Component ────────────────────────────────────────────────────
export function AccountSummaryCard({
  label,
  balance,
  iban,
  currency,
  type,
  lastActivity,
  onNavigate,
}: AccountSummaryCardProps) {
  const cfg = ACCOUNT_TYPE_CONFIG[type] ?? ACCOUNT_TYPE_CONFIG.current;
  const isPositive = balance >= 0;

  return (
    <div
      style={{
        fontFamily: "'DM Sans', system-ui, sans-serif",
        background: "linear-gradient(135deg, rgba(13,21,41,0.95) 0%, rgba(8,13,26,0.98) 100%)",
        border: "1px solid rgba(230,180,34,0.18)",
        borderRadius: "12px",
        padding: "16px 20px",
        margin: "6px 0",
        position: "relative",
        overflow: "hidden",
        minWidth: "280px",
        maxWidth: "360px",
        backdropFilter: "blur(12px)",
        boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
      }}
    >
      {/* Decorative top bar */}
      <div
        style={{
          position: "absolute",
          top: 0, left: 0, right: 0,
          height: "2px",
          background: `linear-gradient(90deg, ${cfg.color}00, ${cfg.color}, ${cfg.color}00)`,
        }}
      />

      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "32px", height: "32px",
              borderRadius: "8px",
              background: cfg.bg,
              border: `1px solid ${cfg.color}40`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "14px",
              color: cfg.color,
            }}
          >
            {cfg.icon}
          </div>
          <div>
            <div style={{ fontSize: "12px", color: "#8A9BBB", marginBottom: "1px" }}>
              {cfg.label}
            </div>
            <div style={{ fontSize: "14px", fontWeight: 600, color: "#E8EAF0", letterSpacing: "-0.01em" }}>
              {label}
            </div>
          </div>
        </div>

        {/* Last activity badge */}
        <div
          style={{
            fontSize: "10px",
            color: "#8A9BBB",
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: "4px",
            padding: "2px 6px",
          }}
        >
          {formatRelativeDate(lastActivity)}
        </div>
      </div>

      {/* Balance */}
      <div style={{ marginBottom: "14px" }}>
        <div style={{ fontSize: "11px", color: "#8A9BBB", marginBottom: "4px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Solde disponible
        </div>
        <div
          style={{
            fontSize: "26px",
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: isPositive ? "#E8EAF0" : "#F56565",
            fontFamily: "'DM Mono', monospace",
          }}
        >
          {formatCurrency(balance, currency)}
        </div>
      </div>

      {/* Divider */}
      <div style={{ height: "1px", background: "rgba(230,180,34,0.08)", marginBottom: "14px" }} />

      {/* IBAN + Action */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: "10px", color: "#8A9BBB", marginBottom: "3px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            IBAN
          </div>
          <div style={{ fontSize: "11px", color: "#B0BFDD", fontFamily: "'DM Mono', monospace", letterSpacing: "0.04em" }}>
            {formatIban(iban)}
          </div>
        </div>

        {onNavigate && (
          <button
            onClick={onNavigate}
            style={{
              background: "linear-gradient(135deg, #F5C842, #C49A14)",
              color: "#04060F",
              border: "none",
              borderRadius: "6px",
              padding: "6px 12px",
              fontSize: "11px",
              fontWeight: 700,
              cursor: "pointer",
              letterSpacing: "0.02em",
              transition: "all 0.2s ease",
              fontFamily: "'DM Sans', system-ui, sans-serif",
            }}
            onMouseEnter={(e) => {
              (e.target as HTMLButtonElement).style.transform = "translateY(-1px)";
              (e.target as HTMLButtonElement).style.boxShadow = "0 4px 12px rgba(230,180,34,0.35)";
            }}
            onMouseLeave={(e) => {
              (e.target as HTMLButtonElement).style.transform = "translateY(0)";
              (e.target as HTMLButtonElement).style.boxShadow = "none";
            }}
          >
            Voir →
          </button>
        )}
      </div>
    </div>
  );
}
