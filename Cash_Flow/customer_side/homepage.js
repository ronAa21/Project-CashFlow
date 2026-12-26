  // 1. FORCE RE-CHECK ON PAGE SHOW (Handles "Forward" button from Login)
  window.addEventListener("pageshow", function(event) {
      if (event.persisted || (window.performance && window.performance.navigation.type === 2)) {
          window.location.reload();
      }
  });


  // Retrieve token
  const token = localStorage.getItem("token");

  // Clear the stale session and go back to the login page once (prevents a redirect loop)
  let sessionExpiredHandled = false;
  function handleSessionExpired() {
    if (sessionExpiredHandled) return;
    sessionExpiredHandled = true;
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    window.location.replace("/?expired=1");
  }
  
  // toast notification
  const customerToast = document.getElementById("customer-toast");
  const toastIcon = customerToast.querySelector(".toast-icon");
  const toastTitle = customerToast.querySelector(".toast-title");
  const toastSubtitle = customerToast.querySelector(".toast-subtitle");
  const toastProgressBar = customerToast.querySelector(".toast-progress-bar");
  let toastTimer = null;
  let toastHideTimer = null;

  const TOAST_ICONS = {
    success: '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warning: '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 3v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="12.2" r="1.2" fill="currentColor"/></svg>',
    error: '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  const TOAST_TITLES = { success: "Success", warning: "Warning", error: "Error" };
  const TOAST_DURATION = 3000;

  function hideToast() {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    customerToast.classList.remove("show");
    customerToast.classList.add("hide");
    toastHideTimer = setTimeout(() => {
      customerToast.style.display = "none";
      customerToast.classList.remove("hide");
    }, 450);
  }

  customerToast.querySelector(".toast-close").addEventListener("click", hideToast);

  // switching between progress, chat & community tabs
  const progressTab = document.querySelector(".progress-page");
  const progressPanel = document.getElementById("progress-tab");

  const chatTab = document.querySelector(".chat-page");
  const chatPanel = document.getElementById("chat-tab");

  const communityTab = document.querySelector(".community-page");
  const communityPanel = document.getElementById("community-tab");

  const socket = io();
  let myCustomerId = null;

  socket.on("connect", () => {
    if (myCustomerId) socket.emit("join_room", myCustomerId);
  });

  // Leave the socket immediately when the page is hidden in the back/forward cache,
  // otherwise the manager keeps seeing the customer as "Active now".
  window.addEventListener("pagehide", () => {
    if (socket.connected) socket.disconnect();
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !socket.connected) {
      socket.connect();
      if (myCustomerId) socket.emit("join_room", myCustomerId);
    }
  });

  initCustomer();

  function showCustomerTab(tab) {
    [progressTab, chatTab, communityTab].forEach(btn => btn.classList.remove("active-tab"));
    [progressPanel, chatPanel, communityPanel].forEach(panel => panel.style.display = "none");

    if (tab === "progress") {
      progressTab.classList.add("active-tab");
      progressPanel.style.display = "flex";
    } else if (tab === "chat") {
      chatTab.classList.add("active-tab");
      chatPanel.style.display = "flex";
      clearCustomerUnread();
      const chatMessages = document.querySelector(".chat-messages");
      if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
    } else if (tab === "community") {
      communityTab.classList.add("active-tab");
      communityPanel.style.display = "flex";
      loadFeed();
    }
  }

  progressTab.addEventListener("click", () => showCustomerTab("progress"));
  chatTab.addEventListener("click", () => showCustomerTab("chat"));
  communityTab.addEventListener("click", () => showCustomerTab("community"));

  let customerLoading = document.getElementById("customer-loading");

  // Launch screen stays up briefly, then fades to the skeleton if orders are still loading
  const launchScreen = document.getElementById("launch-screen");
  const LAUNCH_MIN_MS = 600;
  const launchStart = performance.now();
  let launchDismissed = false;
  let initialLoadSettled = false;

  function dismissLaunch() {
    if (launchDismissed || !launchScreen) return;
    launchDismissed = true;
    launchScreen.classList.add("is-hidden");
    setTimeout(() => launchScreen.remove(), 400);
  }

  function finishInitialLoad() {
    if (initialLoadSettled) return;
    initialLoadSettled = true;
    clearTimeout(launchRevealTimer);
    const wait = Math.max(0, LAUNCH_MIN_MS - (performance.now() - launchStart));
    setTimeout(dismissLaunch, wait);
  }

  const launchRevealTimer = setTimeout(dismissLaunch, LAUNCH_MIN_MS + 150);

  // Order progress steps shown on the customer side
  const STEP_LABELS = ["Measuring", "Cutting", "Sewing", "Finishing", "Ready"];
  const STATUS_STEP_INDEX = { pending: 0, measuring: 0, sewing: 2, ready: 4, released: 4 };

  function formatOrderName(name) {
    const clean = (name || "").replace(/_/g, " ").trim();
    if (!clean) return "Order";
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }

  function renderOrderCard(order) {
    const card = document.createElement("div");
    card.className = "customer-name-order";

    const statusIndex = STATUS_STEP_INDEX[order.status] ?? 0;
    const isComplete = order.status === "released";
    const nextLabel = STEP_LABELS[statusIndex + 1];

    const header = document.createElement("div");
    header.className = "order-card-header";

    const title = document.createElement("h3");
    title.className = "order-title";
    title.textContent = formatOrderName(order.order_name || order.order_type);

    const stepText = document.createElement("p");
    stepText.className = "order-step-text";
    stepText.textContent = isComplete
      ? `Step ${statusIndex + 1} of 5 · Completed`
      : nextLabel
        ? `Step ${statusIndex + 1} of 5 · Next: ${nextLabel}`
        : `Step ${statusIndex + 1} of 5 · Final step`;

    const badge = document.createElement("span");
    badge.className = "order-badge";
    badge.textContent = order.status;

    header.append(title, stepText, badge);

    const steps = document.createElement("div");
    steps.className = "order-steps";

    STEP_LABELS.forEach((label, index) => {
      const step = document.createElement("div");
      step.className = "order-step";
      if (index < statusIndex || (isComplete && index === statusIndex)) {
        step.classList.add("completed");
      } else if (index === statusIndex) {
        step.classList.add("current");
      }

      const bar = document.createElement("span");
      bar.className = "step-bar";

      const labelEl = document.createElement("span");
      labelEl.className = "step-label";
      labelEl.textContent = label;

      step.append(bar, labelEl);
      steps.appendChild(step);
    });

    card.append(header, steps);
    return card;
  }

  customerLoading.style.display = "flex";

  fetch("/project/vieworders", {
    headers: {
      Authorization: `Bearer ${token}`
    }
  })
    .then(res => {
      if(res.status === 401) {
        finishInitialLoad();
        handleSessionExpired();
        return null;
      }
      return res.json();
    })
      .then(myOrders => {
        if (!myOrders) return;

        customerLoading.style.display = "none";
        finishInitialLoad();

        const ordersList = document.querySelector(".orders-list");
        const ordersCount = document.getElementById("orders-count");

        if (Array.isArray(myOrders)) {
          const activeCount = myOrders.filter(o => o.status !== "released").length;
          if (ordersCount) {
            ordersCount.textContent = `${activeCount} active order${activeCount === 1 ? "" : "s"}`;
          }

          // displays the customer orders
          myOrders.forEach(order => {
            const customerDetails = renderOrderCard(order);
            ordersList.appendChild(customerDetails);
            modalPopup(customerDetails, order);
          });
        }

      })
      .catch(error => {
          customerLoading.style.display = "none";
          finishInitialLoad();
          let errorTxt = document.querySelector(".error-txt");
          if(errorTxt) {
            errorTxt.style.display = "block";
          };
      })

