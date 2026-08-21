// Shared status → color helpers (avoids nested ternaries across modules)
const GREEN = "#20B486";
const RED = "#E9826E";
const BLUE = "#2C75B9";
const PURPLE = "#7257C7";

const POSITIVE = new Set(["aprovado", "abonado", "assinado", "realizado", "apto"]);
const NEGATIVE = new Set(["reprovado", "rejeitado", "cancelado", "inapto"]);
const INFO = new Set(["entrevista"]);

export function statusColor(status) {
  if (POSITIVE.has(status)) return GREEN;
  if (NEGATIVE.has(status)) return RED;
  if (INFO.has(status)) return BLUE;
  return PURPLE;
}

export const statusBg = (status) => `${statusColor(status)}20`;

const HOLERITE_LABELS = { decimo: "13º Salário", ferias: "Férias" };
export const holeriteTypeLabel = (type) => HOLERITE_LABELS[type] || "Holerite";
