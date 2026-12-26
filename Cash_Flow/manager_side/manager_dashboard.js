  // 1. FORCE RE-CHECK ON PAGE SHOW (Handles "Forward" button from Login)
  window.addEventListener("pageshow", function(event) {
      if (event.persisted || (window.performance && window.performance.navigation.type === 2)) {
          window.location.reload();
      }
  });

  // toast notification
  const managerToast = document.getElementById("manager-toast");
  const toastIcon = managerToast.querySelector(".toast-icon");
  const toastTitle = managerToast.querySelector(".toast-title");
  const toastSubtitle = managerToast.querySelector(".toast-subtitle");
  const toastProgressBar = managerToast.querySelector(".toast-progress-bar");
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
    managerToast.classList.remove("show");
    managerToast.classList.add("hide");
    toastHideTimer = setTimeout(() => {
      managerToast.style.display = "none";
      managerToast.classList.remove("hide");
    }, 450);
  }

  managerToast.querySelector(".toast-close").addEventListener("click", hideToast);

  // 7/22/2025 - Navigation bar/Switching panels

  // panel switching
  let contentGrid = document.querySelector(".content-grid");

  // nav-bar
  let customerId = document.getElementById("customer-id");
  let cashflowId = document.getElementById("cashflow-id");
  let chatId = document.getElementById("chat-id");
  let communityId = document.getElementById("community-id");

  // panels
  let customerPanel = document.getElementById("customer"); // append the customer data
  let cashflowPanel = document.getElementById("cashflow");
  let chatPanel = document.getElementById("chat");
  let communityPanel = document.getElementById("community");

  // chat navigation
  let chatNavigation = document.querySelector(".chat-navigation");

  // search customer customer tab
  let searchCustomer = document.getElementById("search-customer-input");

  const customerLoading = document.getElementById("customer-loading");

  function showTab(tab) {
    [customerId, cashflowId, chatId, communityId].forEach(el => el.classList.remove("active"));
    [customerPanel, cashflowPanel, chatPanel, communityPanel].forEach(el => el.style.display = "none");

    const dueAside = document.getElementById("due-aside");
    const communityAside = document.getElementById("community-aside");

    if (tab === "customer") {
      customerId.classList.add("active");
      customerPanel.style.display = "flex";
      displayData(false);
    } else if (tab === "cashflow") {
      cashflowId.classList.add("active");
      cashflowPanel.style.display = "flex";
    } else if (tab === "chat") {
      chatId.classList.add("active");
      chatPanel.style.display = "flex";

      // The open conversation is visible now, so its new-message counter is cleared
      if (activeCustomerId) {
        const active = sidebarCache.find(c => String(c.customer_id) === String(activeCustomerId));
        if (active && (Number(active.unread_count) > 0 || active.hasNewMessage)) {
          active.unread_count = 0;
          active.hasNewMessage = false;
          renderSidebarList(getFilteredSidebar());
        }
      }

      displayData(false);
    } else if (tab === "community") {
      communityId.classList.add("active");
      communityPanel.style.display = "flex";
      loadPosts();
    }

    const showCommunityAside = tab === "community";
    if (dueAside) dueAside.hidden = showCommunityAside;
    if (communityAside) communityAside.hidden = !showCommunityAside;
  }

  contentGrid.addEventListener("click", function(event) {
    let action = event.target.id;

    if (action === "customer-id") {
      event.preventDefault();
      showTab("customer");
    } else if (action === "cashflow-id") {
      event.preventDefault();
      showTab("cashflow");
    } else if (action === "chat-id") {
      event.preventDefault();
      showTab("chat");
    } else if (action === "community-id") {
      event.preventDefault();
      showTab("community");
    }
  })

  // making the progress panel dynamic
  let deadline = document.querySelector(".deadlines"); // append the dueDisplay
  let deadlineContent = document.querySelector(".deadline-content");

  let ordersCache = [];
  let sidebarCache = []; // Stores unique customers for the sidebar
  let ordersRequestId = 0;

  // token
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

  if (!token) { 
      slidingDisplay('You are not logged in!', 'error')// replace this with a modal
      localStorage.removeItem("role");
      window.location.replace("/");
  }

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

  // initial display
  displayData(true);

  function displayData(showLoader = false) {
    const requestId = ++ordersRequestId;

    if (showLoader) {
      customerLoading.style.display = "flex";
      customerPanel.classList.add("is-loading");
      deadline.classList.add("is-loading");
    }

    fetch("/project/viewallorders", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then(res => {
        if (res.status === 401) {
          handleSessionExpired();
          return null;
        }
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (!data) return;

        // A newer refresh was started while this one was loading
        if (requestId !== ordersRequestId) return;

        ordersCache = Array.isArray(data) ? data : [];
        customerLoading.style.display = "none";
        customerPanel.classList.remove("is-loading");
        deadline.classList.remove("is-loading");
        finishInitialLoad();

        const searchVal = searchCustomer ? searchCustomer.value.trim().toLowerCase() : "";
        displayer(searchVal
          ? ordersCache.filter(o => (o.full_name || "").toLowerCase().includes(searchVal))
          : ordersCache);

        buildSidebarCache(ordersCache);
        renderSidebarList(getFilteredSidebar());
        syncActiveConversation();
      })
      .catch(error => {
        if (requestId === ordersRequestId) {
          customerLoading.style.display = "none";
          customerPanel.classList.remove("is-loading");
          deadline.classList.remove("is-loading");
          finishInitialLoad();
        }
      });
  }

  // Closes any open UI that points at data which no longer exists in the database
  function syncActiveConversation() {
    if (customerModal && customerModal.style.display === "flex" && activeOrderId) {
      const orderStillExists = ordersCache.some(o => Number(o.order_id) === Number(activeOrderId));
      if (!orderStillExists) customerModal.style.display = "none";
    }

    if (!activeCustomerId) return;

    const activeExists = sidebarCache.some(c => String(c.customer_id) === String(activeCustomerId));
    if (activeExists) {
      updateChatHeaderPresence();
      return;
    }

    activeCustomerId = null;
    chatNavigation.innerHTML = "";
    if (messageSection) messageSection.style.display = "none";

    const chatMessages = document.querySelector(".chat-messages");
    if (chatMessages) {
      chatMessages.innerHTML = `
        <div class="chat-empty">
          <h3>No conversation selected</h3>
          <p>Choose a customer on the left to start chatting.</p>
        </div>
      `;
    }
  }

  // Keep the customer/order lists and chat sidebar in sync with the database
  setInterval(() => {
    if (document.visibilityState === "visible") displayData(false);
  }, 10000);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") displayData(false);
  });

  window.addEventListener("focus", () => displayData(false));

  // Builds one sidebar entry per customer, keeps the last message preview, and puts
  // the most recently messaged customer on top.
  function buildSidebarCache(orders) {
    const uniqueMap = new Map();
    const previousCache = new Map(sidebarCache.map(c => [String(c.customer_id), c]));

    orders.forEach(order => {
      let cId = order.customer_id || order.id;

      if (cId && !uniqueMap.has(cId)) {
        const previous = previousCache.get(String(cId));

        order.customer_id = cId;
        order.recent_message = order.last_message || "";
        order.last_message_sender = order.last_message_sender || null;
        order.last_message_at = order.last_message_at || null;
        order.unread_count = previous ? Number(previous.unread_count) || 0 : 0;
        order.hasNewMessage = previous ? Boolean(previous.hasNewMessage) : false;
        uniqueMap.set(cId, order);
      }
    });

    sidebarCache = Array.from(uniqueMap.values()).sort((a, b) => {
      const timeA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
      const timeB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
      return timeB - timeA;
    });

    return sidebarCache;
  }

  function getFilteredSidebar() {
    const searchInput = document.getElementById("customer-search");
    const val = searchInput ? searchInput.value.trim().toLowerCase() : "";

    if (val === "") return sidebarCache;

    return sidebarCache.filter(c =>
      (c.full_name && c.full_name.toLowerCase().includes(val)) ||
      (c.recent_message && c.recent_message.toLowerCase().includes(val))
    );
  }

  customerPanel.addEventListener("click", handleCustomerClick);
  deadlineContent.addEventListener("click", handleCustomerClick);

  // logout
  let logoutOverlay = document.getElementById("logout-overlay");

  document.getElementById("logout-btn").addEventListener("click", function() {

    logoutOverlay.style.display = "flex";

    setTimeout(() => {
      logoutOverlay.classList.add("active");
    }, 10);

  });

  const logBtnWrap = document.getElementById("logout-btn-wrap").addEventListener("click", function(e) {
    let action = e.target.closest("button");

    if (!action) return;

    if(action.id === "logout") {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      window.location.replace("/");
    } else if (action.id === "cancel") {

      logoutOverlay.classList.remove("active");

      setTimeout(() => {
        logoutOverlay.style.display = "none";
      }, 300);

    }
  });

  searchCustomer.addEventListener("input", function() {
    let inpVal = this.value.trim().toLowerCase();

    if(inpVal === "") {
      displayer(ordersCache);
      return;
    }

    let filter = ordersCache.filter(o => o.full_name.toLowerCase().includes(inpVal));

    displayer(filter);
  })

              // ==== MODALS ==== //
  // customer modal popup
  let customerModal = document.getElementById("customer-modal")

  // confirmation modal
  let confirmModal = document.getElementById("confirmation");

  // add customer form
  let addCustomerForm = document.getElementById("add-customer-form");

  addCustomerForm.addEventListener("click", function(e) {
    if (e.target === this) {
      this.style.display = "none";
    }
  });

  function displayer(obj){    
    const listContainer = document.getElementById("customer-list-container");      
    listContainer.innerHTML = "";   // 🔥 ADD THIS
    deadlineContent.innerHTML = "";

    const customerInitial = document.getElementById("customer-initial-txt");
    const deadlineInitial = document.getElementById("initial-dl");

    if(obj.length === 0) {
      if (customerInitial) {
      customerInitial.style.display = "flex";
      customerInitial.textContent = "No customers found"; // Or "No results"
      deadlineInitial.style.display = "block"
    }
      return;
    }

    if (customerInitial) {
      customerInitial.style.display = "none";
    }

    obj.forEach(o => {

    let orderContain = document.createElement("div");
    orderContain.className = "customer-name-order";

    orderContain.dataset.id = o.order_id;

    let customerInfo = document.createElement("h3");
    customerInfo.className = "customer-info";
    customerInfo.textContent = `${o.full_name}`;

    let progressTrack = document.createElement("div");
    progressTrack.className = `progress-track ${o.status}`;

    let progressDisplay = document.createElement("div");
    progressDisplay.className = "progress-display";
    progressDisplay.textContent = `${o.status}`;

    orderContain.appendChild(customerInfo); 
    progressTrack.appendChild(progressDisplay);
    orderContain.appendChild(progressTrack)
    listContainer.appendChild(orderContain);

    let orderDate = new Date(o.created_at);

    let deadlineDate = new Date(orderDate);
    deadlineDate.setDate(orderDate.getDate() + 7);

    let today = new Date();

    let timeDiff = deadlineDate - today;

    let dayDiff = Math.ceil(timeDiff / (1000*60*60*24));

    if(dayDiff <= 3 && dayDiff >= 0) {

      let dueItem = document.createElement("div");
      dueItem.className = "due-item";
      dueItem.dataset.id = o.order_id;

      let dueInfo = document.createElement("div");
      dueInfo.className = "due-info";

      let dueName = document.createElement("h3");
      dueName.className = "customer-info";
      dueName.textContent = `${o.full_name}`;

      let daysLabel = document.createElement("span");
      daysLabel.className = "due-days";

      if(dayDiff === 0) {
        daysLabel.textContent = `Due Today`;
      } else {
        daysLabel.textContent = `Due in ${dayDiff} days`;
      }

      if(o.status === "ready" || o.status === "released") {
        daysLabel.classList.add("done");
        daysLabel.textContent = "Completed";
      }

      dueInfo.append(dueName, daysLabel);

      let dueBadge = progressTrack.cloneNode(true);

      dueItem.append(dueInfo, dueBadge);
      deadlineContent.appendChild(dueItem);
    } 
  });
  } // function closing

  document.querySelector(".submit-save").addEventListener("click", () => {
    customerModal.style.display = "none";
   });

  let activeOrderId = null;
  const uploadBox = document.getElementById("upload-box");
  const photoInput = document.getElementById("order-photo-input");
  const uploadPreview = document.getElementById("upload-preview");

  function setUploadPreview(photoPath) {
    if (photoPath) {
      uploadPreview.src = photoPath;
      uploadBox.classList.add("has-photo");
    } else {
      uploadPreview.removeAttribute("src");
      uploadBox.classList.remove("has-photo");
    }
  }

  document.getElementById("choose-file-btn").addEventListener("click", () => photoInput.click());
  document.getElementById("change-file-btn").addEventListener("click", () => photoInput.click());

  photoInput.addEventListener("change", async function() {
    const file = this.files && this.files[0];
    this.value = "";
    if (!file || !activeOrderId) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      slidingDisplay("Only PNG, JPG or WEBP images are allowed", "warning");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      slidingDisplay("Image must be 5 MB or smaller", "warning");
      return;
    }

    const order = ordersCache.find(o => String(o.order_id) === String(activeOrderId));
    const previousPhoto = order ? order.photo_path : null;
    const localUrl = URL.createObjectURL(file);

    uploadPreview.src = localUrl;
    uploadBox.classList.add("has-photo");

    const formData = new FormData();
    formData.append("photo", file);

    try {
      const res = await fetch(`/project/orders/${activeOrderId}/photo`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.message || "Failed to upload photo");

      if (order) order.photo_path = data.photo_path;
      uploadPreview.src = data.photo_path;
      slidingDisplay("Photo uploaded", "success");
    } catch (error) {
      console.log(error.message);
      setUploadPreview(previousPhoto);
      slidingDisplay(error.message || "Failed to upload photo", "error");
    } finally {
      URL.revokeObjectURL(localUrl);
    }
  });

  function openCustomerModal(o) {
    customerModal.style.display = "flex";

    activeOrderId = o.order_id;
    setUploadPreview(o.photo_path);

    progressBarLogic(o.status);

    // customer modal (left-side upper)
    let leftInfo = document.querySelector(".left-info");
    leftInfo.innerHTML = "";

    let customerName = document.createElement("h2");
    customerName.className = "customer-name";
    customerName.textContent = formatOrderTitle(o.order_name);

    let customerCredentials = document.createElement("p");
    customerCredentials.className = "customer-credentials";
    customerCredentials.textContent = [o.full_name, o.phone_number, o.email].filter(Boolean).join(" · ");

    leftInfo.appendChild(customerName);
    leftInfo.appendChild(customerCredentials);

    // right-side upper
    let rightInfo = document.querySelector(".right-info");
    rightInfo.innerHTML = "";

    let convertToDate = new Date(o.created_at);
    let month = convertToDate.getMonth() + 1; 
    let day = convertToDate.getDate();
    let year = convertToDate.getFullYear();

    const formatDate = `${month}/${day}/${year}`;

    let dateOrdered = document.createElement("h2");
    dateOrdered.className = "date-ordered";
    dateOrdered.textContent = "Ordered In:";

    let date = document.createElement("p");
    date.className = "date";
    date.textContent = formatDate;
      
    rightInfo.appendChild(dateOrdered);
    rightInfo.appendChild(date);

    // middle info (right)
    let setWrapper = document.querySelector(".set-wrapper");
    setWrapper.innerHTML = "";

    let orderLabel = document.createElement("h2")
    orderLabel.className = "order-label";
    orderLabel.textContent = `${o.sets} Set`;

    setWrapper.appendChild(orderLabel);

    const listRow = document.querySelector(`#customer-list-container .customer-name-order[data-id="${o.order_id}"]`);
    const progressTrack = listRow ? listRow.querySelector(".progress-track") : null;
    const progressDisplay = listRow ? listRow.querySelector(".progress-display") : null;

    dropdown(o, progressTrack, progressDisplay);
  }

  function formatOrderTitle(name) {
    const clean = (name || "").replace(/_/g, " ").trim();
    if (!clean) return "Order";
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }

  function handleCustomerClick(e) {
    const card = e.target.closest(".customer-name-order, .due-item");

    if(!card) return;

    const orderId = Number(card.dataset.id);
    const order = ordersCache.find(o => o.order_id === orderId);
    if(!order) return;

    openCustomerModal(order);
  }

  function dropdown(orders, progressTrk, progressDisp) {
    // dropdown order-type logic
   let orderDropdown = document.querySelector(".order-type");
   let remarksVal = document.getElementById("requests");
   remarksVal.textContent = orders.remarks || "No Remarks";

   let newOrderDropdown = orderDropdown.cloneNode(true);

   newOrderDropdown.selectedIndex = 0;

   if(orders.order_name) {
    let normalizedType = orders.order_name.toLowerCase().trim().replace(/ /g, "_");
    newOrderDropdown.value = normalizedType;
   }

    orderDropdown.replaceWith(newOrderDropdown);

   document.querySelector(".grid-box-one").innerHTML = "";
   document.querySelector(".grid-box-two").innerHTML = "";

   const updateMeasurementDisplay = () => {

    console.log("Fetching measurements for Order ID:", orders.order_id);
    console.log("Using Token:", token);

    fetch(`/project/orders/${orders.order_id}/measurements`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then(res => {
        if(!res.ok) {
          throw new Error(`Server returned ${res.status}: ${res.statusText}`);
        }
        return res.json();
      })
      .then(measurements => {
        console.log("MEASUREMENTS:", measurements);

        if (!measurements || Object.keys(measurements).length === 0) return;
        renderMeasurements(measurements);
      })
        .catch(error => {
            console.error("Error fetching measurements:", error);
      });
   }

   updateMeasurementDisplay()

    newOrderDropdown.addEventListener("change", function() {
      updateMeasurementDisplay(this.value);
    });

    let statusDropdown = document.getElementById("status-dropdown");

    let newStatusDropdown = statusDropdown.cloneNode(true);
    statusDropdown.replaceWith(newStatusDropdown);
    statusDropdown = newStatusDropdown;

    statusDropdown.value = orders.status;

    let currentStatus = orders.status;
    let pendingStatus = null;

  const confirmExit = function() {
     confirmModal.style.display = "flex";
  }

  statusDropdown.addEventListener("change", function(e) {
    pendingStatus = e.target.value;

    confirmModal.style.display = "flex";

    setUpConfirmationModal(orders, pendingStatus, currentStatus, progressTrk, progressDisp);
  })
  }

  function setUpConfirmationModal(o, pStatus, cStatus, progressTrk, progressDisp) {
     const noBtn = document.querySelector(".no");
     const yesBtn = document.querySelector(".confirm-modal");

     noBtn.replaceWith(noBtn.cloneNode(true));
     yesBtn.replaceWith(yesBtn.cloneNode(true));

     const newNo = document.querySelector(".no");
     const newYes = document.querySelector(".confirm-modal");

     newNo.addEventListener("click", () => {
      confirmModal.style.display = "none";

      let statusDropdown = document.getElementById("status-dropdown");
      if(statusDropdown) statusDropdown.value = cStatus;
      pendingStatus = null;
     });

    newYes.addEventListener("click", () => {

      fetch(`/project/updateorders/${o.order_id}/status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: pStatus
        })
      })
      .then(res => {
        if (!res.ok) return res.json().then(err => { throw new Error(err.message || "Update failed") });
        return res.json();
      })
      .then(data => {
        console.log(data);

        o.status = pStatus;

        progressBarLogic(o.status);

        if(progressTrk && progressDisp) {
          progressTrk.className = `progress-track ${pStatus}`;
          progressDisp.textContent = pStatus;
        }

        displayer(ordersCache);
        slidingDisplay("Status updated successfully", 'success');
        confirmModal.style.display = "none";
      })
      .catch(error => {
        console.error("Error updating status:", error);
        confirmModal.style.display = "none";
      });
     })
  }

  function renderMeasurements(measurements) {
    let gridOne = document.querySelector(".grid-box-one");
    let gridTwo = document.querySelector(".grid-box-two");

    gridOne.innerHTML = "";
    gridTwo.innerHTML = "";

    const { id, order_id, created_at, updated_at, type, ...measurementFields } = measurements;

    const entries = Object.entries(measurementFields);

    entries.forEach(([key, value], index) => {
      // Skip null or empty values if you don't want to show them
      if (value === null || value === "") return;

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

  function progressBarLogic(status) {
    const stepOrder = ["measuring", "sewing", "ready", "released"];
    const percentMap = { pending: 0, measuring: 10, sewing: 50, ready: 100, released: 100 };

    const currentIndex = status === "pending" ? -1 : stepOrder.indexOf(status);

    document.querySelectorAll(".progress-step").forEach((step, index) => {
      step.classList.remove("completed", "current");

      if (status === "released" || index < currentIndex) {
        step.classList.add("completed");
      } else if (index === currentIndex) {
        step.classList.add("current");
      }
    });

    const percentText = document.querySelector(".progress-percent");
    if (percentText) {
      percentText.textContent = `${percentMap[status] ?? 0}%`;
    }
  }

          // ===== CASH FLOW FUNCTIONS ===== //
   let tablePosition = document.querySelector(".table-position"); // parent 
   let initialTotal = document.getElementById("initial-state"); // initial
   let finalTotal = document.getElementById("total-val"); // final
   let tableBody = document.querySelector("tbody");
   let addBtn = document.querySelector(".add-rows");

   function formatMoney(value) {
     const num = Number(value) || 0;
     return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
   }

   let date = document.getElementById("date");
   let description = document.getElementById("description");
   let ins = document.querySelector('[data-type="in"]');
   let outs = document.querySelector('[data-type="out"]');
   let output = document.querySelector('[data-type="output"]');

   loadCashflowData();

   function loadCashflowData() {
    fetch("/project/viewcashflow", {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(rows => {
        tableBody.innerHTML = "";

        if (!Array.isArray(rows)) {
          console.error("Data is not an array:", rows);
          addRow(); // Fail-safe: Add blank row
          return;
      }

      if(rows.length > 0 && rows[0].initial_val) {
        initialTotal.value = formatMoney(rows[0].initial_val);
      }

        let runningBalance = Number(String(initialTotal.value).replace(/,/g, "")) || 0;

        rows.forEach(row => {
          let valIn = Number(row.amount_in) || 0;
          let valOut = Number(row.amount_out) || 0; 

          runningBalance += valIn - valOut;

          addRow({
            date: row.entry_date,
            desc: row.description,
            in: row.amount_in,
            out: row.amount_out,
            output: runningBalance
          })
        })

        finalTotal.textContent = runningBalance;
      })
        .catch(err => {
          console.error(err);
          addRow();
        });
   }

   initialTotal.addEventListener("blur", function() {
     const raw = String(this.value).replace(/,/g, "").trim();
     if (raw !== "" && !isNaN(Number(raw))) {
       this.value = formatMoney(raw);
     }
   });

   tablePosition.addEventListener("input", function(event) {

    let prevOutput = Number(String(initialTotal.value).replace(/,/g, "")) || 0; // this will be the initial output

    // this is for the added rows
    let newlyRows = document.querySelectorAll("tbody tr");

    newlyRows.forEach((row, index) => {
      let dynIns = row.querySelector('[data-type="in"]');
      let dynOuts = row.querySelector('[data-type="out"]');
      let dynOutput = row.querySelector('[data-type="output"]');

      const action = event.target.dataset.type;

      // get the current value
      let newIns = Number(dynIns.value);
      let newOuts = Number(dynOuts.value);

      dynIns.disabled = false;
      dynOuts.disabled = false;

      dynIns.classList.toggle("has-value", Number(dynIns.value) > 0);
      dynOuts.classList.toggle("has-value", Number(dynOuts.value) > 0);

      if(action === "in" && event.target === dynIns && dynIns.value !== "") {
        dynOuts.disabled = true;
        dynOutput.textContent = formatMoney(prevOutput + newIns);
      } else if (action === "out" && event.target === dynOuts && dynOuts.value !== "") {
        dynIns.disabled = true;
        dynOutput.textContent = formatMoney(prevOutput - newOuts);
      }

      prevOutput = Number(String(dynOutput.textContent).replace(/,/g, ""));

      finalTotal.innerHTML = prevOutput;
   });
  });

  document.querySelector(".new-entry-btn").addEventListener("click", function() {
    addRow();
  }); 

      addBtn.addEventListener("click", function() {

        const rows = document.querySelectorAll("tbody tr");

        if (rows.length === 0) {
          addRow(); // Create the missing row
          return;   // Stop here, user needs to type first
        }

        const lastRow = rows[rows.length - 1];

        const dateInput = lastRow.querySelector('.table-input[type="date"]');
        const descInput = lastRow.querySelector('textarea.table-input');
        const inInput = lastRow.querySelector('.table-input[data-type="in"]');
        const outInput = lastRow.querySelector('.table-input[data-type="out"]');

      if (!dateInput.value) {
          slidingDisplay("Please enter a date.", 'warning');
          return;
          }
      if (!inInput.value && !outInput.value) {
          slidingDisplay("Please enter an In or Out amount.", 'warning');
          return;
      }

      let decIns = inInput.value;
      let decOuts = outInput.value;

        fetch("/project/savecashflow", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            initial: Number(String(initialTotal.value).replace(/,/g, "")) || 0,
            date: dateInput.value,
            description: descInput.value,
            input: parseFloat(decIns),
            output: parseFloat(decOuts)
          })
        })
        .then(res => {
          if (!res.ok) return res.json().then(err => { throw new Error(err.message) });
          return res.json();
        })
        .then(data => {
          console.log("Saved", data);
          addRow();
        })
        .catch(error => {
          console.error(error);
        });
      });

      let clearOverlay = document.getElementById("clear-overlay");
      let clearBtnWrap = document.getElementById("clear-btn-wrap")

      // place the clear button here
      document.querySelector(".clear-rows").addEventListener("click", function() {
        clearOverlay.style.display = "flex";

        setTimeout(() => {
          clearOverlay.classList.add("active");
        })
      }, 10); 

      clearBtnWrap.addEventListener("click", function(e) {
        let action = e.target.closest("button");

        if (!action) return;

        if(action.id === "cancel-clear") {
          clearOverlay.classList.remove("active");

        setTimeout(() => {
          clearOverlay.style.display = "none";
        }, 300);

          slidingDisplay("Cancelled", 'success');
        } else if (action.id === "clear") {
          dropDataCashflow();

          // Close Modal
          clearOverlay.classList.remove("active");
          setTimeout(() => {
            clearOverlay.style.display = "none";
          }, 300);
        }
      });

      // deletes cashflow
      function dropDataCashflow() {
        fetch("/project/clear/cashflow", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          }
        })
          .then(res => res.json())
          .then(data => {
            slidingDisplay("Cleared", 'success');
            location.reload();
          });
      }

   // Add customer function
   let type = document.getElementById("ord-type");
   let formDate = document.querySelector(".add-form-date");
   let measurementsGrid = document.getElementById("measurements-grid");
   let extraOrders = document.getElementById("extra-orders");
   let orderCount = 1;
   let now = new Date();

   let month = now.getMonth() + 1;
   let day = now.getDate();
   let year = now.getFullYear();

   let format = `${month}/${day}/${year}`;
   formDate.textContent = format;

  // temporary save
  const measurementTemplates = {
  "short_sleeve": {
    shoulder: "",
    sleeveLength: "",
    sleeveOpening: "",
    armHole: "",
    length: "",
    bust: "",
    waistline: "",
    hips: "",
    collar: ""
  },
  "long_sleeve": {
    shoulder: "",
    sleeveLength: "",
    cuff: "",
    armHole: "",
    length: "",
    bust: "",
    waistline: "",
    hips: "",
    collar: ""
  },
  "pants": {
    ptslength: "",
    ptsWaistline: "",
    ptsHips: "",
    crotch: "",
    thigh: "",
    knee: "",
    bottom: ""
  }
}

   const measurementLabels = {
     sleeveLength: "Sleeve Length",
     sleeveOpening: "Sleeve Opening",
     armHole: "Arm Hole",
     waistline: "Waist Line",
     ptslength: "Length",
     ptsWaistline: "Waist Line",
     ptsHips: "Hips"
   };

   document.querySelector(".add-customer").addEventListener("click", function() {
    addCustomerForm.style.display = "flex"
   })

   document.getElementById("cancel-add").addEventListener("click", function() {
    addCustomerForm.style.display = "none";
   })

   function resetAddForm() {
    ["name", "email", "contact", "fabric-type", "set"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    type.value = "";
    measurementsGrid.innerHTML = "";
    extraOrders.innerHTML = "";
    orderCount = 1;
  }

   function collectMeasurements(scope) {
     const measurements = {};
     scope.querySelectorAll(".add-size-input").forEach(input => {
       let key = input.getAttribute("data-key").split("|")[1];
       let value = input.value.trim();
       if (value !== "") measurements[key] = value;
     });
     return measurements;
   }

   function addExtraOrder() {
     orderCount++;
     const index = orderCount;

     const block = document.createElement("div");
     block.className = "extra-order";
     block.dataset.orderIndex = String(index);

     const head = document.createElement("div");
     head.className = "extra-order-head";

     const title = document.createElement("h4");
     title.className = "measurements";
     title.textContent = `Order ${index}`;

     const removeBtn = document.createElement("button");
     removeBtn.type = "button";
     removeBtn.className = "remove-order-btn";
     removeBtn.textContent = "Remove";

     head.append(title, removeBtn);

     const fields = document.createElement("div");
     fields.className = "extra-order-fields";

     const select = document.createElement("select");
     select.className = "add-forms add-select extra-order-type";
     select.innerHTML = `
       <option value="" disabled selected>Order type</option>
       <option value="short_sleeve">Short Sleeve</option>
       <option value="long_sleeve">Long Sleeve</option>
       <option value="pants">Pants</option>
     `;

     const fabric = document.createElement("input");
     fabric.type = "text";
     fabric.className = "add-forms extra-order-fabric";
     fabric.placeholder = "Fabric type";

     fields.append(select, fabric);

     const grid = document.createElement("div");
     grid.className = "measurements-grid extra-order-measurements";

     block.append(head, fields, grid);
     extraOrders.appendChild(block);

     select.addEventListener("change", function() {
       const template = measurementTemplates[this.value];
       if (!template) {
         grid.innerHTML = "";
         return;
       }
       renderMeasurementFields(grid, template, `order${index}`);
     });

     removeBtn.addEventListener("click", function() {
       block.remove();
     });
   }

   document.getElementById("add-order-btn").addEventListener("click", addExtraOrder);

   document.getElementById("confirm-add").addEventListener("click", async function() {
    let named = document.getElementById("name");
    let contacted = document.getElementById("contact");
    let emailed = document.getElementById("email");
    let orderSet = document.getElementById("set");
    let fabricType = document.getElementById("fabric-type");
    let requests = document.getElementById("request-remarks");
    let orderType = type.value;

    if (!named.value.trim()) {
      slidingDisplay("Customer name is required", 'warning');
      return;
    }

    const customerEmail = emailed.value.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!customerEmail || !emailPattern.test(customerEmail) || customerEmail.includes("..")) {
      slidingDisplay("Please enter a valid email address", 'warning');
      emailed.focus();
      return;
    }

    if (!orderType) {
      slidingDisplay("Please select an order type", 'warning');
      return;
    }

    const orders = [{
      name: orderType,
      type: orderType,
      fabric: fabricType.value.trim(),
      measurement: collectMeasurements(measurementsGrid)
    }];

    let missingTypeFor = null;

    extraOrders.querySelectorAll(".extra-order").forEach(block => {
      const index = block.dataset.orderIndex;
      const extraType = block.querySelector(".extra-order-type").value;
      if (!extraType) {
        missingTypeFor = missingTypeFor || index;
        return;
      }
      orders.push({
        name: extraType,
        type: extraType,
        fabric: block.querySelector(".extra-order-fabric").value.trim(),
        measurement: collectMeasurements(block.querySelector(".extra-order-measurements"))
      });
    });

    if (missingTypeFor) {
      slidingDisplay(`Please select an order type for Order ${missingTypeFor}`, 'warning');
      return;
    }

    const payload = {
      customer: {
        name: named.value.trim(),
        phone: contacted.value.trim(),
        email: customerEmail,
        set: Number(orderSet.value) || orders.length,
        remarks: requests.value
      },
      orders
    };

    try {
      const res = await fetch("/project/addcustomers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const text = await res.text();
      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (parseError) {
        throw new Error(text || "request failed");
      }

      if (!res.ok) {
        throw new Error(data.message || "Something went wrong");
      }

      slidingDisplay("Added successfully", 'success');
      resetAddForm();
      displayData();
    } catch (error) {
      console.log(error.message);
      slidingDisplay("Failed adding customer", 'error');
    } finally {
      addCustomerForm.style.display = "none";
    }
  })

   type.addEventListener("change", function() {
    let template = measurementTemplates[this.value];
    if (!template) {
      measurementsGrid.innerHTML = "";
      return;
    }
    renderMeasurementFields(measurementsGrid, template, "order1");
   })

   // display the input boxes in the add form
   function renderMeasurementFields(container, template, prefix) {
      container.innerHTML = "";

      Object.keys(template).forEach(key => {
        let field = document.createElement("div");
        field.className = "measure-field";

        let label = document.createElement("label");
        label.textContent = measurementLabels[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());

        let input = document.createElement("input");
        input.type = "text";
        input.className = "add-size-input";
        input.placeholder = "0";
        input.setAttribute("data-key", `${prefix}|${key}`);

        field.append(label, input);
        container.appendChild(field);
      });
   }

   // add row function
   function addRow(data = null) {
    let newRow = document.createElement("tr");
    let uniqueId = Math.random().toString(36).substring(2, 9);

    let dateTd = document.createElement("td");
    let newDate = document.createElement("input");
    newDate.type = "date";
    newDate.className = "table-input";
    newDate.name = `date_${uniqueId}`
    newDate.setAttribute("autocomplete", "off")
    if(data && data.date) {
      const dateMatch = String(data.date).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (dateMatch) {
        newDate.value = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
      } else {
        let d = new Date(data.date);

        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");

        newDate.value = `${year}-${month}-${day}`;
      }
      newDate.readOnly = true;
    } else {
      newDate.value = "";
    }

    let descTd = document.createElement("td");
    let newDescription = document.createElement("textarea");
    newDescription.className = "table-input";
    newDescription.name = `desc_${uniqueId}`;
    newDescription.setAttribute("autocomplete", "off");
    if(data && data.desc) {
      newDescription.value = data.desc;
      newDescription.readOnly = true;
    } else {
      newDescription.value = "";
    }
    

    let insTd = document.createElement('td');
    let newIns = document.createElement("input");
    newIns.type = "number";
    newIns.className = "table-input";
    newIns.setAttribute("data-type", "in");
    newIns.name = `in_${uniqueId}`
    newIns.setAttribute("autocomplete", "off");

    if(data) {
      newIns.value = Number(data.in || 0).toFixed(2);
      if(Number(data.in) > 0) newIns.classList.add("has-value");
      newIns.readOnly = true;
    } else {
      newIns.value = "";
    }

    let outTd = document.createElement("td");
    let newOuts = document.createElement("input");
    newOuts.type = "number";
    newOuts.className = "table-input";
    newOuts.setAttribute("data-type", "out");
    newOuts.name = `out_${uniqueId}`;
    newOuts.setAttribute("autocomplete", "off");
    if(data) {
      newOuts.value = Number(data.out || 0).toFixed(2);
      if(Number(data.out) > 0) {
        newOuts.classList.add("has-value");
        newOuts.readOnly = true;
      } else {
        newOuts.disabled = true;
      }
    } else {
      newOuts.value = "";
    }

    let outputTd = document.createElement("td")
    let newOutput = document.createElement("output");
    newOutput.className = "table-input";
    newOutput.setAttribute("data-type", "output");
    if(data && data.output !== undefined) {
      newOutput.textContent = formatMoney(data.output);
    } else {
      newOutput.textContent = "0.00";
    }

    dateTd.appendChild(newDate);
    descTd.appendChild(newDescription);
    insTd.appendChild(newIns);
    outTd.appendChild(newOuts);
    outputTd.appendChild(newOutput);

    newRow.appendChild(dateTd);
    newRow.appendChild(descTd);
    newRow.appendChild(insTd);
    newRow.appendChild(outTd);
    newRow.appendChild(outputTd);

    tableBody.appendChild(newRow);
     
   }

   // ==== CHAT PANEL ==== 
   const socket = io();

  // Leave the socket immediately when the page is hidden in the back/forward cache,
  // otherwise customers keep seeing the manager as "Active now".
  window.addEventListener("pagehide", () => {
    if (socket.connected) socket.disconnect();
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !socket.connected) {
      socket.connect();
      socket.emit("join_room", "manager_room");
    }
  });

  let activeCustomerId = null;
  let presenceState = { manager: { online: false, last_seen: null }, customers: {} };
  let typingHideTimer = null;
  let lastRenderedDay = null;

  chatNavigation.innerHTML = "";
  const messageSection = document.querySelector(".message-section");
  if (messageSection) messageSection.style.display = "none";
  displayData(false);
   
  // ==== SOCKET LISTENERS ====
   socket.on("connect", () => {
    console.log("Connected to server");
    socket.emit("join_room", "manager_room");
   })

   socket.on("presence_update", (state) => {
    if (!state) return;
    presenceState = {
      manager: state.manager || { online: false, last_seen: null },
      customers: state.customers || {}
    };
    renderSidebarList(getFilteredSidebar());
    updateChatHeaderPresence();
   });

   socket.on("typing", (data) => {
    if (!data || data.sender !== "customer") return;
    if (!activeCustomerId || Number(data.customerId) !== Number(activeCustomerId)) return;
    setManagerTypingIndicator(Boolean(data.isTyping));
   });

   socket.on("receive_message", (data) => {
    const senderId = Number(data.customerId);
    const currentActiveId = activeCustomerId ? Number(activeCustomerId) : null;
    const isIncoming = data.sender === "customer";
    const viewingThisChat = currentActiveId === senderId && chatPanel.style.display !== "none";

    if (isIncoming && currentActiveId === senderId) {
      setManagerTypingIndicator(false);
    }

    if (currentActiveId === senderId) {
      let dateObj = data.created_at ? new Date(data.created_at) : new Date();
      renderMessage(data.message, data.sender, dateObj);
    }

    const customerIndex = sidebarCache.findIndex(c => Number(c.customer_id) === senderId);

    if (customerIndex > -1) {
      const [customer] = sidebarCache.splice(customerIndex, 1);

      if (isIncoming && !viewingThisChat) {
        customer.hasNewMessage = true;
        customer.unread_count = (Number(customer.unread_count) || 0) + 1;
      }

      customer.recent_message = data.message || "New Message";
      customer.last_message_sender = data.sender || null;
      customer.last_message_at = data.created_at || new Date().toISOString();

      sidebarCache.unshift(customer);

      renderSidebarList(getFilteredSidebar());
    }

    // A new message creates a notification on the server, so refresh the bell right away
    if (isIncoming) {
      loadNotifications();
    }
  });

  // side bar
  let sideBarSearchInput = document.getElementById("customer-search");
  let customers = document.querySelector(".customers");

  if (sideBarSearchInput) {
    sideBarSearchInput.addEventListener("click", function(e) {
        // This stops the click from reaching the ".side-bar" listener
        e.stopPropagation(); 
    });
  }

  sideBarSearchInput.addEventListener("input", function() {
    renderSidebarList(getFilteredSidebar());
  });

  let managerTypingActive = false;
  let managerTypingTimer = null;

  function emitManagerTyping(isTyping) {
    if (!activeCustomerId) return;
    if (managerTypingActive === isTyping) return;
    managerTypingActive = isTyping;
    socket.emit("typing", {
      customerId: activeCustomerId,
      sender: "manager",
      isTyping
    });
  }

  function stopManagerTyping() {
    clearTimeout(managerTypingTimer);
    managerTypingTimer = null;
    emitManagerTyping(false);
  }

  function sendManagerMessage() {
    let chatInput = document.getElementById("chats");
    let text = chatInput.value.trim();

    if(text === "") return;

    if(!activeCustomerId) {
      slidingDisplay('Please select a customer on the side bar to chat', 'warning');
      return;
    };

    stopManagerTyping();

    fetch("/project/manager/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({customerId: activeCustomerId, message: text})
    })
      .then(res => {
        if(!res.ok) throw new Error("Failed to send message");

        socket.emit("send_message", {
          customerId: activeCustomerId,
          message: text,
          sender: "manager",
          created_at: new Date().toISOString()
        });

        chatInput.value = "";
      })
        .catch(err => console.log(err));
  }

  document.getElementById("chats").addEventListener("input", function() {
    if (!activeCustomerId) return;

    if (this.value.trim() === "") {
      stopManagerTyping();
      return;
    }

    emitManagerTyping(true);
    clearTimeout(managerTypingTimer);
    managerTypingTimer = setTimeout(() => {
      emitManagerTyping(false);
    }, 1500);
  });

  document.getElementById("chats").addEventListener("keydown", function(e) {
    if(e.key === "Enter" && !e.shiftKey && this.value.trim() !== "") {
      e.preventDefault();
      sendManagerMessage();
    }
  });

  document.getElementById("manager-send").addEventListener("click", sendManagerMessage);

  function formattedDate(now) {

    if(!(now instanceof Date)) now = new Date(now);
    if(isNaN(now)) now = new Date();

    let hrs = now.getHours();
    let mins = now.getMinutes();
    let ampm = hrs >= 12 ? "PM" : "AM";

    hrs = hrs % 12;
    hrs = hrs ? hrs : 12;

    mins = mins < 10 ? "0" + mins : mins;

    let month = now.getMonth() + 1;
    let day = now.getDate();
    let year = now.getFullYear();

    return `${hrs}:${mins} ${ampm} ${month}/${day}/${year}`;    
  }


  function loadSideBarCustomers() {
    displayData(false);
  }

  function getInitials(name) {
    const parts = (name || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatStatus(status) {
    if (!status) return "";
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  function isCustomerOnline(customerId) {
    const p = presenceState.customers[String(customerId)];
    return Boolean(p && p.online);
  }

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

  function customerPresenceText(customerId) {
    const p = presenceState.customers[String(customerId)];
    if (p && p.online) return "Active now";
    if (p && p.last_seen) return `Active ${shortAgo(p.last_seen)}`;
    return "Offline";
  }

  function chatListTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date)) return "";
    const diff = Date.now() - date.getTime();
    if (diff < 60 * 1000) return "now";
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)}m`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)}h`;
    if (diff < 48 * 60 * 60 * 1000) return "Yesterday";
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function updateChatTabBadge() {
    const badge = document.getElementById("chat-tab-badge");
    if (!badge) return;
    const total = sidebarCache.reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0);
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.hidden = total === 0;
  }

  function updateChatHeaderPresence() {
    if (!activeCustomerId) return;
    const presenceEl = document.getElementById("chat-presence");
    const dot = document.querySelector(".chat-nav-user .presence-dot");
    const online = isCustomerOnline(activeCustomerId);

    if (presenceEl) {
      presenceEl.textContent = customerPresenceText(activeCustomerId);
      presenceEl.classList.toggle("online", online);
    }
    if (dot) dot.hidden = !online;
  }

  function renderSidebarList(list) {
    let customersContainer = document.querySelector(".customers");

    customersContainer.innerHTML = "";

    list.forEach(c => {
      let item = document.createElement("div");
      item.className = "customer-profile-card";

      const unreadCount = Number(c.unread_count) || 0;
      const isUnread = unreadCount > 0 || Boolean(c.hasNewMessage);

      if(isUnread) {
        item.classList.add("unread");
      }

      item.dataset.id = c.customer_id;
      item.dataset.name = c.full_name;

      // Maintain highlight if this is the active customer
      if(activeCustomerId && String(c.customer_id) === String(activeCustomerId)) {
          item.classList.add("active");
      }

      const previewText = c.recent_message
        ? (c.last_message_sender === "manager" ? `You: ${c.recent_message}` : c.recent_message)
        : "Click to chat";

      const avatarWrap = document.createElement("div");
      avatarWrap.className = "chat-avatar-wrap";

      const avatar = document.createElement("div");
      avatar.className = "customer-avatar";
      avatar.textContent = getInitials(c.full_name);
      avatarWrap.appendChild(avatar);

      if (isCustomerOnline(c.customer_id)) {
        const presenceDot = document.createElement("span");
        presenceDot.className = "presence-dot";
        presenceDot.setAttribute("aria-label", "Active now");
        avatarWrap.appendChild(presenceDot);
      }

      const info = document.createElement("div");
      info.className = "customer-profile-info";

      const topRow = document.createElement("div");
      topRow.className = "profile-top";

      const nameEl = document.createElement("h3");
      nameEl.className = "name-of-customer";
      nameEl.textContent = c.full_name || "Customer";

      const timeEl = document.createElement("span");
      timeEl.className = "chat-time";
      timeEl.textContent = chatListTime(c.last_message_at);

      topRow.append(nameEl, timeEl);

      const bottomRow = document.createElement("div");
      bottomRow.className = "profile-bottom";

      const previewEl = document.createElement("p");
      previewEl.className = "recent-message";
      previewEl.textContent = previewText;

      bottomRow.appendChild(previewEl);

      if (isUnread) {
        const unreadDot = document.createElement("span");
        unreadDot.className = "unread-dot";
        unreadDot.setAttribute("aria-label", `${unreadCount || 1} new message${(unreadCount || 1) === 1 ? "" : "s"}`);
        bottomRow.appendChild(unreadDot);
      }

      info.append(topRow, bottomRow);
      item.append(avatarWrap, info);

      item.addEventListener("click", function(e) {
        e.stopPropagation();
        openCustomerChat(c.customer_id);
      });

      customersContainer.appendChild(item);
    })

    updateChatTabBadge();
  }

  // Opens a customer's conversation in the chat panel (used by sidebar clicks and message notifications)
  function openCustomerChat(customerId) {
    const c = sidebarCache.find(x => String(x.customer_id) === String(customerId));
    if (!c) return false;

    stopManagerTyping();
    setManagerTypingIndicator(false);

    const unreadBefore = Number(c.unread_count) || 0;

    c.hasNewMessage = false;
    c.unread_count = 0;
    activeCustomerId = c.customer_id;

    chatNavigation.innerHTML = "";

    let navUser = document.createElement("div");
    navUser.className = "chat-nav-user";

    let navAvatarWrap = document.createElement("div");
    navAvatarWrap.className = "chat-avatar-wrap";

    let navAvatar = document.createElement("div");
    navAvatar.className = "customer-avatar";
    navAvatar.textContent = getInitials(c.full_name);
    navAvatarWrap.appendChild(navAvatar);

    let presenceDot = document.createElement("span");
    presenceDot.className = "presence-dot";
    presenceDot.hidden = true;
    navAvatarWrap.appendChild(presenceDot);

    let navText = document.createElement("div");

    let chattingWith = document.createElement("p");
    chattingWith.className = "chat-with";
    chattingWith.textContent = c.full_name || "Customer";

    let chatSub = document.createElement("p");
    chatSub.className = "chat-sub";
    const orderName = formatOrderTitle(c.order_name);
    const statusLabel = formatStatus(c.status);
    chatSub.textContent = [orderName, statusLabel].filter(Boolean).join(" · ");

    let chatPresence = document.createElement("p");
    chatPresence.className = "chat-presence";
    chatPresence.id = "chat-presence";

    navText.append(chattingWith, chatSub, chatPresence);
    navUser.append(navAvatarWrap, navText);
    chatNavigation.appendChild(navUser);

    updateChatHeaderPresence();
    renderSidebarList(getFilteredSidebar());

    if (messageSection) messageSection.style.display = "flex";

    // Switch Panels
    showTab("chat");

    loadChatHistory(activeCustomerId, unreadBefore);
    return true;
  }

  function dayKey(date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  }

  function dayLabel(date) {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (dayKey(date) === dayKey(today)) return "Today";
    if (dayKey(date) === dayKey(yesterday)) return "Yesterday";
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function appendDaySeparator(container, date) {
    const key = dayKey(date);
    if (lastRenderedDay === key) return;
    lastRenderedDay = key;

    const sep = document.createElement("div");
    sep.className = "day-separator";
    sep.textContent = dayLabel(date);
    container.appendChild(sep);
  }

  function appendNewMessageDivider(container) {
    const divider = document.createElement("div");
    divider.className = "new-message-divider";
    const pill = document.createElement("span");
    pill.textContent = "New Message";
    divider.appendChild(pill);
    container.appendChild(divider);
  }

  function setManagerTypingIndicator(show) {
    const chatMessages = document.querySelector(".chat-messages");
    if (!chatMessages) return;

    clearTimeout(typingHideTimer);
    const existing = document.getElementById("typing-indicator");

    if (!show) {
      if (existing) existing.remove();
      return;
    }

    if (!existing) {
      const customer = sidebarCache.find(c => String(c.customer_id) === String(activeCustomerId));

      const row = document.createElement("div");
      row.className = "typing-row";
      row.id = "typing-indicator";

      const avatar = document.createElement("div");
      avatar.className = "chat-avatar-sm";
      avatar.textContent = getInitials(customer ? customer.full_name : "");

      const bubble = document.createElement("div");
      bubble.className = "typing-bubble";
      bubble.innerHTML = "<span></span><span></span><span></span>";

      row.append(avatar, bubble);
      chatMessages.appendChild(row);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // safety: hide the indicator if the "stop typing" event never arrives
    typingHideTimer = setTimeout(() => setManagerTypingIndicator(false), 4000);
  }

  function loadChatHistory(customerId, unreadCount = 0) {
    const chatLoading = document.getElementById("chat-loading");

    chatLoading.style.display = "flex";

    fetch(`/project/loadchats/${customerId}`,{
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        chatLoading.style.display = "none";

        const container = document.querySelector(".chat-messages");
        container.innerHTML = "";
        lastRenderedDay = null;

        let messages = [];

        if(Array.isArray(data)) {
          messages = data;
        } else if (data.data && Array.isArray(data.data)) {
          messages = data.data;
        }

        if(messages.length === 0) {
          console.log("No messages found");
        }

        const dividerIndex = unreadCount > 0 && messages.length >= unreadCount
          ? messages.length - unreadCount
          : -1;

        messages.forEach((msg, index) => {
          if (index === dividerIndex) appendNewMessageDivider(container);
          let dateVal = msg.created_at ? new Date(msg.created_at) : new Date();
          renderMessage(msg.message, msg.sender, dateVal);
        });

        container.scrollTop = container.scrollHeight;
      })
        .catch(err => console.log(err));
  }

   function renderMessage(text, sender, date) {
    const chatMessages = document.querySelector(".chat-messages");
    const messageDate = date instanceof Date && !isNaN(date) ? date : new Date();

    appendDaySeparator(chatMessages, messageDate);

    const messageWrap = document.createElement("div");
    messageWrap.className = `message-wrap ${sender}`;

    const messageBubble = document.createElement("div");
    messageBubble.className = "message-bubble";
    messageBubble.textContent = text;

    const dateElement = document.createElement("p");
    dateElement.className = "message-date";
    dateElement.textContent = formattedDate(messageDate);
    dateElement.style.display = "none";

    messageBubble.addEventListener("mouseover", () => dateElement.style.display = "block");
    messageBubble.addEventListener("mouseout", () => dateElement.style.display = "none");

    messageWrap.append(dateElement);
    messageWrap.append(messageBubble);
    chatMessages.appendChild(messageWrap);

    const typingRow = document.getElementById("typing-indicator");
    if (typingRow) chatMessages.appendChild(typingRow);

    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function slidingDisplay(content, status) {
    const type = ["success", "warning", "error"].includes(status) ? status : "warning";

    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);

    managerToast.classList.remove("hide", "show", "success", "warning", "error");
    managerToast.classList.add(type);

    toastIcon.innerHTML = TOAST_ICONS[type];
    toastTitle.textContent = TOAST_TITLES[type];
    toastSubtitle.textContent = content;

    // Reset the countdown bar so it replays cleanly
    toastProgressBar.style.animation = "none";
    void toastProgressBar.offsetWidth;
    toastProgressBar.style.animation = "";

    managerToast.style.display = "flex";
    void managerToast.offsetWidth;
    managerToast.classList.add("show");

    toastTimer = setTimeout(hideToast, TOAST_DURATION);
  }

  // ============================================================
  // Notifications
  // ============================================================
  const NOTIF_ICONS = {
    chat: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.4 8.6 8.6 0 0 1-3.9-.9L3 21l1.9-5.6A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    megaphone: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14 8.5a5 5 0 0 1 0 7M17 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    personAdd: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="9" cy="8" r="4" stroke="currentColor" stroke-width="2"/><path d="M2 20c0-3.9 3.1-6 7-6s7 2.1 7 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19 8v6M16 11h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    checkCircle: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8 12.5l2.6 2.6L16 9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  const MANAGER_NOTIF_ICON = { message: "chat", due: "clock", post: "megaphone", customer: "personAdd" };
  const MANAGER_NOTIF_TAB = { chat: "chat", customer: "customer", community: "community", cashflow: "cashflow" };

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
      icon.innerHTML = NOTIF_ICONS[MANAGER_NOTIF_ICON[n.type] || "chat"];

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

        // Message notifications open that customer's conversation directly in the chat tab
        if (n.link_tab === "chat" && n.link_id) {
          const opened = openCustomerChat(n.link_id);
          if (opened) return;
        }

        const tab = MANAGER_NOTIF_TAB[n.link_tab];
        if (tab) showTab(tab);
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

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeNotifPanel();
  });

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
  // Community
  // ============================================================
  const POST_TYPE_LABELS = { announcement: "Announcement", new_design: "New design", promo: "Promo", tip: "Tip" };

  let postsCache = [];
  let composerType = "announcement";
  let composerWhen = "schedule";
  let editingPostId = null;
  let postPhotoFile = null;

  const postTypePills = document.getElementById("post-type-pills");
  const whenToggle = document.getElementById("when-toggle");
  const scheduleFields = document.getElementById("schedule-fields");
  const scheduleHint = document.getElementById("schedule-hint");
  const postDateInput = document.getElementById("post-date");
  const postTimeInput = document.getElementById("post-time");
  const postTitleInput = document.getElementById("post-title");
  const postMessageInput = document.getElementById("post-message");
  const postPinnedInput = document.getElementById("post-pinned");
  const postNotifyInput = document.getElementById("post-notify");
  const submitPostBtn = document.getElementById("submit-post-btn");
  const saveDraftBtn = document.getElementById("save-draft-btn");
  const postPhotoBox = document.getElementById("post-photo-box");
  const postPhotoInput = document.getElementById("post-photo-input");
  const postPhotoPreview = document.getElementById("post-photo-preview");

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toDateInputValue(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function toTimeInputValue(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function formatScheduledDate(value) {
    const date = new Date(value);
    if (isNaN(date)) return "";
    const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return `${day}, ${time}`;
  }

  function formatFullScheduled(value) {
    const date = new Date(value);
    if (isNaN(date)) return "";
    const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return `${day} at ${time}`;
  }

  function updateScheduleHint() {
    if (!scheduleHint) return;
    if (!postDateInput.value || !postTimeInput.value) {
      scheduleHint.textContent = "Choose a date and time for this post.";
      return;
    }
    const value = new Date(`${postDateInput.value}T${postTimeInput.value}`);
    scheduleHint.textContent = `Goes live ${formatFullScheduled(value)}.`;
  }

  function setPostPhotoPreview(path) {
    if (path) {
      postPhotoPreview.src = path;
      postPhotoBox.classList.add("has-photo");
    } else {
      postPhotoPreview.removeAttribute("src");
      postPhotoBox.classList.remove("has-photo");
    }
  }

  document.querySelector(".post-photo-empty").addEventListener("click", () => postPhotoInput.click());
  document.getElementById("post-photo-change").addEventListener("click", () => postPhotoInput.click());

  postPhotoInput.addEventListener("change", function() {
    const file = this.files && this.files[0];
    this.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      slidingDisplay("Only PNG, JPG or WEBP images are allowed", "warning");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      slidingDisplay("Image must be 5 MB or smaller", "warning");
      return;
    }

    postPhotoFile = file;
    setPostPhotoPreview(URL.createObjectURL(file));
  });

  function updateSubmitLabel() {
    if (editingPostId) {
      submitPostBtn.textContent = "Update post";
    } else if (composerWhen === "now") {
      submitPostBtn.textContent = "Post now";
    } else {
      submitPostBtn.textContent = "Schedule post";
    }
  }

  function setDefaultSchedule() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(8, 0, 0, 0);
    postDateInput.value = toDateInputValue(tomorrow);
    postTimeInput.value = toTimeInputValue(tomorrow);
  }

  postTypePills.addEventListener("click", (e) => {
    const btn = e.target.closest(".type-pill");
    if (!btn) return;
    composerType = btn.dataset.type;
    postTypePills.querySelectorAll(".type-pill").forEach(b => b.classList.toggle("active", b === btn));
  });

  whenToggle.addEventListener("click", (e) => {
    const btn = e.target.closest(".when-btn");
    if (!btn) return;
    composerWhen = btn.dataset.when;
    whenToggle.querySelectorAll(".when-btn").forEach(b => b.classList.toggle("active", b === btn));
    scheduleFields.classList.toggle("hidden", composerWhen !== "schedule");
    updateSubmitLabel();
    updateScheduleHint();
  });

  postDateInput.addEventListener("input", updateScheduleHint);
  postDateInput.addEventListener("change", updateScheduleHint);
  postTimeInput.addEventListener("input", updateScheduleHint);
  postTimeInput.addEventListener("change", updateScheduleHint);

  function renderPostLists() {
    const scheduledList = document.getElementById("scheduled-list");
    const publishedList = document.getElementById("published-list");

    const scheduled = postsCache
      .filter(p => p.status === "scheduled" || p.status === "draft")
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "draft" ? -1 : 1;
        return new Date(a.scheduled_at) - new Date(b.scheduled_at);
      });

    const published = postsCache
      .filter(p => p.status === "published")
      .sort((a, b) => new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at));

    document.getElementById("scheduled-count").textContent = scheduled.length;
    document.getElementById("published-count").textContent = published.length;

    scheduledList.innerHTML = "";
    if (scheduled.length === 0) {
      scheduledList.innerHTML = '<p class="aside-empty">No scheduled posts.</p>';
    }

    scheduled.forEach(post => {
      const card = document.createElement("div");
      card.className = "aside-card scheduled";

      const title = document.createElement("p");
      title.className = "aside-card-title";
      title.textContent = post.title;

      const meta = document.createElement("div");
      meta.className = "aside-card-meta";

      const badge = document.createElement("span");
      badge.className = `post-type-badge ${post.post_type}`;
      badge.textContent = POST_TYPE_LABELS[post.post_type] || post.post_type;

      const when = document.createElement("span");
      when.textContent = post.status === "draft" ? "Draft" : formatScheduledDate(post.scheduled_at);

      meta.append(badge, when);

      const actions = document.createElement("div");
      actions.className = "aside-card-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "aside-action edit";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => startEditPost(post));

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "aside-action cancel";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => cancelPost(post));

      actions.append(editBtn, cancelBtn);
      card.append(title, meta, actions);
      scheduledList.appendChild(card);
    });

    publishedList.innerHTML = "";
    if (published.length === 0) {
      publishedList.innerHTML = '<p class="aside-empty">No published posts yet.</p>';
    }

    published.forEach(post => {
      const card = document.createElement("div");
      card.className = "aside-card published";

      const title = document.createElement("p");
      title.className = "aside-card-title";
      title.textContent = post.title;

      const meta = document.createElement("div");
      meta.className = "aside-card-meta";
      const likes = Number(post.likes || 0);
      meta.textContent = `${timeAgo(post.published_at || post.created_at)} · ${likes} like${likes === 1 ? "" : "s"}`;

      card.append(title, meta);
      publishedList.appendChild(card);
    });
  }

  async function loadPosts() {
    try {
      const res = await fetch("/project/posts", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      postsCache = Array.isArray(data) ? data : [];
      renderPostLists();
    } catch (error) {
      console.log("Posts error", error);
    }
  }

  async function cancelPost(post) {
    try {
      const res = await fetch(`/project/posts/${post.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to cancel post");

      slidingDisplay("Scheduled post cancelled", "success");
      if (String(editingPostId) === String(post.id)) resetComposer();
      loadPosts();
    } catch (error) {
      slidingDisplay(error.message || "Failed to cancel post", "error");
    }
  }

  function startEditPost(post) {
    editingPostId = post.id;
    composerType = post.post_type;
    postTypePills.querySelectorAll(".type-pill").forEach(b => b.classList.toggle("active", b.dataset.type === post.post_type));

    postTitleInput.value = post.title || "";
    postMessageInput.value = post.message || "";
    postPinnedInput.checked = Boolean(Number(post.pinned));
    postNotifyInput.checked = Boolean(Number(post.notify_customers));

    postPhotoFile = null;
    setPostPhotoPreview(post.photo_path || null);

    if (post.scheduled_at) {
      const date = new Date(post.scheduled_at);
      postDateInput.value = toDateInputValue(date);
      postTimeInput.value = toTimeInputValue(date);
    } else {
      setDefaultSchedule();
    }

    composerWhen = post.status === "published" ? "now" : "schedule";
    whenToggle.querySelectorAll(".when-btn").forEach(b => b.classList.toggle("active", b.dataset.when === composerWhen));
    scheduleFields.classList.toggle("hidden", composerWhen !== "schedule");
    saveDraftBtn.style.display = "none";

    updateSubmitLabel();
    updateScheduleHint();

    document.getElementById("community").scrollTop = 0;
    postTitleInput.focus();
  }

  function resetComposer() {
    editingPostId = null;
    composerType = "announcement";
    postTypePills.querySelectorAll(".type-pill").forEach(b => b.classList.toggle("active", b.dataset.type === "announcement"));

    postTitleInput.value = "";
    postMessageInput.value = "";
    postPinnedInput.checked = false;
    postNotifyInput.checked = true;

    postPhotoFile = null;
    setPostPhotoPreview(null);
    postPhotoInput.value = "";

    composerWhen = "schedule";
    whenToggle.querySelectorAll(".when-btn").forEach(b => b.classList.toggle("active", b.dataset.when === "schedule"));
    scheduleFields.classList.remove("hidden");
    saveDraftBtn.style.display = "";

    setDefaultSchedule();
    updateSubmitLabel();
    updateScheduleHint();
  }

  async function savePost(targetStatus) {
    const title = postTitleInput.value.trim();
    const message = postMessageInput.value.trim();

    if (!title) {
      slidingDisplay("Post title is required", "warning");
      postTitleInput.focus();
      return;
    }

    if (!message) {
      slidingDisplay("Post message is required", "warning");
      postMessageInput.focus();
      return;
    }

    let scheduledAt = null;

    if (targetStatus === "scheduled") {
      if (!postDateInput.value || !postTimeInput.value) {
        slidingDisplay("Please choose a date and time to schedule this post", "warning");
        return;
      }

      const scheduledDate = new Date(`${postDateInput.value}T${postTimeInput.value}`);
      if (scheduledDate.getTime() <= Date.now()) {
        slidingDisplay("Scheduled time must be in the future", "warning");
        return;
      }

      scheduledAt = `${postDateInput.value}T${postTimeInput.value}:00`;
    }

    const payload = {
      post_type: composerType,
      title,
      message,
      status: targetStatus,
      pinned: postPinnedInput.checked,
      notify_customers: postNotifyInput.checked,
      scheduled_at: scheduledAt
    };

    const isEditing = Boolean(editingPostId);

    try {
      const res = await fetch(isEditing ? `/project/posts/${editingPostId}` : "/project/posts", {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to save post");

      const post = data.post;

      if (postPhotoFile && post) {
        const formData = new FormData();
        formData.append("photo", postPhotoFile);

        const photoRes = await fetch(`/project/posts/${post.id}/photo`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        });

        if (!photoRes.ok) {
          const photoData = await photoRes.json().catch(() => ({}));
          slidingDisplay(photoData.message || "Post saved, but the photo failed to upload", "warning");
        }
      }

      if (targetStatus === "published") {
        slidingDisplay(isEditing ? "Post updated" : "Post published", "success");
      } else if (targetStatus === "scheduled") {
        slidingDisplay(isEditing ? "Post updated" : "Post scheduled", "success");
      } else {
        slidingDisplay("Draft saved", "success");
      }

      resetComposer();
      loadPosts();
    } catch (error) {
      console.log(error.message);
      slidingDisplay(error.message || "Failed to save post", "error");
    }
  }

  submitPostBtn.addEventListener("click", () => {
    savePost(composerWhen === "now" ? "published" : "scheduled");
  });

  saveDraftBtn.addEventListener("click", () => savePost("draft"));

  setDefaultSchedule();
  updateScheduleHint();