document.querySelector(".log-out").addEventListener("click", function() {
  setDrawer(false);
  let logoutModal = document.getElementById("logout-overlay");

  logoutModal.style.display = "flex";

  exit(logoutModal);
})

document.querySelector(".change-password-link").addEventListener("click", function(e) {
  e.preventDefault();
  setDrawer(false);
  let changeModal = document.getElementById("change-overlay");

  changeModal.style.display = "flex";

  changed(changeModal);

})

document.querySelector(".feedback-link").addEventListener("click", function(e) {
  e.preventDefault();
  setDrawer(false);
})

// Account drawer
const accountDrawer = document.getElementById("account-drawer");
const drawerOverlay = document.getElementById("drawer-overlay");
const menuToggles = document.querySelectorAll(".menu-toggle, .profile-btn");

function setDrawer(open) {
  accountDrawer.classList.toggle("open", open);
  drawerOverlay.classList.toggle("show", open);
  menuToggles.forEach(btn => btn.setAttribute("aria-expanded", String(open)));
}

menuToggles.forEach(btn => {
  btn.addEventListener("click", () => {
    setDrawer(!accountDrawer.classList.contains("open"));
  });
});

drawerOverlay.addEventListener("click", () => setDrawer(false));

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    setDrawer(false);
    closeNotifPanel();
    closePostModal();
    hideMessagePopup();
  }
});

// replace the textContent with parameter values
const GARMENT_ICONS = {
  pants: '<svg viewBox="0 0 100 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M24 8h52l8 134H58l-8-92-8 92H16Z" fill="#d4d4d4"/></svg>',
  short_sleeve: '<svg viewBox="0 0 100 180" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M38 34 14 48 6 86l16 6 6-28v86h44V64l6 28 16-6-8-38-24-14c-4 12-20 12-24 0Z" fill="#d4d4d4"/></svg>',
  long_sleeve: '<svg viewBox="0 0 100 180" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M38 30 12 44 2 126l16 4 10-70v96h44V60l10 70 16-4-10-82-24-14c-4 12-20 12-24 0Z" fill="#d4d4d4"/></svg>'
};

