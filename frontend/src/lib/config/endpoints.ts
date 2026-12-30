export function resolveApiBaseUrl(configured: string | undefined, dev: boolean): string {
  const value = (configured ?? "").trim().replace(/\/+$/, "");
  if (value === "same-origin") return "";
  return value || (dev ? "http://localhost:8081" : "https://api.seqwawa.com");
}

export function resolveNmsrBaseUrl(configured: string | undefined): string {
  const value = (configured ?? "").trim().replace(/\/+$/, "");
  if (value === "same-origin") return "/nmsr";
  return value || "https://nmsr.seqwawa.com";
}
