import { useCallback, useEffect, useState } from "react";

export interface RouteMatch {
  rawHash: string;
  route: string;
  param?: string;
  query: URLSearchParams;
}

function parseHash(raw: string): RouteMatch {
  const hash = raw || "#/";
  const cleaned = hash.replace(/^#\/?/, "");
  const [pathPart, queryPart = ""] = cleaned.split("?");
  const parts = pathPart.split("/").filter(Boolean);
  return {
    rawHash: hash,
    route: parts[0] || "home",
    param: parts[1] ? decodeURIComponent(parts[1]) : undefined,
    query: new URLSearchParams(queryPart),
  };
}

export function useHashRoute() {
  const [match, setMatch] = useState<RouteMatch>(() =>
    parseHash(window.location.hash)
  );

  useEffect(() => {
    const onHashChange = () => {
      setMatch(parseHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((hash: string) => {
    const target = hash.startsWith("#") ? hash : `#/${hash.replace(/^\//, "")}`;
    if (window.location.hash === target) {
      setMatch(parseHash(target));
    } else {
      window.location.hash = target;
    }
  }, []);

  return { ...match, navigate };
}
