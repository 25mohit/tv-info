export function countryLabel(code: string) {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) ?? code.toUpperCase(); }
  catch { return code.toUpperCase(); }
}

export function languageLabel(code: string) {
  if (code.length > 3) return code;
  try { return new Intl.DisplayNames(["en"], { type: "language" }).of(code.toLowerCase()) ?? code.toUpperCase(); }
  catch { return code.toUpperCase(); }
}

export function industryLabel(value: string) {
  return value.split("-").map((part) => part ? part[0].toUpperCase() + part.slice(1) : part).join(" ");
}
