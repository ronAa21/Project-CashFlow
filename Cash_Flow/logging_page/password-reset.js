// Shared logic for the forgot-password flow pages
(function () {
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function normalizeEmail(value) {
    return (value || "").trim().toLowerCase();
  }

  function isValidEmail(email) {
    if (typeof email !== "string" || email.length === 0 || email.length > 254) return false;
    if (!EMAIL_PATTERN.test(email)) return false;

    const [local, domain] = email.split("@");
    if (!local || !domain) return false;
    if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
    if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;

    return true;
  }

  function formatCountdown(totalSeconds) {
    const safe = Math.max(0, Math.ceil(totalSeconds));
    const minutes = Math.floor(safe / 60);
    const seconds = safe % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  // ===== Forgot password page =====
  const forgotForm = document.getElementById("forgot-form");

  if (forgotForm) {
    const emailInput = document.getElementById("forgot-email");
    const errorBox = document.getElementById("forgot-error");
    const submitBtn = document.getElementById("send-reset-btn");

    const params = new URLSearchParams(window.location.search);
    const prefilled = params.get("email") || sessionStorage.getItem("resetEmail") || "";
    if (prefilled && !emailInput.value) emailInput.value = prefilled;

    forgotForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBox.textContent = "";

      const email = normalizeEmail(emailInput.value);

      if (!email) {
        errorBox.textContent = "Please enter your email address.";
        emailInput.focus();
        return;
      }

      if (!isValidEmail(email)) {
        errorBox.textContent = "Please enter a valid email address.";
        emailInput.focus();
        return;
      }

      const originalLabel = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.classList.add("is-loading");
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.innerHTML = '<span class="sp" aria-hidden="true"></span><span>Sending...</span>';

      try {
        const res = await fetch("/project/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (res.status === 429 && data.retryAfter) {
            sessionStorage.setItem("resetEmail", email);
            sessionStorage.setItem("resetResendAt", String(Date.now() + Number(data.retryAfter) * 1000));
            window.location.href = "check-email.html";
            return;
          }
          throw new Error(data.message || "Something went wrong. Please try again.");
        }

        sessionStorage.setItem("resetEmail", data.email || email);
        sessionStorage.setItem("resetResendAt", String(Date.now() + (Number(data.resendInSeconds) || 45) * 1000));
        window.location.href = "check-email.html";
      } catch (error) {
        errorBox.textContent = error.message || "Something went wrong. Please try again.";
        submitBtn.disabled = false;
        submitBtn.classList.remove("is-loading");
        submitBtn.removeAttribute("aria-busy");
        submitBtn.innerHTML = originalLabel;
      }
    });
  }

  // ===== Check your email page =====
  const resendBtn = document.getElementById("resend-btn");

  if (resendBtn) {
    const email = sessionStorage.getItem("resetEmail") || new URLSearchParams(window.location.search).get("email") || "";
    const emailEl = document.getElementById("reset-email");
    const statusEl = document.getElementById("resend-status");

    if (!email) {
      window.location.replace("forgot-password.html");
      return;
    }

    emailEl.textContent = email;

    let resendAt = Number(sessionStorage.getItem("resetResendAt")) || (Date.now() + 45000);
    sessionStorage.setItem("resetResendAt", String(resendAt));
    let timerId = null;

    function renderCountdown() {
      const remaining = Math.ceil((resendAt - Date.now()) / 1000);

      if (remaining > 0) {
        resendBtn.disabled = true;
        resendBtn.textContent = `resend in ${formatCountdown(remaining)}`;
        timerId = setTimeout(renderCountdown, 250);
      } else {
        resendBtn.disabled = false;
        resendBtn.textContent = "resend";
        clearTimeout(timerId);
      }
    }

    renderCountdown();

    resendBtn.addEventListener("click", async () => {
      if (resendBtn.disabled) return;

      statusEl.textContent = "";
      statusEl.classList.remove("error");
      resendBtn.disabled = true;
      resendBtn.textContent = "sending...";

      try {
        const res = await fetch("/project/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (res.status === 429 && data.retryAfter) {
            resendAt = Date.now() + Number(data.retryAfter) * 1000;
            sessionStorage.setItem("resetResendAt", String(resendAt));
            renderCountdown();
            return;
          }
          throw new Error(data.message || "Could not resend the link. Please try again.");
        }

        resendAt = Date.now() + (Number(data.resendInSeconds) || 45) * 1000;
        sessionStorage.setItem("resetResendAt", String(resendAt));
        renderCountdown();
        statusEl.textContent = "A new reset link was sent to your email.";
      } catch (error) {
        statusEl.textContent = error.message || "Could not resend the link. Please try again.";
        statusEl.classList.add("error");
        resendBtn.disabled = false;
        resendBtn.textContent = "resend";
      }
    });
  }

  // ===== Reset password page =====
  const resetForm = document.getElementById("reset-form");

  if (resetForm) {
    const token = new URLSearchParams(window.location.search).get("token") || "";
    const panel = document.getElementById("reset-panel");
    const invalidPanel = document.getElementById("reset-invalid");
    const invalidMessage = document.getElementById("reset-invalid-message");
    const successPanel = document.getElementById("reset-success");
    const newPassword = document.getElementById("new-password");
    const confirmPassword = document.getElementById("confirm-password");
    const errorBox = document.getElementById("reset-error");
    const submitBtn = document.getElementById("reset-btn");
    const rules = {
      length: (value) => value.length >= 8,
      number: (value) => /\d/.test(value),
      uppercase: (value) => /[A-Z]/.test(value)
    };

    function showInvalid(message) {
      panel.hidden = true;
      panel.style.display = "none";
      successPanel.hidden = true;
      invalidPanel.hidden = false;
      if (message) invalidMessage.textContent = message;
    }

    function updateRules() {
      const value = newPassword.value;

      document.querySelectorAll("#password-rules .rule").forEach((item) => {
        const check = rules[item.dataset.rule];
        item.classList.toggle("valid", Boolean(check && check(value)));
      });
    }

    newPassword.addEventListener("input", () => {
      errorBox.textContent = "";
      updateRules();
    });

    confirmPassword.addEventListener("input", () => {
      errorBox.textContent = "";
    });

    if (!token) {
      showInvalid("This reset link is invalid. Please request a new one.");
      return;
    }

    // Verify the link before allowing a password change
    fetch(`/project/reset-password/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.valid) {
          showInvalid(data.message || "This reset link is invalid or has expired. Please request a new one.");
          return;
        }
        submitBtn.disabled = false;
      })
      .catch(() => {
        showInvalid("We couldn't verify this reset link. Please try again.");
      });

    resetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBox.textContent = "";

      const value = newPassword.value;
      const confirmValue = confirmPassword.value;

      if (!rules.length(value) || !rules.number(value) || !rules.uppercase(value)) {
        errorBox.textContent = "Password must be at least 8 characters and include one number and one uppercase letter.";
        newPassword.focus();
        return;
      }

      if (!confirmValue) {
        errorBox.textContent = "Please confirm your new password.";
        confirmPassword.focus();
        return;
      }

      if (value !== confirmValue) {
        errorBox.textContent = "Passwords do not match.";
        confirmPassword.focus();
        return;
      }

      const originalLabel = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.classList.add("is-loading");
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.innerHTML = '<span class="sp" aria-hidden="true"></span><span>Resetting...</span>';

      try {
        const res = await fetch("/project/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, password: value, confirmPassword: confirmValue })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || "Something went wrong. Please try again.");
        }

        panel.hidden = true;
        panel.style.display = "none";
        invalidPanel.hidden = true;
        successPanel.hidden = false;

        setTimeout(() => {
          window.location.replace("index.html?reset=success");
        }, 2200);
      } catch (error) {
        errorBox.textContent = error.message || "Something went wrong. Please try again.";
        submitBtn.disabled = false;
        submitBtn.classList.remove("is-loading");
        submitBtn.removeAttribute("aria-busy");
        submitBtn.innerHTML = originalLabel;
      }
    });
  }
})();