let orderModalRequest = 0;

function formatOrderDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date)) return String(value);
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
}

function renderOrderMedia(order) {
  const side = document.getElementById("order-photo");
  side.innerHTML = "";

  if (order.photo_path) {
    const img = document.createElement("img");
    img.src = order.photo_path;
    img.alt = `${formatOrderName(order.order_name || order.order_type)} garment`;
    side.appendChild(img);
    return;
  }

  const normalized = (order.order_name || order.order_type || "").toLowerCase().trim().replace(/ /g, "_");
  const placeholder = document.createElement("div");
  placeholder.className = "garment-placeholder";
  placeholder.innerHTML = GARMENT_ICONS[normalized] || GARMENT_ICONS.pants;
  side.appendChild(placeholder);
}

function modalPopup(container, orders) {
  // customer order modal
  let customerModal = document.getElementById("order-modal");

  container.addEventListener("click", function() {
    customerModal.style.display = "flex";
    const requestId = ++orderModalRequest;

    // modal top-left
    let leftInfo = document.querySelector(".left-info");
    leftInfo.innerHTML = "";

    let customerName = document.createElement("h2");
    customerName.className = "customer-name";
    customerName.textContent = `${orders.full_name}`;

    let customerContact = document.createElement("p");
    customerContact.className = "customer-number";
    customerContact.textContent = `${orders.phone_number}`;

    leftInfo.appendChild(customerName);
    leftInfo.appendChild(customerContact);

    // modal top-right
    let rightInfo = document.querySelector(".right-info");
    rightInfo.innerHTML = "";

    let orderedIn = document.createElement("h2");
    orderedIn.className = "date-ordered";
    orderedIn.textContent = "Ordered In";

    let date = document.createElement("p");
    date.className = "date";
    date.textContent = formatOrderDate(orders.created_at);

    rightInfo.appendChild(orderedIn);
    rightInfo.appendChild(date);

    // modal middle content
    let setWrapper = document.querySelector(".set-wrapper");
    setWrapper.innerHTML = "";

    let orderLabel = document.createElement("h2");
    orderLabel.className = "order-label";
    orderLabel.textContent = `${orders.sets} Set`;
    setWrapper.append(orderLabel);

    renderOrderMedia(orders);

    let dropdown = document.querySelector(".order-type");
    const normalizedType = (orders.order_name || orders.order_type || "").toLowerCase().trim().replace(/ /g, "_");
    if (GARMENT_ICONS[normalizedType]) {
      dropdown.value = normalizedType;
    }

    document.getElementById("requests").value = orders.remarks || "";

    // clear previous measurements while the new ones load
    document.querySelector(".grid-box-one").innerHTML = "";
    document.querySelector(".grid-box-two").innerHTML = "";

    fetch(`/project/orders/${orders.order_id}/measurements`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then(res => {
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        return res.json();
      })
      .then(measurements => {
        if (requestId !== orderModalRequest) return;
        if (!measurements || Object.keys(measurements).length === 0) return;
        renderMeasurements(measurements);
      })
      .catch(error => {
        console.error("Error fetching measurements:", error);
      });
  });
}

document.querySelector(".submit-save").addEventListener("click", function() {
  document.getElementById("order-modal").style.display = "none";
});

document.getElementById("order-modal").addEventListener("click", function(e) {
  if (e.target === this) this.style.display = "none";
});

function renderMeasurements(measurements) {
  let gridOne = document.querySelector(".grid-box-one");
  let gridTwo = document.querySelector(".grid-box-two");

  gridOne.innerHTML = "";
  gridTwo.innerHTML = "";

  const { id, order_id, created_at, updated_at, type, ...measurementFields } = measurements;

  const entries = Object.entries(measurementFields).filter(([, value]) => value !== null && value !== "");

  entries.forEach(([key, value], index) => {
    const formattedKey = key.split('_').map(word =>
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
    const measurementElement = document.createElement('div');
    measurementElement.className = 'measurement-item';
    measurementElement.innerHTML = `
      <span class="measurement-label">${formattedKey}</span>
      <span class="measurement-value">${value}</span>
    `;
    if (index % 2 === 0) {
      gridOne.appendChild(measurementElement);
    } else {
      gridTwo.appendChild(measurementElement);
    }
  });
}


function changed(passChange) {
  let pass = document.getElementById("new-pass");
  let confPass = document.getElementById("confirm-pass-input");

  document.querySelector(".low-section").addEventListener("click", function() {
    const action = event.target.id;

    if(action === "cancel-pass") {
      passChange.style.display = "none"
    } else if (action === "confirm-pass") {
      try {
         console.log("New pass", pass.value)
         console.log("Confirm pass",confPass.value)

        if(pass.value === "" || confPass.value === "" || pass.value !== confPass.value) {
          slidingDisplay("Password does not match", 'error');
          throw new Error("password does not match");
        } 

        fetch(`/project/changepass`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            changePass: pass.value
          })
        })
        .then(res => res.json())
        .then(data => {
          slidingDisplay("Changed Successfully", 'success');
        });
        
      }catch (error) {
        console.error("Error ", error);
      } finally {
        passChange.style.display = "none"
      }
    }
  })
}

