"use client";

// Les props = les données que l'agent va envoyer
interface BeneficiaryCardProps {
  id: string;
  name: string;
  iban: string;
  bank: string;
}

// Formate l'IBAN en groupes de 4 caractères pour la lisibilité
function formatIban(iban: string): string {
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

export function BeneficiaryCard({ name, iban, bank }: BeneficiaryCardProps) {
  return (
    <div
      style={{
        background: "linear-gradient(135deg, rgba(13,21,41,0.95), rgba(8,13,26,0.98))",
        border: "1px solid rgba(66,153,225,0.25)",   // bleu discret
        borderRadius: "12px",
        padding: "16px 20px",
        minWidth: "260px",
        maxWidth: "320px",
      }}
    >
      {/* Nom du bénéficiaire */}
      <p style={{ fontSize: "11px", color: "#8A9BBB", marginBottom: "4px", textTransform: "uppercase" }}>
        Bénéficiaire
      </p>
      <p style={{ fontSize: "16px", fontWeight: 700, color: "#E8EAF0", marginBottom: "12px" }}>
        {name}
      </p>

      {/* Banque */}
      <p style={{ fontSize: "11px", color: "#8A9BBB", marginBottom: "2px" }}>Banque</p>
      <p style={{ fontSize: "13px", color: "#B0BFDD", marginBottom: "10px" }}>{bank}</p>

      {/* IBAN */}
      <p style={{ fontSize: "11px", color: "#8A9BBB", marginBottom: "2px" }}>IBAN</p>
      <p style={{ fontSize: "12px", color: "#B0BFDD", fontFamily: "monospace", letterSpacing: "0.04em" }}>
        {formatIban(iban)}
      </p>
    </div>
  );
}