const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: "include", ...options });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = typeof body.detail === "string" ? body.detail : body.detail?.message || message;
    } catch {
      // The response body may not be JSON.
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  health: () => request("/health"),
  me: () => request("/auth/me"),
  register: (username, password) => request("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  }),
  login: (username, password) => request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  }),
  logout: () => request("/auth/logout", { method: "POST" }),
  transcribe: (audio) => {
    const form = new FormData();
    form.append("file", audio, "dictation.webm");
    return request("/speech/transcribe", { method: "POST", body: form });
  },
  predict: (image, confidenceThreshold = 0.75) => {
    const form = new FormData();
    form.append("file", image, "camera-frame.jpg");
    form.append("confidence_threshold", String(confidenceThreshold));
    return request("/predict", { method: "POST", body: form });
  },
  collectSample: (image, label, sessionId) => {
    const form = new FormData();
    form.append("file", image, "training-sample.jpg");
    form.append("label", label);
    form.append("session_id", sessionId);
    return request("/samples", { method: "POST", body: form });
  },
  history: () => request("/history"),
  saveHistory: (text) => request("/history", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  }),
  deleteHistory: (id) => request(`/history/${id}`, { method: "DELETE" }),
  statistics: () => request("/statistics"),
  dataset: () => request("/dataset"),
  trainingStatus: () => request("/train/status"),
  trainModel: () => fetch(`${API_BASE}/train`, {
    method: "POST",
    credentials: "include",
  }),
};