function exit(logModal) {
  let cancel = document.getElementById("cancel");
  let logout = document.getElementById("logout");

  document.querySelector(".logout-modal").addEventListener("click", function(e) {
    const action = event.target.id;

    if(action === "cancel") {
      logModal.style.display = "none"
    } else if (action === "logout") {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      window.location.replace("/");
    }
  })
}

// ==== CHAT PANEL ====
let managerPresence = { online: false, last_seen: null };
let customerUnreadCount = 0;
let customerTypingActive = false;
let customerTypingTimer = null;
let customerTypingHideTimer = null;
let lastCustomerRenderedDay = null;

function shortAgo(value) {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

function updateSupportPresence() {
  const el = document.getElementById("support-presence");
  const dot = document.getElementById("support-presence-dot");
  if (!el) return;

  if (managerPresence.online) {
    el.textContent = "Active now";
    el.classList.add("online");
    if (dot) dot.hidden = false;
  } else if (managerPresence.last_seen) {
    el.textContent = `Active ${shortAgo(managerPresence.last_seen)}`;
    el.classList.remove("online");
    if (dot) dot.hidden = true;
  } else {
    el.textContent = "Offline";
    el.classList.remove("online");
    if (dot) dot.hidden = true;
  }
}

function updateCustomerChatBadge() {
  const badge = document.getElementById("customer-chat-badge");
  if (!badge) return;
  badge.textContent = customerUnreadCount > 99 ? "99+" : String(customerUnreadCount);
  badge.hidden = customerUnreadCount === 0;
}

function clearCustomerUnread() {
  if (customerUnreadCount === 0) return;
  customerUnreadCount = 0;
  updateCustomerChatBadge();
}

function emitCustomerTyping(isTyping) {
  if (!myCustomerId) return;
  if (customerTypingActive === isTyping) return;
  customerTypingActive = isTyping;
  socket.emit("typing", {
    customerId: myCustomerId,
    sender: "customer",
    isTyping
  });
}

function stopCustomerTyping() {
  clearTimeout(customerTypingTimer);
  customerTypingTimer = null;
  emitCustomerTyping(false);
}

function setCustomerTypingIndicator(show) {
  const chatMessages = document.querySelector(".chat-messages");
  if (!chatMessages) return;

  clearTimeout(customerTypingHideTimer);
  const existing = document.getElementById("customer-typing-indicator");

  if (!show) {
    if (existing) existing.remove();
    return;
  }

  if (!existing) {
    const row = document.createElement("div");
    row.className = "typing-row";
    row.id = "customer-typing-indicator";

    const avatar = document.createElement("div");
    avatar.className = "chat-avatar-sm";
    avatar.textContent = "TS";

    const bubble = document.createElement("div");
    bubble.className = "typing-bubble";
    bubble.innerHTML = "<span></span><span></span><span></span>";

    row.append(avatar, bubble);
    chatMessages.appendChild(row);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  customerTypingHideTimer = setTimeout(() => setCustomerTypingIndicator(false), 4000);
}

function customerDayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function customerDayLabel(date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (customerDayKey(date) === customerDayKey(today)) return "Today";
  if (customerDayKey(date) === customerDayKey(yesterday)) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function appendCustomerDaySeparator(container, date) {
  const key = customerDayKey(date);
  if (lastCustomerRenderedDay === key) return;
  lastCustomerRenderedDay = key;

  const sep = document.createElement("div");
  sep.className = "day-separator";
  sep.textContent = customerDayLabel(date);
  container.appendChild(sep);
}

socket.on("presence_update", (state) => {
  if (!state || !state.manager) return;
  managerPresence = state.manager;
  updateSupportPresence();
});

socket.on("typing", (data) => {
  if (!data || data.sender !== "manager") return;
  setCustomerTypingIndicator(Boolean(data.isTyping));
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && chatPanel.style.display === "flex") {
    clearCustomerUnread();
  }
  // Keep the feed and the Announcements counter fresh when coming back to the tab
  if (document.visibilityState === "visible" && communityPanel.style.display === "flex") {
    loadFeed();
  }
});

updateSupportPresence();
setInterval(updateSupportPresence, 30000);

async function initCustomer() {
  try {
    const response = await fetch("/project/current-user", {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (response.status === 401) {
      handleSessionExpired();
      return;
    }

    const data = await response.json();
    myCustomerId = data.id;

    const sidebarEmail = document.getElementById("sidebar-email");
    if (sidebarEmail && data.email) {
      sidebarEmail.textContent = data.email;
    }

    console.log("Logged in as Customer: ", myCustomerId);

    socket.emit("join_room", myCustomerId);
    loadChatHistory()
  } catch (error) {
    console.error("Error initializing customer:", error);
  }
};

socket.on("receive_message", (data) => {
  let dateObj = data.created_at ? new Date(data.created_at) : new Date();
  renderMessage(data.message, data.sender, dateObj);

  // A message from the shop creates a notification on the server, so refresh the bell right away
  if (data.sender === "manager") {
    setCustomerTypingIndicator(false);

    const chatVisible = chatPanel.style.display === "flex" && document.visibilityState === "visible";
    if (!chatVisible) {
      customerUnreadCount++;
      updateCustomerChatBadge();
      showMessagePopup(data.message);
    }

    loadNotifications();
  }
});

const messenger = document.getElementById("messenger");
const sendBtn = document.getElementById("send-btn");

messenger.addEventListener("input", function() {
  if (this.value.trim() === "") {
    stopCustomerTyping();
    return;
  }

  emitCustomerTyping(true);
  clearTimeout(customerTypingTimer);
  customerTypingTimer = setTimeout(() => emitCustomerTyping(false), 1500);
});

function sendMessage() {
  let text = messenger.value.trim();

  if(text === "") return;

  stopCustomerTyping();

  fetch("/project/customer/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({message: text})
  })
    .then(res => {
      if(!res.ok) throw new Error("Failed to send message");

      socket.emit("send_message", {
        customerId: myCustomerId,
        message: text,
        sender: "customer",
        created_at: new Date().toISOString()
      });

      messenger.value = "";
    })
      .catch(err => console.log(err));
}

messenger.addEventListener("keydown", function(e) {
  if(e.key === "Enter" && !e.shiftKey && this.value.trim() !== "") {
    e.preventDefault();
    sendMessage();
  }
});

sendBtn.addEventListener("click", sendMessage);

// ===== New message popup =====
const messagePopup = document.getElementById("msg-popup");
const messagePopupCount = document.getElementById("msg-popup-count");
const messagePopupText = document.getElementById("msg-popup-text");
const messagePopupHead = document.getElementById("msg-popup-head");
const messagePopupClose = document.getElementById("msg-popup-close");
const messagePopupForm = document.getElementById("msg-popup-form");
const messagePopupInput = document.getElementById("msg-popup-input");
const messagePopupSend = document.getElementById("msg-popup-send");

const MSG_POPUP_DURATION = 9000;
let msgPopupCount = 0;
let msgPopupTimer = null;

function hideMessagePopup() {
  clearTimeout(msgPopupTimer);
  msgPopupTimer = null;
  msgPopupCount = 0;
  messagePopup.hidden = true;
  messagePopupInput.value = "";
}

function showMessagePopup(message) {
  msgPopupCount += 1;
  messagePopupCount.textContent = `${msgPopupCount} new message${msgPopupCount === 1 ? "" : "s"} · now`;
  messagePopupText.textContent = message;
  messagePopup.hidden = false;

  clearTimeout(msgPopupTimer);
  msgPopupTimer = setTimeout(hideMessagePopup, MSG_POPUP_DURATION);
}

function openChatFromPopup() {
  hideMessagePopup();
  showCustomerTab("chat");
}

messagePopupHead.addEventListener("click", openChatFromPopup);
messagePopupText.addEventListener("click", openChatFromPopup);
messagePopupClose.addEventListener("click", (e) => {
  e.stopPropagation();
  hideMessagePopup();
});

messagePopupForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const text = messagePopupInput.value.trim();
  if (!text) {
    messagePopupInput.focus();
    return;
  }

  messagePopupSend.disabled = true;

  try {
    const res = await fetch("/project/customer/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ message: text })
    });

    if (res.status === 401) {
      handleSessionExpired();
      return;
    }
    if (!res.ok) throw new Error("Failed to send message");

    socket.emit("send_message", {
      customerId: myCustomerId,
      message: text,
      sender: "customer",
      created_at: new Date().toISOString()
    });

    hideMessagePopup();
  } catch (error) {
    console.log(error);
    slidingDisplay("Couldn't send your reply. Please try again.", "error");
  } finally {
    messagePopupSend.disabled = false;
  }
});

