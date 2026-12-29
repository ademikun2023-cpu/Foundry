// Shared by the forms, CSV import and API. HTTPS is a starting point only;
// the audit measures the protocol of the page that actually responds.
export function auditWebsite(input: string): URL | null {
  const value = input.trim();
  if (!value || value.length > 2048 || /[\s\\]/.test(value)) return null;
  const address = /^https?:\/\//i.test(value) ? value : "https://" + value;
  try {
    const url = new URL(address);
    if (
      !url.hostname.includes(".") ||
      url.username || url.password ||
      (url.port && !["80", "443"].includes(url.port))
    ) return null;
    url.hash = "";
    return url.href.length <= 2048 ? url : null;
  } catch {
    return null;
  }
}

// A prefilled domain should look the same as one typed by hand. Preserve
// paths and queries when someone supplied a link to a specific page.
export function websiteLabel(website: string): string {
  return website.replace(/^https?:\/\/([^/?#]+)\/?$/i, "$1")
    .replace(/^https:\/\//i, "");
}
