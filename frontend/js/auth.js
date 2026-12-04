function showAuthStatus(message, type = "info") {
  const box = document.getElementById("auth-status");
  if (!box) return;
  box.textContent = message;
  box.className = `status-msg ${type}`;
}

function clearAuthStatus() {
  const box = document.getElementById("auth-status");
  if (!box) return;
  box.textContent = "";
  box.className = "status-msg";
}

function handleDirectLogin(event) {
  event.preventDefault();
  clearAuthStatus();

  const fullNameInput = document.getElementById("full-name");
  const emailInput = document.getElementById("email-input");

  const fullName = fullNameInput ? fullNameInput.value.trim() : "";
  const email = emailInput ? emailInput.value.trim() : "";

  if (!fullName) {
    showAuthStatus("Kripya apna naam dalein.", "error");
    return;
  }

  const user = {
    full_name: fullName,
    email: email || `${fullName.toLowerCase().replace(/\s+/g, ".")}@geomall.local`,
    is_verified: true
  };

  localStorage.setItem("geomall_token", "direct-access-token");
  localStorage.setItem("geomall_user", JSON.stringify(user));

  enterAuthenticatedApp(user);
}

function resetToEmailStep() {
  clearAuthStatus();
  const otpStep = document.getElementById("step-otp-form");
  const emailStep = document.getElementById("step-email-form");
  if (otpStep) otpStep.classList.add("hidden");
  if (emailStep) emailStep.classList.remove("hidden");
}

function enterAuthenticatedApp(user) {
  const authScreen = document.getElementById("auth-screen");
  const mainApp = document.getElementById("main-app");
  const navUserName = document.getElementById("nav-user-name");

  if (authScreen) authScreen.classList.add("hidden");
  if (mainApp) mainApp.classList.remove("hidden");
  if (navUserName) {
    navUserName.textContent = user.email ? `${user.full_name} (${user.email})` : user.full_name;
  }

  if (typeof init3DCityMap === "function") {
    init3DCityMap();
  }
}

function logoutUser() {
  localStorage.removeItem("geomall_token");
  localStorage.removeItem("geomall_user");
  location.reload();
}

function checkExistingSession() {
  const savedUser = localStorage.getItem("geomall_user");
  if (!savedUser) return;

  try {
    const user = JSON.parse(savedUser);
    if (user && user.full_name) {
      enterAuthenticatedApp(user);
    }
  } catch (_) {
    localStorage.removeItem("geomall_token");
    localStorage.removeItem("geomall_user");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const sendBtn = document.getElementById("send-otp-btn");
  if (sendBtn) {
    sendBtn.textContent = "Enter GeoMall 3D";
  }

  const emailForm = document.getElementById("step-email-form");
  if (emailForm) {
    emailForm.addEventListener("submit", handleDirectLogin);
  }

  checkExistingSession();
});