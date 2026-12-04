let pendingEmail = "";

function showAuthStatus(message, type = "info") {
  const box = document.getElementById("auth-status");
  box.textContent = message;
  box.className = `status-msg ${type}`;
}

function clearAuthStatus() {
  const box = document.getElementById("auth-status");
  box.textContent = "";
  box.className = "status-msg";
}

async function handleSendOTP(event) {
  event.preventDefault();
  clearAuthStatus();

  const fullName = document.getElementById("full-name").value.trim();
  const email = document.getElementById("email-input").value.trim();
  const sendBtn = document.getElementById("send-otp-btn");

  if (!email) {
    showAuthStatus("Kripya apna sahi email address dalein.", "error");
    return;
  }

  sendBtn.disabled = true;
  sendBtn.textContent = "Asli OTP bheja ja raha hai...";

  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}/api/auth/send-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, full_name: fullName || null })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.detail || "OTP bhejne mein samasya aayi.");
    }

    pendingEmail = email;
    document.getElementById("step-email-form").classList.add("hidden");
    document.getElementById("step-otp-form").classList.remove("hidden");
    document.getElementById("otp-target-email").textContent = email;
    showAuthStatus(data.message, "success");
  } catch (err) {
    showAuthStatus(err.message, "error");
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "Send Verification OTP";
  }
}

async function handleVerifyOTP(event) {
  event.preventDefault();
  clearAuthStatus();

  const otpCode = document.getElementById("otp-input").value.trim();
  const verifyBtn = document.getElementById("verify-otp-btn");

  if (otpCode.length !== 6) {
    showAuthStatus("Kripya inbox se 6-digit OTP code dalein.", "error");
    return;
  }

  verifyBtn.disabled = true;
  verifyBtn.textContent = "Verify ho raha hai...";

  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}/api/auth/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: pendingEmail, otp_code: otpCode })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.detail || "OTP verify nahi ho paya.");
    }

    localStorage.setItem("geomall_token", data.access_token);
    localStorage.setItem("geomall_user", JSON.stringify(data.user));
    enterAuthenticatedApp(data.user);
  } catch (err) {
    showAuthStatus(err.message, "error");
  } finally {
    verifyBtn.disabled = false;
    verifyBtn.textContent = "Verify & Enter 3D Mall";
  }
}

function resetToEmailStep() {
  clearAuthStatus();
  document.getElementById("otp-input").value = "";
  document.getElementById("step-otp-form").classList.add("hidden");
  document.getElementById("step-email-form").classList.remove("hidden");
}

function enterAuthenticatedApp(user) {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("main-app").classList.remove("hidden");
  document.getElementById("nav-user-name").textContent = `${user.full_name} (${user.email})`;
  if (typeof init3DCityMap === "function") {
    init3DCityMap();
  }
}

function logoutUser() {
  localStorage.removeItem("geomall_token");
  localStorage.removeItem("geomall_user");
  location.reload();
}

async function checkExistingSession() {
  const token = localStorage.getItem("geomall_token");
  if (!token) return;

  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      localStorage.removeItem("geomall_token");
      localStorage.removeItem("geomall_user");
      return;
    }
    const user = await response.json();
    enterAuthenticatedApp(user);
  } catch (_) {
    // Backend offline hone par login screen par hi rahein
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("step-email-form").addEventListener("submit", handleSendOTP);
  document.getElementById("step-otp-form").addEventListener("submit", handleVerifyOTP);
  checkExistingSession();
});