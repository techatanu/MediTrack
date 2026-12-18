import { useEffect, useState } from "react";

/** The token from an emailed link (…#token=abc). Removes it from the address bar and history. */
export const useLinkToken = () => {
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get("token") || ""
  );
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);
  return token;
};
