/**
 * ============================================================================
 * PLASTIC-FREE KADALEKAYI PARISHE 2026 - CLIENT SCRIPT
 * Hosted by RNSIT MUNSoc
 * ============================================================================
 */

(function () {
  'use strict';

  // --- CONFIGURATION ---
  const CONFIG = {
    // Organizers: Paste your deployed Google Apps Script Web App URL here
    // Example: "https://script.google.com/macros/s/AKfycbx.../exec"
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbxOVpMx5F70k6bs_IraShiUBY10Knf1ipfCsloewx63Au6Ro_miVIWuRnaWxYDgkBZn/exec",

    ALLOWED_SEMESTERS: ["1", "3", "5", "7"],
    MIN_BAG_COUNT: 3,
    MAX_FILE_SIZE_MB: 10,
    STORAGE_KEYS: {
      REGISTERED_USNS: "rnsit_munsoc_parishe_reg_usns",
      SUBMITTED_USNS: "rnsit_munsoc_parishe_sub_usns"
    }
  };

  // State
  let boothPhotoBase64 = null;
  let boothPhotoName = "";

  // DOM Elements (resolved on DOMContentLoaded)
  let regForm, regAlert, regSuccessView, submitRegBtn;
  let nameInput, usnInput, deptInput, semSelect, emailInput, phoneInput;
  let boothOverlay, btnCloseBooth, formBooth, boothAlert, boothSuccessView, submitBoothBtn;
  let boothUsnInput, boothNameInput, boothBagCountInput, boothPhotoInput;
  let boothDropzone, dropzoneEmpty, dropzonePreview, boothPreviewImg, boothFilename;

  document.addEventListener("DOMContentLoaded", () => {
    // Registration elements
    regForm = document.getElementById("form-registration");
    regAlert = document.getElementById("reg-alert");
    regSuccessView = document.getElementById("reg-success-view");
    submitRegBtn = document.getElementById("btn-submit-reg");

    nameInput = document.getElementById("reg-name");
    usnInput = document.getElementById("reg-usn");
    deptInput = document.getElementById("reg-dept");
    semSelect = document.getElementById("reg-sem");
    emailInput = document.getElementById("reg-email");
    phoneInput = document.getElementById("reg-phone");

    // Event Photo Booth elements (for venue QR code)
    boothOverlay = document.getElementById("booth-overlay");
    btnCloseBooth = document.getElementById("btn-close-booth");
    formBooth = document.getElementById("form-booth");
    boothAlert = document.getElementById("booth-alert");
    boothSuccessView = document.getElementById("booth-success-view");
    submitBoothBtn = document.getElementById("btn-submit-booth");

    boothUsnInput = document.getElementById("booth-usn");
    boothNameInput = document.getElementById("booth-name");
    boothBagCountInput = document.getElementById("booth-bag-count");
    boothPhotoInput = document.getElementById("booth-photo-input");
    boothDropzone = document.getElementById("booth-dropzone");
    dropzoneEmpty = document.getElementById("dropzone-empty");
    dropzonePreview = document.getElementById("dropzone-preview");
    boothPreviewImg = document.getElementById("booth-preview-img");
    boothFilename = document.getElementById("booth-filename");

    initRegistration();
    initPhotoBooth();
    initGuidelinesModal();
    checkUrlRoute();
    initInteractivePeanuts();
  });

  // --- 0. INTERACTIVE VIBRATING PEANUTS (MOUSE & TOUCH RESPONSIVE) ---
  function initInteractivePeanuts() {
    const peanuts = document.querySelectorAll(".peanut-component:not(.peanut-trigger-icon)");

    peanuts.forEach(peanut => {
      // Click / Tap listener
      const triggerShake = (e) => {
        // Prevent default zoom or synthetic click lag
        if (e && e.type === "touchstart") {
          e.preventDefault();
        }

        peanut.classList.add("is-vibrating");

        // Mobile physical haptic vibration if supported by phone
        try {
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate([25, 30, 25]);
          }
        } catch (err) {
          // ignore if denied by browser policy
        }

        // Spawn a cute floaty particle
        spawnPeanutParticle(peanut);

        setTimeout(() => {
          peanut.classList.remove("is-vibrating");
        }, 650);
      };

      // Mouse click & Mobile Touch listeners
      peanut.addEventListener("click", triggerShake);
      peanut.addEventListener("touchstart", triggerShake, { passive: false });

      // Keyboard support
      peanut.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          triggerShake();
        }
      });
    });
  }

  function spawnPeanutParticle(parentEl) {
    const particle = document.createElement("span");
    particle.className = "peanut-particle";
    particle.textContent = "🥜";
    particle.setAttribute("aria-hidden", "true");
    parentEl.appendChild(particle);

    setTimeout(() => {
      if (particle.parentNode) {
        particle.parentNode.removeChild(particle);
      }
    }, 600);
  }

  // --- 1. REGISTRATION FORM LOGIC ---
  function initRegistration() {
    if (!regForm) return;

    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      await handleRegistrationSubmit();
    });

    // Track CTA button clicks via Vercel Web Analytics
    document.querySelectorAll(".btn-register, .nav-link-cta").forEach(btn => {
      btn.addEventListener("click", () => {
        trackEvent("CTA_Register_Click", {
          location: btn.classList.contains("nav-link-cta") ? "navbar" : "hero"
        });
      });
    });
  }

  async function handleRegistrationSubmit() {
    hideAlert(regAlert);
    clearAllErrors(regForm);

    const fullName = nameInput.value.trim();
    const usn = usnInput.value.trim().toUpperCase();
    const department = deptInput.value.trim();
    const semester = semSelect.value.trim();
    const email = emailInput.value.trim();
    const phone = phoneInput.value.trim();

    let hasErrors = false;

    // Validate Full Name
    if (!fullName || fullName.length < 2) {
      showInputError("reg-name", "Please enter your full name.");
      hasErrors = true;
    }

    // Validate USN (e.g. 1IB25CS205 / 1RN23CS042)
    const usnRegex = /^[1-4][A-Z0-9]{2}[0-9]{2}[A-Z]{2}[0-9]{3}$/i;
    if (!usn) {
      showInputError("reg-usn", "USN is required.");
      hasErrors = true;
    } else if (!usnRegex.test(usn) && usn.length !== 10) {
      showInputError("reg-usn", "Please enter a valid 10-character USN (e.g. 1IB25CS205).");
      hasErrors = true;
    }

    // Validate Branch / Department
    if (!department || department.length < 2) {
      showInputError("reg-dept", "Please select your branch.");
      hasErrors = true;
    }

    // Validate Semester (must be 1, 3, 5, or 7)
    if (!semester) {
      showInputError("reg-sem", "Please select your semester.");
      hasErrors = true;
    } else if (!CONFIG.ALLOWED_SEMESTERS.includes(semester)) {
      showInputError("reg-sem", "Semester must be 1, 3, 5, or 7.");
      hasErrors = true;
    }

    // Validate Phone (10 digits)
    const phoneRegex = /^[6-9][0-9]{9}$/;
    if (!phone) {
      showInputError("reg-phone", "Phone number is required.");
      hasErrors = true;
    } else if (!phoneRegex.test(phone.replace(/\D/g, ''))) {
      showInputError("reg-phone", "Please enter a valid 10-digit mobile number.");
      hasErrors = true;
    }

    // Validate Email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email) {
      showInputError("reg-email", "Email address is required.");
      hasErrors = true;
    } else if (!emailRegex.test(email)) {
      showInputError("reg-email", "Please enter a valid email address.");
      hasErrors = true;
    }

    if (hasErrors) return;

    // Device-level duplicate check
    const registeredUSNs = getStoredUSNs(CONFIG.STORAGE_KEYS.REGISTERED_USNS);
    if (registeredUSNs.includes(usn)) {
      showAlert(regAlert, "error", `USN ${usn} has already been registered on this device.`);
      return;
    }

    const payload = {
      action: "register",
      fullName,
      usn,
      department,
      semester,
      email,
      phone
    };

    setButtonLoading(submitRegBtn, true, "Registering...");

    try {
      const response = await sendToBackend(payload);

      if (response.status === "success") {
        saveStoredUSN(CONFIG.STORAGE_KEYS.REGISTERED_USNS, usn);

        // Vercel Web Analytics Custom Event
        trackEvent("Registration_Success", {
          department: department,
          semester: semester
        });

        document.getElementById("success-reg-name").textContent = fullName;
        document.getElementById("success-reg-usn").textContent = usn;

        regForm.setAttribute("hidden", "true");
        regSuccessView.removeAttribute("hidden");
      } else {
        showAlert(regAlert, "error", response.message || "Failed to register. Please try again.");
      }
    } catch (err) {
      showAlert(regAlert, "error", "Network error. Please check your internet connection.");
      console.error("Registration error:", err);
    } finally {
      setButtonLoading(submitRegBtn, false);
    }
  }

  // --- 2. PHOTO BOOTH QR CODE ROUTING & FORM ---
  function checkUrlRoute() {
    const urlParams = new URLSearchParams(window.location.search);
    const action = urlParams.get("action");
    const hash = window.location.hash.toLowerCase();

    // If participant scans venue QR code (e.g. ?action=submit or #submit)
    if (action === "submit" || hash === "#submit" || hash === "#booth") {
      openBoothModal();
    }
  }

  function initPhotoBooth() {
    if (!boothOverlay || !formBooth) return;

    if (btnCloseBooth) {
      btnCloseBooth.addEventListener("click", closeBoothModal);
    }

    boothOverlay.addEventListener("click", (e) => {
      if (e.target === boothOverlay) closeBoothModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !boothOverlay.hasAttribute("hidden")) {
        closeBoothModal();
      }
    });

    // Photo input & dropzone
    if (boothPhotoInput) {
      boothPhotoInput.addEventListener("change", () => {
        if (boothPhotoInput.files && boothPhotoInput.files.length > 0) {
          handleBoothFile(boothPhotoInput.files[0]);
        }
      });
    }

    formBooth.addEventListener("submit", async (e) => {
      e.preventDefault();
      await handleBoothSubmit();
    });
  }

  function openBoothModal() {
    if (!boothOverlay) return;
    boothOverlay.removeAttribute("hidden");
    document.body.style.overflow = "hidden";
    trackEvent("PhotoBooth_Opened");
  }

  function closeBoothModal() {
    if (!boothOverlay) return;
    boothOverlay.setAttribute("hidden", "true");
    document.body.style.overflow = "";
  }

  function handleBoothFile(file) {
    clearInputError("booth-photo");

    if (!file.type.match(/^image\//)) {
      showInputError("booth-photo", "Please select a valid image file.");
      return;
    }

    const maxBytes = CONFIG.MAX_FILE_SIZE_MB * 1024 * 1024;
    if (file.size > maxBytes) {
      showInputError("booth-photo", `File is too large. Max size is ${CONFIG.MAX_FILE_SIZE_MB}MB.`);
      return;
    }

    boothPhotoName = file.name;
    const reader = new FileReader();
    reader.onload = function (e) {
      boothPhotoBase64 = e.target.result;
      boothPreviewImg.src = boothPhotoBase64;
      boothFilename.textContent = file.name;
      dropzoneEmpty.setAttribute("hidden", "true");
      dropzonePreview.removeAttribute("hidden");
    };
    reader.readAsDataURL(file);
  }

  async function handleBoothSubmit() {
    hideAlert(boothAlert);
    clearAllErrors(formBooth);

    const usn = boothUsnInput.value.trim().toUpperCase();
    const fullName = boothNameInput.value.trim();
    const bagCount = parseInt(boothBagCountInput.value, 10);

    let hasErrors = false;

    if (!usn || usn.length < 5) {
      showInputError("booth-usn", "Please enter your valid USN.");
      hasErrors = true;
    }

    if (!fullName || fullName.length < 2) {
      showInputError("booth-name", "Please enter your full name.");
      hasErrors = true;
    }

    if (isNaN(bagCount) || bagCount < CONFIG.MIN_BAG_COUNT) {
      showInputError("booth-bag-count", `Minimum ${CONFIG.MIN_BAG_COUNT} bags are required.`);
      hasErrors = true;
    }

    if (!boothPhotoBase64) {
      showInputError("booth-photo", "Please take or upload a photograph with your bags.");
      hasErrors = true;
    }

    if (hasErrors) return;

    const submittedUSNs = getStoredUSNs(CONFIG.STORAGE_KEYS.SUBMITTED_USNS);
    if (submittedUSNs.includes(usn)) {
      showAlert(boothAlert, "error", `Bags for USN ${usn} have already been submitted on this device.`);
      return;
    }

    const payload = {
      action: "submit_bags",
      usn,
      fullName,
      bagCount,
      photoBase64: boothPhotoBase64,
      fileName: boothPhotoName || `Bags_${usn}.jpg`
    };

    setButtonLoading(submitBoothBtn, true, "Submitting...");

    try {
      const response = await sendToBackend(payload);
      if (response.status === "success") {
        saveStoredUSN(CONFIG.STORAGE_KEYS.SUBMITTED_USNS, usn);
        trackEvent("Bags_Verified_Success", {
          bagCount: bagCount
        });
        formBooth.setAttribute("hidden", "true");
        boothSuccessView.removeAttribute("hidden");
      } else {
        showAlert(boothAlert, "error", response.message || "Failed to submit. Please try again.");
      }
    } catch (err) {
      showAlert(boothAlert, "error", "Network error while uploading photo.");
      console.error("Booth error:", err);
    } finally {
      setButtonLoading(submitBoothBtn, false);
    }
  }

  // --- 2B. PEANUT POPUP MODALS (FULL GUIDELINES & AICTE ACTIVITY POINTS) ---
  function initGuidelinesModal() {
    setupPeanutModal("btn-open-guidelines", "btn-close-guidelines", "guidelines-overlay", "Guidelines_Opened");
    setupPeanutModal("btn-open-aicte", "btn-close-aicte", "aicte-overlay", "AICTE_Info_Opened");
  }

  function setupPeanutModal(openBtnId, closeBtnId, overlayId, analyticsEvent) {
    const openBtn = document.getElementById(openBtnId);
    const closeBtn = document.getElementById(closeBtnId);
    const overlay = document.getElementById(overlayId);

    if (!openBtn || !closeBtn || !overlay) return;

    const triggerPeanut = openBtn.querySelector(".peanut-trigger-icon");

    const openModal = () => {
      if (triggerPeanut) {
        triggerPeanut.classList.add("is-vibrating");
        spawnPeanutParticle(triggerPeanut);
      }
      try {
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([25, 25, 25]);
        }
      } catch (err) { /* ignore */ }

      setTimeout(() => {
        if (triggerPeanut) triggerPeanut.classList.remove("is-vibrating");
        overlay.removeAttribute("hidden");
        document.body.style.overflow = "hidden";
        if (analyticsEvent) trackEvent(analyticsEvent);
      }, 220);
    };

    const closeModal = () => {
      closeBtn.classList.add("is-vibrating");
      try {
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate(20);
        }
      } catch (err) { /* ignore */ }

      setTimeout(() => {
        closeBtn.classList.remove("is-vibrating");
        overlay.setAttribute("hidden", "true");
        document.body.style.overflow = "";
      }, 180);
    };

    openBtn.addEventListener("click", openModal);
    closeBtn.addEventListener("click", closeModal);

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !overlay.hasAttribute("hidden")) {
        closeModal();
      }
    });
  }

  // --- 3. BACKEND API CLIENT ---
  async function sendToBackend(payload) {
    if (CONFIG.APPS_SCRIPT_URL && CONFIG.APPS_SCRIPT_URL.startsWith("https://script.google.com/")) {
      const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return await response.json();
    }

    // Instant offline/fallback simulation mode
    console.info("Simulating backend response for demo/testing.", payload);
    await new Promise(resolve => setTimeout(resolve, 600));

    return {
      status: "success",
      message: payload.action === "register" ? "Registration recorded successfully!" : "Bags verified and recorded!",
      fileUrl: payload.action === "submit_bags" ? "https://drive.google.com/file/d/mock-preview-id/view" : null
    };
  }

  // --- 4. HELPERS ---
  function showInputError(fieldKey, message) {
    const errorEl = document.getElementById(`err-${fieldKey}`);
    const inputEl = document.getElementById(fieldKey);
    if (errorEl) errorEl.textContent = message;
    if (inputEl) inputEl.classList.add("is-invalid");
  }

  function clearInputError(fieldKey) {
    const errorEl = document.getElementById(`err-${fieldKey}`);
    const inputEl = document.getElementById(fieldKey);
    if (errorEl) errorEl.textContent = "";
    if (inputEl) inputEl.classList.remove("is-invalid");
  }

  function clearAllErrors(formEl) {
    formEl.querySelectorAll(".field-error").forEach(el => el.textContent = "");
    formEl.querySelectorAll(".field-input, .field-select").forEach(el => el.classList.remove("is-invalid"));
  }

  function showAlert(alertEl, type, message) {
    if (!alertEl) return;
    alertEl.className = `form-status-alert alert-${type}`;
    alertEl.textContent = message;
    alertEl.removeAttribute("hidden");
  }

  function hideAlert(alertEl) {
    if (!alertEl) return;
    alertEl.setAttribute("hidden", "true");
    alertEl.textContent = "";
  }

  function setButtonLoading(btn, isLoading, loadingText) {
    if (!btn) return;
    const spinner = btn.querySelector(".btn-spinner");
    const label = btn.querySelector(".btn-label");

    if (isLoading) {
      btn.disabled = true;
      if (spinner) spinner.removeAttribute("hidden");
      if (label && loadingText) {
        btn.dataset.originalText = label.textContent;
        label.textContent = loadingText;
      }
    } else {
      btn.disabled = false;
      if (spinner) spinner.setAttribute("hidden", "true");
      if (label && btn.dataset.originalText) {
        label.textContent = btn.dataset.originalText;
      }
    }
  }

  function getStoredUSNs(key) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  function saveStoredUSN(key, usn) {
    try {
      const list = getStoredUSNs(key);
      if (!list.includes(usn)) {
        list.push(usn);
        localStorage.setItem(key, JSON.stringify(list));
      }
    } catch (e) {
      console.warn("localStorage quota exceeded", e);
    }
  }

  // --- 5. VERCEL WEB ANALYTICS HELPER ---
  function trackEvent(name, data) {
    try {
      if (typeof window !== "undefined" && typeof window.va === "function") {
        if (data) {
          window.va("event", { name: name, data: data });
        } else {
          window.va("event", { name: name });
        }
      }
    } catch (err) {
      console.debug("Analytics event error:", err);
    }
  }

})();