function formatTime(now) {

  if(!(now instanceof Date)) now = new Date(now);
  if(isNaN(now)) now = new Date();

  let hrs = now.getHours();
  let mins = now.getMinutes();
  let ampm = hrs >= 12 ? "PM" : "AM";

  hrs = hrs % 12;
  hrs = hrs ? hrs : 12;

  mins = mins < 10 ? "0" + mins : mins;

  return `${hrs}:${mins} ${ampm}`;
};

function loadChatHistory() {
  fetch(`/project/customer/loadchats`, {
    headers: { Authorization: `Bearer ${token}` }
  })
    .then(res => res.json())
    .then(data => {
      const container = document.querySelector(".chat-messages");
      container.innerHTML = "";
      lastCustomerRenderedDay = null;

      let messages = Array.isArray(data) ? data : (data.data || []);  

      messages.forEach(msg => {
        let dateVal = msg.created_at ? new Date(msg.created_at) : new Date();
        renderMessage(msg.message, msg.sender, dateVal);
      });

      container.scrollTop = container.scrollHeight;
    });
}

function renderMessage(text, sender, date) {
    let chatMessages = document.querySelector(".chat-messages")
    const messageDate = date instanceof Date && !isNaN(date) ? date : new Date();

    appendCustomerDaySeparator(chatMessages, messageDate);

    let messageWrap = document.createElement("div");
    messageWrap.className = `message-wrap ${sender}`;

    let messageBubble = document.createElement("div");
    messageBubble.className = "message-bubble";

    messageBubble.textContent = text;
    messageBubble.title = formatTime(messageDate);

    messageWrap.append(messageBubble);
    chatMessages.appendChild(messageWrap);

    const typingRow = document.getElementById("customer-typing-indicator");
    if (typingRow) chatMessages.appendChild(typingRow);

    chatMessages.scrollTop = chatMessages.scrollHeight;
};

