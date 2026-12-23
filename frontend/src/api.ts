const KEY = "apex_session";

export type Session = {
  token: string;
  role: string;
  nom: string;
  prenom: string | null;
  committee_id?: string | null;
  permission?: string | null;
};

export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: Session | null) {
  if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
  else sessionStorage.removeItem(KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const session = loadSession();
  const headers: Record<string, string> = {};
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (options.body !== undefined && !isFormData) headers["Content-Type"] = "application/json";
  if (session) headers["Authorization"] = "Bearer " + session.token;

  let res: Response;
  try {
    const backendHost = window.location.hostname;
    res = await fetch(`http://${backendHost}:8000${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined
        ? (isFormData ? (options.body as BodyInit) : JSON.stringify(options.body))
        : undefined,
    });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez votre connexion.");
  }

  if (res.status === 401 && session) onUnauthorized();
  if (!res.ok) {
    let message = "Une erreur est survenue";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail)) message = "Données invalides";
    } catch {
      /* corps non JSON */
    }
    throw new ApiError(res.status, message);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}
