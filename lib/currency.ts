import { CurrencyCode } from "@/lib/types";

export function formatMoney(
  amountUsd: number,
  currency: CurrencyCode = "PHP",
  usdToPhpRate = 58,
): string {
  const safe = Number.isFinite(amountUsd) ? amountUsd : 0;
  const converted = currency === "PHP" ? safe * usdToPhpRate : safe;
  return new Intl.NumberFormat(currency === "PHP" ? "en-PH" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: converted >= 1000 ? 0 : 2,
  }).format(converted);
}
