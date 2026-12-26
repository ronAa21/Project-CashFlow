// we have 3 credentials for the login page to retrieve
// The main logic here is after the customer goes to the shop, the email they provide will be the one they will use to sign up to the website

let email = document.querySelector(".email");
let password = document.querySelector(".password");
let rePass = document.querySelector(".re-password");

// loading modal
let modalWrapper = document.querySelector(".modal-wrapper");
let loading = document.getElementById("loading");

// password strength
const passwordStrength = document.getElementById("password-strength");
const strengthLabel = document.getElementById("strength-label");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isValidEmail(email) {
  if (typeof email !== "string" || email.length === 0 || email.length > 254) return false;
  if (!EMAIL_PATTERN.test(email)) return false;

  const [local, domain] = email.split("@");
  if (!local || !domain) return false;
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;

  return true;
}

function isStrongPassword(value) {
  return value.length >= 8 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value);
}

function updatePasswordStrength() {
  const value = password.value;

  passwordStrength.classList.remove("weak", "strong");

  if (value === "") {
    strengthLabel.textContent = "";
    return;
  }

  if (isStrongPassword(value)) {
    passwordStrength.classList.add("strong");
    strengthLabel.textContent = "Strong password";
  } else {
    passwordStrength.classList.add("weak");
    strengthLabel.textContent = "Weak password";
  }
}

password.addEventListener("input", updatePasswordStrength);

// toast notification
const signupToast = document.getElementById("signup-toast");
const toastIcon = signupToast.querySelector(".toast-icon");
const toastTitle = signupToast.querySelector(".toast-title");
const toastSubtitle = signupToast.querySelector(".toast-subtitle");
const toastProgressBar = signupToast.querySelector(".toast-progress-bar");
let toastTimer = null;
let toastHideTimer = null;

const TOAST_ICONS = {
  success: '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  warning: '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 3v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="12.2" r="1.2" fill="currentColor"/></svg>',
  error: '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};

const TOAST_TITLES = {
  success: "Success",
  warning: "Warning",
  error: "Error"
};

const TOAST_DURATION = 3000;

function hideToast() {
  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);
  signupToast.classList.remove("show");
  signupToast.classList.add("hide");
  toastHideTimer = setTimeout(() => {
    signupToast.style.display = "none";
    signupToast.classList.remove("hide");
  }, 450);
}

function showToast(message, status) {
  const type = ["success", "warning", "error"].includes(status) ? status : "warning";

  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);

  signupToast.classList.remove("hide", "show", "success", "warning", "error");
  signupToast.classList.add(type);

  toastIcon.innerHTML = TOAST_ICONS[type];
  toastTitle.textContent = TOAST_TITLES[type];
  toastSubtitle.textContent = message;

  // Reset the countdown bar so it replays cleanly
  toastProgressBar.style.animation = "none";
  void toastProgressBar.offsetWidth;
  toastProgressBar.style.animation = "";

  signupToast.style.display = "flex";
  void signupToast.offsetWidth;
  signupToast.classList.add("show");

  toastTimer = setTimeout(hideToast, TOAST_DURATION);
}

signupToast.querySelector(".toast-close").addEventListener("click", hideToast);

function getValidSession() {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");
  if (!token || !role) return null;

  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64 + "=".repeat((4 - base64.length % 4) % 4)));
    if (!payload || typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) {
      throw new Error("expired");
    }
    return { token, role };
  } catch (error) {
    // Stale or malformed token — clear it so we don't bounce back to the dashboard
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    return null;
  }
}

const existingSession = getValidSession();

if(existingSession) {
  const launchScreen = document.getElementById("launch-screen");
  if (launchScreen) launchScreen.classList.remove("is-hidden");

    // Redirect based on role
    if (existingSession.role === "manager") {
        window.location.replace("/manager");
    } else {
        window.location.replace("/customer");
    }
}

const signupBtn = document.querySelector(".submit");

function setSignupLoading(isLoading) {
  signupBtn.classList.toggle("is-loading", isLoading);
  signupBtn.disabled = isLoading;
  signupBtn.setAttribute("aria-busy", String(isLoading));

  if (isLoading) {
    signupBtn.innerHTML = '<span class="sp" aria-hidden="true"></span><span>Signing up...</span>';
  } else {
    signupBtn.textContent = "Sign Up";
  }
}

document.querySelector(".submit").addEventListener("click", async function(e) {
  e.preventDefault();

  let signEmail = email.value.trim().toLowerCase();
  let signPass = password.value.trim();

  if (email.value.trim() === "") {
    showToast("Email cannot be empty", "warning");
    email.focus();
    return;
  } else if (!isValidEmail(signEmail)) {
    showToast("Please enter a valid email address", "warning");
    email.focus();
    return;
  } else if(password.value === "") {
    showToast("Password cannot be empty", "warning");
    password.focus();
    return;
  } else if(!isStrongPassword(signPass)) {
    showToast("Password is too weak. Use at least 8 characters with uppercase, lowercase, number, and symbol.", "warning");
    password.focus();
    return;
  } else if(rePass.value === ""){
    showToast("Please re-enter your password", "warning");
    rePass.focus();
    return;
  } else if(password.value !== rePass.value) {
    showToast("Passwords do not match", "warning");
    rePass.focus();
    return;
  }

  setSignupLoading(true);

  try {
    const res = await fetch("/project/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: signEmail, password: signPass })
    });

    const data = await res.json();

    if(!res.ok) {
      throw new Error(data.message || "Signup failed");
    }

    showToast("Account created! Redirecting to log in...", "success");

    setTimeout(() => {
      window.location.replace("/");
    }, 2200);
  } catch (error) {
    setSignupLoading(false);
    showToast(error.message || "Signup failed", "error");
  }
});

function openModal(modalElement) {
  modalWrapper.style.display = "flex";
  void modalWrapper.offsetWidth; // force reflow
  modalWrapper.classList.add("active");

  modalElement.style.display = "flex";
  void modalElement.offsetWidth;
  modalElement.classList.add("active");
};

function closeModal(modalElement) {
  modalWrapper.classList.remove("active");
  modalElement.classList.remove("active");

  setTimeout(() => {
      modalWrapper.style.display = "none";
      modalElement.style.display = "none";
  }, 300);
}
