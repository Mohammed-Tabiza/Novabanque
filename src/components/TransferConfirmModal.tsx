"use client";

import { PendingTransfer, formatCurrency } from "@/types/banking";

type ChatTransferArgs = {
  amount: number;
  beneficiaryName: string;
  beneficiaryId?: string;
  iban: string;
  label?: string;
  fromAccountLabel?: string;
  scheduledDate?: string;
};

type ChatModeProps = {
  args: ChatTransferArgs;
  respond?: (response: "confirmed" | "cancelled") => void;
  status?: string;
};

type CenterModeProps = {
  transfer: PendingTransfer;
  fromAccountLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isProcessing?: boolean;
};

export type TransferConfirmProps = ChatModeProps | CenterModeProps;

function maskIban(iban: string): string {
  if (iban.length < 8) return iban;
  return `${iban.slice(0, 4)} .... .... ${iban.slice(-4)}`;
}

function isCenterMode(props: TransferConfirmProps): props is CenterModeProps {
  return "transfer" in props;
}

export function TransferConfirmModal(props: TransferConfirmProps) {
  const centerMode = isCenterMode(props);

  const amount = centerMode ? props.transfer.amount : props.args.amount;
  const beneficiaryName = centerMode ? props.transfer.toBeneficiaryName : props.args.beneficiaryName;
  const iban = centerMode ? props.transfer.toIban : props.args.iban;
  const label = centerMode ? props.transfer.label : props.args.label;
  const fromAccountLabel = centerMode ? props.fromAccountLabel ?? props.transfer.fromAccountId : props.args.fromAccountLabel;
  const scheduledDate = centerMode ? props.transfer.scheduledDate ?? undefined : props.args.scheduledDate;

  const isExecuting = centerMode
    ? Boolean(props.isProcessing)
    : props.status === "executing" || props.status === "complete";

  const onConfirm = centerMode ? props.onConfirm : () => props.respond?.("confirmed");
  const onCancel = centerMode ? props.onCancel : () => props.respond?.("cancelled");

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(4,6,15,0.75)",
        backdropFilter: "blur(4px)",
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'DM Sans', system-ui, sans-serif",
        animation: "fadeIn 0.2s ease",
      }}
    >
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        .confirm-btn:hover:not(:disabled) {
          transform: translateY(-1px) !important;
          box-shadow: 0 6px 20px rgba(230,180,34,0.35) !important;
        }
        .cancel-btn:hover:not(:disabled) {
          background: rgba(245,101,101,0.08) !important;
          border-color: rgba(245,101,101,0.35) !important;
        }
      `}</style>

      <div
        style={{
          background: "linear-gradient(145deg, #0D1529 0%, #080D1A 100%)",
          border: "1px solid rgba(230,180,34,0.2)",
          borderRadius: "16px",
          padding: "28px",
          width: "100%",
          maxWidth: "420px",
          margin: "0 16px",
          boxShadow: "0 24px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(230,180,34,0.05)",
          animation: "slideUp 0.25s ease",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "2px",
            background: "linear-gradient(90deg, transparent, #E6B422, transparent)",
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "22px" }}>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "10px",
              background: "rgba(230,180,34,0.12)",
              border: "1px solid rgba(230,180,34,0.25)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "18px",
            }}
          >
            ??
          </div>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#E8EAF0", letterSpacing: "-0.01em" }}>
              Confirmer le virement
            </div>
            <div style={{ fontSize: "12px", color: "#8A9BBB" }}>Verifiez les details avant validation</div>
          </div>
        </div>

        <div
          style={{
            textAlign: "center",
            padding: "20px",
            background: "rgba(230,180,34,0.04)",
            border: "1px solid rgba(230,180,34,0.12)",
            borderRadius: "12px",
            marginBottom: "20px",
          }}
        >
          <div style={{ fontSize: "12px", color: "#8A9BBB", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Montant
          </div>
          <div
            style={{
              fontSize: "36px",
              fontWeight: 700,
              fontFamily: "'DM Mono', monospace",
              letterSpacing: "-0.04em",
              background: "linear-gradient(135deg, #F5C842 0%, #E6B422 50%, #C49A14 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            {formatCurrency(amount)}
          </div>
        </div>

        <div
          style={{
            background: "rgba(255,255,255,0.02)",
            border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: "10px",
            padding: "14px",
            marginBottom: "22px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <DetailRow label="Beneficiaire" value={beneficiaryName} />
          <DetailRow label="IBAN destinataire" value={maskIban(iban)} mono />
          {fromAccountLabel && <DetailRow label="Compte debiteur" value={fromAccountLabel} />}
          {label && <DetailRow label="Libelle" value={label} />}
          {scheduledDate && (
            <DetailRow
              label="Date execution"
              value={new Date(scheduledDate).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            />
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 12px",
            background: "rgba(72,187,120,0.05)",
            border: "1px solid rgba(72,187,120,0.12)",
            borderRadius: "8px",
            marginBottom: "20px",
          }}
        >
          <span style={{ fontSize: "12px" }}>???</span>
          <span style={{ fontSize: "11px", color: "#68D391" }}>Operation securisee - chiffrement bout en bout</span>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <button
            className="cancel-btn"
            disabled={isExecuting}
            onClick={onCancel}
            style={{
              flex: 1,
              padding: "12px",
              borderRadius: "8px",
              background: "transparent",
              border: "1px solid rgba(245,101,101,0.2)",
              color: "#F56565",
              fontSize: "13px",
              fontWeight: 600,
              cursor: isExecuting ? "not-allowed" : "pointer",
              opacity: isExecuting ? 0.5 : 1,
              transition: "all 0.2s ease",
              fontFamily: "'DM Sans', system-ui, sans-serif",
            }}
          >
            Annuler
          </button>

          <button
            className="confirm-btn"
            disabled={isExecuting}
            onClick={onConfirm}
            style={{
              flex: 2,
              padding: "12px",
              borderRadius: "8px",
              background: isExecuting ? "rgba(230,180,34,0.3)" : "linear-gradient(135deg, #F5C842, #C49A14)",
              border: "none",
              color: isExecuting ? "#E6B422" : "#04060F",
              fontSize: "13px",
              fontWeight: 700,
              cursor: isExecuting ? "not-allowed" : "pointer",
              transition: "all 0.2s ease",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              fontFamily: "'DM Sans', system-ui, sans-serif",
              letterSpacing: "0.01em",
            }}
          >
            {isExecuting ? (
              <>
                <Spinner />
                Traitement...
              </>
            ) : (
              <>Confirmer le virement</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
      <span style={{ fontSize: "12px", color: "#8A9BBB", flexShrink: 0 }}>{label}</span>
      <span
        style={{
          fontSize: "12px",
          color: "#E8EAF0",
          fontWeight: 500,
          fontFamily: mono ? "'DM Mono', monospace" : undefined,
          letterSpacing: mono ? "0.04em" : undefined,
          textAlign: "right",
          wordBreak: "break-all",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function Spinner() {
  return (
    <div
      style={{
        width: "12px",
        height: "12px",
        border: "2px solid rgba(230,180,34,0.3)",
        borderTop: "2px solid #E6B422",
        borderRadius: "50%",
        animation: "spin 0.7s linear infinite",
      }}
    >
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
