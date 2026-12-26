// ===== Sample Credentials Modal =====
const wrapperModalCredentials = document.getElementById("wrapper-modal-credentials");
const credentialsFab = document.getElementById("credentials-fab");

function openCredentials() {
  wrapperModalCredentials.style.display = "flex";
  credentialsFab.setAttribute("aria-expanded", "true");
}

function closeCredentials() {
  wrapperModalCredentials.style.display = "none";
  credentialsFab.setAttribute("aria-expanded", "false");
}

document.querySelectorAll(".credentials-close, .got-it-btn").forEach(btn => {
  btn.addEventListener("click", closeCredentials);
});

wrapperModalCredentials.addEventListener("click", (e) => {
  if (e.target === wrapperModalCredentials) closeCredentials();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeCredentials();
});

credentialsFab.addEventListener("click", () => {
  if (wrapperModalCredentials.style.display === "flex") {
    closeCredentials();
  } else {
    openCredentials();
  }
});

document.querySelectorAll(".copy-btn").forEach(btn => {
  btn.addEventListener("click", async () => {
    const value = btn.dataset.copy;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }

      btn.textContent = "Copied";
      btn.classList.add("copied");
      setTimeout(() => {
        btn.textContent = "Copy";
        btn.classList.remove("copied");
      }, 1500);
    } catch (error) {
      console.error("Copy failed:", error);
    }
  });
});

// ===== Login Logic =====
let loginEmail = document.querySelector(".login-email");
let loginPass = document.querySelector(".login-password");

let errorDisplay = document.querySelector(".error-display");
let errorContent = document.createElement("p");
errorContent.className = "error-text";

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

function showLoginError(message) {
  errorDisplay.innerHTML = "";
  errorContent.textContent = message;
  errorDisplay.appendChild(errorContent);
}

// loading/Error states
let modalWrapper = document.querySelector(".modal-wrapper");

// loading modal (still used for the success/error popups)
let success = document.getElementById("success");
let errorDisp = document.getElementById("error");

const loginBtn = document.querySelector(".log-submit");

function setLoginLoading(isLoading) {
  loginBtn.classList.toggle("is-loading", isLoading);
  loginBtn.disabled = isLoading;
  loginBtn.setAttribute("aria-busy", String(isLoading));

  if (isLoading) {
    loginBtn.innerHTML = '<span class="sp" aria-hidden="true"></span><span>Logging in...</span>';
  } else {
    loginBtn.textContent = "Login";
  }
}

function showLaunch() {
  const launchScreen = document.getElementById("launch-screen");
  if (launchScreen) launchScreen.classList.remove("is-hidden");
}

// auto logs if token exist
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

if (existingSession) {
  showLaunch();
  if (existingSession.role === "manager") {
    window.location.replace("/manager");
  } else {
    window.location.replace("/customer");
  }
}

// Carry a typed email over to the forgot-password page
document.querySelector(".forgot-link").addEventListener("click", (e) => {
  const typedEmail = loginEmail.value.trim();
  if (typedEmail) {
    e.preventDefault();
    window.location.href = `forgot-password.html?email=${encodeURIComponent(typedEmail)}`;
  }
});

// login process
document.querySelector(".log-submit").addEventListener("click", async function (e) {
  e.preventDefault();

  let logEmail = loginEmail.value.trim().toLowerCase();
  let logPass = loginPass.value.trim();

  errorDisplay.innerHTML = "";

  if (!logEmail) {
    showLoginError("Please enter your email address.");
    loginEmail.focus();
    return;
  }

  if (!isValidEmail(logEmail)) {
    showLoginError("Please enter a valid email address.");
    loginEmail.focus();
    return;
  }

  if (!logPass) {
    showLoginError("Please enter your password.");
    loginPass.focus();
    return;
  }

  setLoginLoading(true);

  try {
    const res = await fetch("/project/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: logEmail,
        password: logPass
      })
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.message || "Something went wrong");
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("role", data.user.role);

    welcomeModal(logEmail);

    // role-based redirect
    setTimeout(() => {
      if (data.user.role === "manager") {
        window.location.replace("/manager");
      } else {
        window.location.replace("/customer");
      }
    }, 2000);
  } catch (error) {
    setLoginLoading(false);
    showLoginError(error.message);
  }
});

[loginEmail, loginPass].forEach(input => {
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      document.querySelector(".log-submit").click();
    }
  });
});

function state(modalElement) {
  modalWrapper.style.display = "flex";
  void modalWrapper.offsetWidth;
  modalWrapper.classList.add("active");

  modalElement.style.display = "flex";
  void modalElement.offsetWidth;
  modalElement.classList.add("active");
}

function close(modalElement) {
  modalWrapper.classList.remove("active");
  modalElement.classList.remove("active");

  setTimeout(() => {
    modalWrapper.style.display = "none";
    modalElement.style.display = "none";
  }, 300);
}

let welcomeTimer = null;

function welcomeModal(user, headingText = "Welcome back") {
  modalWrapper.style.display = "none";

  let popup = document.getElementById("welcome-popup");
  let heading = document.getElementById("welcome-heading");
  let subtitle = document.getElementById("welcome-subtitle");
  let progressBar = popup.querySelector(".welcome-progress-bar");

  heading.textContent = headingText;
  subtitle.textContent = user;

  // Reset the toast + progress animation so it replays cleanly
  popup.classList.remove("hide", "show");
  progressBar.style.animation = "none";
  void progressBar.offsetWidth;
  progressBar.style.animation = "";

  popup.style.display = "flex";
  void popup.offsetWidth;
  popup.classList.add("show");

  clearTimeout(welcomeTimer);
  welcomeTimer = setTimeout(() => {
    popup.classList.remove("show");
    popup.classList.add("hide");
    welcomeTimer = setTimeout(() => {
      popup.style.display = "none";
      popup.classList.remove("hide");
    }, 450);
  }, 2000);
}

document.querySelector(".welcome-close").addEventListener("click", () => {
  clearTimeout(welcomeTimer);
  let popup = document.getElementById("welcome-popup");
  popup.classList.remove("show");
  popup.classList.add("hide");
  setTimeout(() => {
    popup.style.display = "none";
    popup.classList.remove("hide");
  }, 450);
});

document.querySelectorAll(".ok-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    close(success);
    close(errorDisp);
  });
});

// Password was just reset — greet the user with a confirmation toast
const loginParams = new URLSearchParams(window.location.search);
if (loginParams.get("reset") === "success") {
  history.replaceState(null, "", window.location.pathname);
  welcomeModal("You can now log in with your new password.", "Password updated");
}

// Sent back here after the session expired on a dashboard
if (loginParams.get("expired") === "1") {
  history.replaceState(null, "", window.location.pathname);
  showLoginError("Your session has expired. Please log in again.");
}
