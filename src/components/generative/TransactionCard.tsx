"use client";

import { formatCurrency } from "@/types/banking";

// ── Types ────────────────────────────────────────────────────────
interface TransactionCardProps {
  id: string;
  date: string;
  label: string;
  amount: number;
  category: string;
  counterparty: string;
  status: string;
}

// ── Helpers ──────────────────────────────────────────────────────
const CATEGORY_CONFIG: Record<string, { icon: string; color: string; bg: string }> = {
  Alimentation: { icon: "🛒", color: "#48BB78", bg: "rgba(72,187,120,0.1)"  },
  Transport:    { icon: "🚆", color: "#4299E1", bg: "rgba(66,153,225,0.1)"  },
  Loisirs:      { icon: "🎮", color: "#9F7AEA", bg: "rgba(159,122,234,0.1)" },
  Logement:     { icon: "🏠", color: "#E6B422", bg: "rgba(230,180,34,0.1)"  },
  Santé:        { icon: "💊", color: "#F56565", bg: "rgba(245,101,101,0.1)" },
  Services:     { icon: "⚙️", color: "#ED8936", bg: "rgba(237,137,54,0.1)"  },
  Épargne:      { icon: "💰", color: "#38B2AC", bg: "rgba(56,178,172,0.1)"  },
  Virement:     { icon: "↔️", color: "#63B3ED", bg: "rgba(99,179,237,0.1)"  },
  Revenus:      { icon: "📈", color: "#68D391", bg: "rgba(104,211,145,0.1)" },
  Autres:       { icon: "◦",  color: "#718096", bg: "rgba(113,128,150,0.1)" },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  completed: { label: "Exécuté",  color: "#48BB78", dot: "#48BB78" },
  pending:   { label: "En cours", color: "#E6B422", dot: "#E6B422" },
  rejected:  { label: "Rejeté",   color: "#F56565", dot: "#F56565" },
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

// ── Component ────────────────────────────────────────────────────
export function TransactionCard({
  date,
  label,
  amount,
  category,
  counterparty,
  status,
}: TransactionCardProps) {
  const catCfg  = CATEGORY_CONFIG[category]  ?? CATEGORY_CONFIG.Autres;
  const statCfg = STATUS_CONFIG[status]      ?? STATUS_CONFIG.completed;
  const isCredit = amount > 0;

  return (
    <div
      style={{
        fontFamily: "'DM Sans', system-ui, sans-serif",
        background: "linear-gradient(135deg, rgba(13,21,41,0.92) 0%, rgba(8,13,26,0.96) 100%)",
        border: "1px solid rgba(255,255,255,0.06)",
        borderLeft: `3px solid ${catCfg.color}`,
        borderRadius: "10px",
        padding: "13px 16px",
        margin: "5px 0",
        display: "flex",
        alignItems: "center",
        gap: "12px",
        minWidth: "280px",
        maxWidth: "380px",
        backdropFilter: "blur(8px)",
        boxShadow: "0 2px 12px rgba(0,0,0,0.3)",
        transition: "background 0.15s ease",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.background =
          "linear-gradient(135deg, rgba(16,26,50,0.95) 0%, rgba(10,16,30,0.98) 100%)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.background =
          "linear-gradient(135deg, rgba(13,21,41,0.92) 0%, rgba(8,13,26,0.96) 100%)";
      }}
    >
      {/* Category icon */}
      <div
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "8px",
          background: catCfg.bg,
          border: `1px solid ${catCfg.color}30`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "16px",
          flexShrink: 0,
        }}
      >
        {catCfg.icon}
      </div>

      {/* Main info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: "13px",
            fontWeight: 600,
            color: "#E8EAF0",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            marginBottom: "3px",
          }}
        >
          {label}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ fontSize: "11px", color: "#8A9BBB" }}>
            {counterparty}
          </span>
          <span style={{ color: "#2A3F6E", fontSize: "10px" }}>·</span>
          <span style={{ fontSize: "11px", color: "#8A9BBB" }}>
            {formatDate(date)}
          </span>
        </div>
      </div>

      {/* Right side: amount + status */}
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div
          style={{
            fontSize: "14px",
            fontWeight: 700,
            fontFamily: "'DM Mono', monospace",
            color: isCredit ? "#68D391" : "#E8EAF0",
            letterSpacing: "-0.02em",
            marginBottom: "4px",
          }}
        >
          {isCredit ? "+" : ""}{formatCurrency(amount)}
        </div>

        {/* Status badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            background: `${statCfg.color}14`,
            border: `1px solid ${statCfg.color}30`,
            borderRadius: "4px",
            padding: "2px 6px",
          }}
        >
          <div
            style={{
              width: "4px",
              height: "4px",
              borderRadius: "50%",
              background: statCfg.dot,
              boxShadow: `0 0 4px ${statCfg.dot}80`,
            }}
          />
          <span style={{ fontSize: "10px", color: statCfg.color, fontWeight: 600, letterSpacing: "0.02em" }}>
            {statCfg.label}
          </span>
        </div>
      </div>
    </div>
  );
}
