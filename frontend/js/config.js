const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const CONFIG = {
  API_BASE_URL: isLocalhost
    ? "http://127.0.0.1:8000"
    : "https://geomall-3d-api.onrender.com"
};