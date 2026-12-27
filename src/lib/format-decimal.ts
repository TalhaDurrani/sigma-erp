/** Format decimal strings without converting their integer/fractional value to a Float. */
export function formatDecimalString(value: string | number, locale = "en") {
  const match = String(value).match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!match) return "—";
  const negative = match[1] === "-", integer = BigInt(match[2]);
  const formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const grouped = integer === BigInt(0) && negative ? formatter.format(-0) : formatter.format(negative ? -integer : integer);
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  if (!fraction) return grouped;
  const separator = new Intl.NumberFormat(locale).formatToParts(1.1).find(p => p.type === "decimal")?.value ?? ".";
  const digit = new Intl.NumberFormat(locale, { useGrouping: false });
  return grouped + separator + fraction.split("").map(d => digit.format(Number(d))).join("");
}