function slidingDisplay(content, status) {
  const type = ["success", "warning", "error"].includes(status) ? status : "warning";

  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);

  customerToast.classList.remove("hide", "show", "success", "warning", "error");
  customerToast.classList.add(type);

  toastIcon.innerHTML = TOAST_ICONS[type];
  toastTitle.textContent = TOAST_TITLES[type];
  toastSubtitle.textContent = content;

  // Reset the countdown bar so it replays cleanly
  toastProgressBar.style.animation = "none";
  void toastProgressBar.offsetWidth;
  toastProgressBar.style.animation = "";

  customerToast.style.display = "flex";
  void customerToast.offsetWidth;
  customerToast.classList.add("show");

  toastTimer = setTimeout(hideToast, TOAST_DURATION);
};

// ============================================================
// Notifications
// ============================================================
const NOTIF_ICONS = {
  chat: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.4 8.6 8.6 0 0 1-3.9-.9L3 21l1.9-5.6A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  megaphone: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14 8.5a5 5 0 0 1 0 7M17 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  checkCircle: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8 12.5l2.6 2.6L16 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

const CUSTOMER_NOTIF_ICON = { post: "megaphone", status: "checkCircle", message: "chat", support: "chat", order: "clock" };
const CUSTOMER_NOTIF_TAB = { community: "community", progress: "progress", chat: "chat" };

let notificationsCache = [];
let notifExpanded = false;

function timeAgo(value) {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date)) return "";
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function renderNotifications() {
  const list = document.getElementById("notif-list");
  const badge = document.getElementById("notif-badge");
  const unread = notificationsCache.filter(n => !Number(n.is_read)).length;

  badge.textContent = unread > 9 ? "9+" : String(unread);
  badge.hidden = unread === 0;

  list.innerHTML = "";

  if (notificationsCache.length === 0) {
    const empty = document.createElement("p");
    empty.className = "notif-empty";
    empty.textContent = "You're all caught up.";
    list.appendChild(empty);
    return;
  }

  const visible = notifExpanded ? notificationsCache : notificationsCache.slice(0, 6);

  visible.forEach(n => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "notif-item" + (Number(n.is_read) ? "" : " unread");

    const icon = document.createElement("span");
    icon.className = "notif-icon";
    icon.innerHTML = NOTIF_ICONS[CUSTOMER_NOTIF_ICON[n.type] || "chat"];

    const text = document.createElement("span");
    text.className = "notif-text";

    const title = document.createElement("span");
    title.className = "notif-title";
    title.textContent = n.title;

    const time = document.createElement("span");
    time.className = "notif-time";
    time.textContent = timeAgo(n.created_at);

    text.append(title, time);
    item.append(icon, text);

    if (!Number(n.is_read)) {
      const dot = document.createElement("span");
      dot.className = "notif-dot";
      item.appendChild(dot);
    }

    item.addEventListener("click", async () => {
      if (!Number(n.is_read)) {
        try {
          await fetch(`/project/notifications/${n.id}/read`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${token}` }
          });
          n.is_read = 1;
          renderNotifications();
        } catch (error) {
          console.log(error);
        }
      }

      closeNotifPanel();

      const tab = CUSTOMER_NOTIF_TAB[n.link_tab];
      if (tab) showCustomerTab(tab);
    });

    list.appendChild(item);
  });

  const viewAllBtn = document.getElementById("view-all-notifs");
  if (viewAllBtn) {
    viewAllBtn.textContent = notifExpanded ? "Show fewer" : "View all notifications";
  }
}

async function loadNotifications() {
  try {
    const res = await fetch("/project/notifications", {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      handleSessionExpired();
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    notificationsCache = Array.isArray(data) ? data : [];
    renderNotifications();
  } catch (error) {
    console.log("Notifications error", error);
  }
}

const notifBtn = document.getElementById("notif-btn");
const notifPanel = document.getElementById("notif-panel");

function openNotifPanel() {
  notifPanel.classList.add("open");
  notifBtn.setAttribute("aria-expanded", "true");
  loadNotifications();
}

function closeNotifPanel() {
  notifPanel.classList.remove("open");
  notifBtn.setAttribute("aria-expanded", "false");
}

notifBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (notifPanel.classList.contains("open")) closeNotifPanel();
  else openNotifPanel();
});

notifPanel.addEventListener("click", (e) => e.stopPropagation());

document.addEventListener("click", () => closeNotifPanel());

document.getElementById("mark-all-read").addEventListener("click", async () => {
  try {
    await fetch("/project/notifications/read-all", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` }
    });
    notificationsCache.forEach(n => { n.is_read = 1; });
    renderNotifications();
  } catch (error) {
    console.log(error);
  }
});

document.getElementById("view-all-notifs").addEventListener("click", () => {
  notifExpanded = !notifExpanded;
  renderNotifications();
});

loadNotifications();
setInterval(loadNotifications, 30000);

// ============================================================
// Community feed
// ============================================================
const POST_TYPE_LABELS = { announcement: "Announcement", new_design: "New design", promo: "Promo", tip: "Tip" };

let feedPosts = [];
let feedFilter = "for_you";
let openPostId = null;

const HEART_ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.9c0 5.6-7.5 10.2-7.5 10.2Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const MEGAPHONE_ICON = NOTIF_ICONS.megaphone;

function postTimestamp(post) {
  return timeAgo(post.published_at || post.created_at);
}

async function togglePostLike(post) {
  try {
    const res = await fetch(`/project/posts/${post.id}/like`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      handleSessionExpired();
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    post.liked = data.liked;
    post.likes = data.likes;
    renderFeed();
    if (openPostId === post.id) renderPostModal(post);
  } catch (error) {
    console.log(error);
  }
}

function createLikeButton(post) {
  const likeBtn = document.createElement("button");
  likeBtn.type = "button";
  likeBtn.className = "post-action" + (post.liked ? " liked" : "");
  likeBtn.setAttribute("aria-pressed", String(Boolean(post.liked)));
  likeBtn.innerHTML = HEART_ICON;
  const likeCount = document.createElement("span");
  likeCount.textContent = String(Number(post.likes || 0));
  likeBtn.appendChild(likeCount);
  likeBtn.addEventListener("click", () => togglePostLike(post));
  return likeBtn;
}

// Pinned posts get the dark featured card
function renderFeaturedPost(post) {
  const card = document.createElement("article");
  card.className = "post-card post-card-featured";

  const avatar = document.createElement("div");
  avatar.className = "post-featured-avatar";
  avatar.innerHTML = MEGAPHONE_ICON;

  const content = document.createElement("div");
  content.className = "post-featured-content";

  const eyebrow = document.createElement("div");
  eyebrow.className = "post-featured-eyebrow";

  const type = document.createElement("span");
  type.className = "post-featured-type";
  type.textContent = POST_TYPE_LABELS[post.post_type] || post.post_type;
  eyebrow.appendChild(type);

  if (Number(post.pinned)) {
    const pinned = document.createElement("span");
    pinned.className = "post-featured-pinned";
    pinned.textContent = "Pinned";
    eyebrow.appendChild(pinned);
  }

  const title = document.createElement("h3");
  title.className = "post-featured-title";
  title.textContent = post.title;

  const text = document.createElement("p");
  text.className = "post-featured-text";
  text.textContent = post.message;

  const footer = document.createElement("div");
  footer.className = "post-featured-footer";

  const meta = document.createElement("span");
  meta.className = "post-featured-meta";
  meta.textContent = `Thread Shop · ${postTimestamp(post)}`;

  const readMore = document.createElement("button");
  readMore.type = "button";
  readMore.className = "read-more-btn";
  readMore.textContent = "Read more";
  readMore.addEventListener("click", () => openPostModal(post));

  footer.append(meta, readMore);
  content.append(eyebrow, title, text, footer);
  card.append(avatar, content);

  return card;
}

function renderPostCard(post) {
  const card = document.createElement("article");
  card.className = "post-card";

  const body = document.createElement("div");
  body.className = "post-card-body";

  const head = document.createElement("div");
  head.className = "post-card-head";

  const shopInfo = document.createElement("div");
  shopInfo.className = "post-shop-info";

  const avatar = document.createElement("div");
  avatar.className = "post-avatar";
  avatar.innerHTML = "<span></span><span></span><span></span>";

  const shopText = document.createElement("div");
  const shopName = document.createElement("div");
  shopName.className = "post-shop";
  shopName.textContent = "Thread Shop";
  const meta = document.createElement("div");
  meta.className = "post-meta";
  meta.textContent = postTimestamp(post);
  shopText.append(shopName, meta);
  shopInfo.append(avatar, shopText);

  const typeBadge = document.createElement("span");
  typeBadge.className = `post-badge ${post.post_type}`;
  typeBadge.textContent = POST_TYPE_LABELS[post.post_type] || post.post_type;

  head.append(shopInfo, typeBadge);

  const title = document.createElement("h3");
  title.className = "post-card-title";
  title.textContent = post.title;

  const text = document.createElement("p");
  text.className = "post-card-text";
  text.textContent = post.message;

  body.append(head, title, text);
  card.appendChild(body);

  if (post.photo_path) {
    const img = document.createElement("img");
    img.className = "post-card-img";
    img.src = post.photo_path;
    img.alt = post.title;
    card.appendChild(img);
  }

  const footer = document.createElement("div");
  footer.className = "post-card-footer";
  footer.appendChild(createLikeButton(post));
  card.appendChild(footer);

  return card;
}

const REFRESH_ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M19.5 4.5V9H15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderFeedEnd() {
  const end = document.createElement("div");
  end.className = "feed-end";

  const icon = document.createElement("div");
  icon.className = "feed-end-icon";
  icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M5.5 12.5l4.3 4.3L18.5 8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const title = document.createElement("h3");
  title.className = "feed-end-title";
  title.textContent = "Oops, looks like you caught up";

  const refreshBtn = document.createElement("button");
  refreshBtn.type = "button";
  refreshBtn.className = "feed-end-refresh";
  refreshBtn.innerHTML = `${REFRESH_ICON}<span>Refresh</span>`;
  refreshBtn.addEventListener("click", async () => {
    if (refreshBtn.disabled) return;
    refreshBtn.disabled = true;
    refreshBtn.classList.add("is-loading");

    const previousCount = feedPosts.length;
    const refreshed = await loadFeed();

    if (!refreshed) {
      if (refreshBtn.isConnected) {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove("is-loading");
      }
      slidingDisplay("Couldn't refresh the feed. Please try again.", "error");
      return;
    }

    if (feedPosts.length > previousCount) {
      // New posts land at the top of the feed — take the user there
      window.scrollTo({ top: 0, behavior: "smooth" });
      slidingDisplay("Feed updated with new posts.", "success");
    } else {
      slidingDisplay("You're all caught up.", "success");
    }
  });

  end.append(icon, title, refreshBtn);
  return end;
}

function renderFeed() {
  const list = document.getElementById("feed-list");
  const countBadge = document.getElementById("announcement-count");
  const announcementCount = feedPosts.filter(p => p.post_type === "announcement").length;

  countBadge.textContent = String(announcementCount);
  countBadge.hidden = announcementCount === 0;

  list.innerHTML = "";

  const posts = feedFilter === "announcement"
    ? feedPosts.filter(p => p.post_type === "announcement")
    : feedPosts;

  if (posts.length === 0) {
    const empty = document.createElement("p");
    empty.className = "feed-empty";
    empty.textContent = "No posts here yet. Check back soon!";
    list.appendChild(empty);
    return;
  }

  posts.forEach(post => {
    list.appendChild(Number(post.pinned) ? renderFeaturedPost(post) : renderPostCard(post));
  });

  list.appendChild(renderFeedEnd());
}

function renderPostModal(post) {
  const badge = document.getElementById("post-modal-badge");
  badge.className = `post-badge ${post.post_type}`;
  badge.textContent = POST_TYPE_LABELS[post.post_type] || post.post_type;

  document.getElementById("post-modal-pinned").hidden = !Number(post.pinned);
  document.getElementById("post-modal-title").textContent = post.title;
  document.getElementById("post-modal-text").textContent = post.message;
  document.getElementById("post-modal-meta").textContent = `Thread Shop · ${postTimestamp(post)}`;

  const img = document.getElementById("post-modal-img");
  if (post.photo_path) {
    img.src = post.photo_path;
    img.alt = post.title;
    img.hidden = false;
  } else {
    img.removeAttribute("src");
    img.hidden = true;
  }

  const likeWrap = document.getElementById("post-modal-like-wrap");
  likeWrap.innerHTML = "";
  likeWrap.appendChild(createLikeButton(post));
}

function openPostModal(post) {
  openPostId = post.id;
  renderPostModal(post);
  document.getElementById("post-modal").style.display = "flex";
}

function closePostModal() {
  openPostId = null;
  document.getElementById("post-modal").style.display = "none";
}

document.getElementById("post-modal-close").addEventListener("click", closePostModal);

document.getElementById("post-modal").addEventListener("click", function(e) {
  if (e.target === this) closePostModal();
});

async function loadFeed() {
  try {
    const res = await fetch("/project/posts", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    if (res.status === 401) {
      handleSessionExpired();
      return false;
    }
    if (!res.ok) return false;
    const data = await res.json();
    feedPosts = Array.isArray(data) ? data : [];
    renderFeed();
    return true;
  } catch (error) {
    console.log("Feed error", error);
    return false;
  }
}

document.getElementById("feed-subtabs").addEventListener("click", (e) => {
  const tab = e.target.closest(".feed-subtab");
  if (!tab) return;
  feedFilter = tab.dataset.filter;
  document.querySelectorAll(".feed-subtab").forEach(t => {
    const active = t === tab;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", String(active));
  });
  renderFeed();
});
