// Only known error categories cross from the callback to the sign-in page.
// Never put raw provider errors, credentials or the callback URL in a redirect.
export function authReturn(url: URL) {
  const hash = new URLSearchParams(url.hash.slice(1));
  const get = (key: string) => hash.get(key) || url.searchParams.get(key);
  const error = get("error_code") || get("error") || get("error_description");
  const callback = Boolean(error || get("code") || get("access_token") || get("refresh_token"));
  return {
    callback,
    error: !error ? null :
      /otp_expired|expired|one.time token/i.test(error) ? "link" :
      error === "access_denied" ? "cancelled" : "callback",
  };
}

export function loginIssue(reason: string | null) {
  switch (reason) {
    case "link":
      return "That email link has expired or was already used. Sign in with your password. If your email still needs confirmation, you can request a fresh link below.";
    case "cancelled": return "Sign-in was cancelled. Try Google again or use email.";
    case "callback": return "Sign-in didn’t finish. Try Google again or sign in with your email and password.";
    case "session": return "We couldn’t restore your session. Please sign in again in this browser.";
    default: return "";
  }
}
