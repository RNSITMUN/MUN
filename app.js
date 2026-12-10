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
    CHAMPION_MIN_BAGS: 20,
    REGISTRATION_OPEN: false,
    SUBMISSIONS_OPEN: false,
    CERTIFICATES_RELEASED: true,
    MAX_FILE_SIZE_MB: 15,
    IMAGE_MAX_DIM: 1280,
    IMAGE_JPEG_QUALITY: 0.84,
    BACKEND_TIMEOUT_MS: 35000,
    STORAGE_KEYS: {
      REGISTERED_USNS: "rnsit_munsoc_parishe_reg_usns",
      SUBMITTED_USNS: "rnsit_munsoc_parishe_sub_usns",
      FEEDBACK_USNS: "rnsit_munsoc_parishe_fb_usns",
      PENDING_FEEDBACK: "rnsit_munsoc_parishe_pending_fb"
    },
    BRANCH_SLOT_DAYS: {
      "CSE (AI & ML)": "Wednesday, Dec 2nd",
      "CSE (DS)": "Wednesday, Dec 2nd",
      "CSE (Cyber Security)": "Wednesday, Dec 2nd",
      "AI&DS": "Wednesday, Dec 2nd",
      "CSE": "Thursday, Dec 3rd",
      "CIVIL": "Thursday, Dec 3rd",
      "MCA": "Thursday, Dec 3rd",
      "ISE": "Friday, Dec 4th",
      "CSBS": "Friday, Dec 4th",
      "ECE": "Friday, Dec 4th",
      "VLSI - Design and Technology": "Friday, Dec 4th",
      "MECH": "Friday, Dec 4th",
      "EEE": "Friday, Dec 4th",
      "MBA": "Friday, Dec 4th"
    }
  };

  function getSlotDayForBranch(branch) {
    return CONFIG.BRANCH_SLOT_DAYS[branch] || "Dec 2–4, 2026";
  }

  // State
  let boothPhotoBase64 = null;
  let regUsnLocked = false;
  let regSubmitting = false;
  let boothSubmitting = false;
  let usnCheckTimer = null;
  let lastCheckedUsn = "";
  let usnCheckSeq = 0;
  let leaderboardEntries = [];
  let leaderboardHighlightUsns = new Set();
  let leaderboardFetchInFlight = false;
  let lastLeaderboardFetchMs = 0;
  let boothPhotoName = "";
  let boothGeotagText = "";
  let camStream = null;
  let camFacingMode = "environment";
  let gpsWatchId = null;
  let reverseGeocodeAcc = Infinity;
  let reverseGeocodeCoords = { lat: null, lng: null };
  let reverseGeocodePromise = null;
  let mapTileState = { img: null, ready: false, fracX: 0.5, fracY: 0.5, key: "" };
  let gpsState = {
    locked: false,
    denied: false,
    addressResolved: false,
    lat: null,
    lng: null,
    accuracy: null,
    titleLine: "Acquiring location...",
    streetLine: "Waiting for GPS address...",
    address: ""
  };

  // DOM Elements (resolved on DOMContentLoaded)
  let regForm, regAlert, regSuccessView, submitRegBtn;
  let nameInput, usnInput, deptInput, semSelect, emailInput, phoneInput;
  let boothOverlay, btnCloseBooth, formBooth, boothAlert, boothSuccessView, submitBoothBtn;
  let boothUsnInput, boothNameInput, boothDeptSelect, boothSemSelect, boothEmailInput, boothBagCountInput, boothPhotoInput;
  let boothHearAboutSelect, boothHearOtherWrap, boothHearOtherInput;
  let boothDropzone, dropzonePreview, boothPreviewImg, boothFilename, boothGeotagMeta;
  let photoPickerRow, geotagCamBox, geotagVideo, camGpsDot, camGpsStatus;
  let camLiveMapImg, camLiveTitle, camLiveStreet, camLiveCoords, camLiveTime;
  let btnOpenCam, btnFlipCam, btnCaptureCam, btnCloseCam, btnRetakePhoto;
  let photoLightboxOverlay, lightboxPreviewImg, btnPreviewLarge, btnDownloadPhoto, btnDownloadLightbox, btnCloseLightbox;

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
    boothDeptSelect = document.getElementById("booth-dept");
    boothSemSelect = document.getElementById("booth-sem");
    boothEmailInput = document.getElementById("booth-email");
    boothBagCountInput = document.getElementById("booth-bag-count");
    boothPhotoInput = document.getElementById("booth-photo-input");
    boothHearAboutSelect = document.getElementById("booth-hear-about");
    boothHearOtherWrap = document.getElementById("booth-hear-other-wrap");
    boothHearOtherInput = document.getElementById("booth-hear-other");
    boothDropzone = document.getElementById("booth-dropzone");
    dropzonePreview = document.getElementById("dropzone-preview");
    boothPreviewImg = document.getElementById("booth-preview-img");
    boothFilename = document.getElementById("booth-filename");
    boothGeotagMeta = document.getElementById("booth-geotag-meta");
    photoPickerRow = document.getElementById("photo-picker-row");
    geotagCamBox = document.getElementById("geotag-cam-box");
    geotagVideo = document.getElementById("geotag-video");
    camGpsDot = document.getElementById("gps-status-dot");
    camGpsStatus = document.getElementById("cam-gps-status");
    camLiveMapImg = document.getElementById("cam-live-map-img");
    camLiveTitle = document.getElementById("cam-live-title");
    camLiveStreet = document.getElementById("cam-live-street");
    camLiveCoords = document.getElementById("cam-live-coords");
    camLiveTime = document.getElementById("cam-live-time");
    btnOpenCam = document.getElementById("btn-open-geotag-cam");
    btnFlipCam = document.getElementById("btn-flip-cam");
    btnCaptureCam = document.getElementById("btn-capture-geotag");
    btnCloseCam = document.getElementById("btn-close-cam");
    btnRetakePhoto = document.getElementById("btn-retake-photo");
    photoLightboxOverlay = document.getElementById("photo-lightbox-overlay");
    lightboxPreviewImg = document.getElementById("lightbox-preview-img");
    btnPreviewLarge = document.getElementById("btn-preview-large");
    btnDownloadPhoto = document.getElementById("btn-download-photo");
    btnDownloadLightbox = document.getElementById("btn-download-lightbox");
    btnCloseLightbox = document.getElementById("btn-close-lightbox");

    initHeroOdometers();
    initRegistration();
    initPhotoBooth();
    initGuidelinesModal();
    initLeaderboard();
    initCertificatePortal();
    initEventThankYouModal();
    checkUrlRoute();
    initInteractivePeanuts();
    setTimeout(flushPendingFeedbackQueue, 1500);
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
    particle.setAttribute("aria-hidden", "true");
    particle.innerHTML =
      '<svg width="12" height="18" viewBox="0 0 40 60" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M20 3C13.5 3 8 8.5 8 15C8 20 11 23.5 13.5 26.5C11 29.5 8 33 8 38C8 46.5 13.5 53 20 53C26.5 53 32 46.5 32 38C32 33 29 29.5 26.5 26.5C29 23.5 32 20 32 15C32 8.5 26.5 3 20 3Z" fill="#C98A53" stroke="#5E3516" stroke-width="2.6"/>' +
      '</svg>';
    parentEl.appendChild(particle);

    setTimeout(() => {
      if (particle.parentNode) {
        particle.parentNode.removeChild(particle);
      }
    }, 600);
  }

  // --- 1. REGISTRATION FORM LOGIC ---
  function setRegistrationLockState(isLocked, info) {
    regUsnLocked = isLocked;
    const lockTargets = [nameInput, deptInput, semSelect, emailInput, phoneInput, submitRegBtn];
    lockTargets.forEach(el => {
      if (el) el.disabled = isLocked;
    });

    if (isLocked) {
      const regUsn = (info && info.usn) || (usnInput ? usnInput.value.trim().toUpperCase() : "");
      const dept = info && info.department ? info.department : "";
      const fullName = info && info.fullName ? info.fullName : "";
      const whoLabel = fullName ? `${fullName} (${regUsn})` : `USN ${regUsn}`;
      const headline = dept
        ? `Already Registered — ${whoLabel} • ${getSlotDayForBranch(dept)}`
        : `Already Registered — ${whoLabel}`;
      showStructuredSuccessAlert(
        regAlert,
        headline,
        "Fold newspapers, craft sturdy bags & help make Kadalekayi Parishe 2026 plastic-free!"
      );
      if (regForm) clearAllErrors(regForm);
    } else {
      hideAlert(regAlert);
    }
  }

  async function checkRegistrationUsn(rawUsn) {
    const usn = String(rawUsn || "").trim().toUpperCase();
    clearTimeout(usnCheckTimer);

    if (usn.length !== 10 || !isValidUSN(usn)) {
      lastCheckedUsn = "";
      if (regUsnLocked) setRegistrationLockState(false);
      return;
    }

    if (usn === lastCheckedUsn) return;
    lastCheckedUsn = usn;
    const seq = ++usnCheckSeq;

    // Only pre-lock from device storage when offline/demo backend is active
    if (!isLiveBackendConfigured()) {
      const localRegistered = getStoredUSNs(CONFIG.STORAGE_KEYS.REGISTERED_USNS);
      if (localRegistered.includes(usn)) {
        setRegistrationLockState(true, { usn });
      }
      return;
    }

    try {
      const response = await sendToBackend({ action: "check_registration", usn });
      if (seq !== usnCheckSeq) return;
      if (!usnInput || usnInput.value.trim().toUpperCase() !== usn) return;

      if (response && response.status === "success" && response.registered) {
        saveStoredUSN(CONFIG.STORAGE_KEYS.REGISTERED_USNS, usn);
        setRegistrationLockState(true, {
          usn,
          fullName: response.fullName || "",
          department: response.department || ""
        });
      } else if (response && response.status === "success" && response.registered === false) {
        removeStoredUSN(CONFIG.STORAGE_KEYS.REGISTERED_USNS, usn);
        if (regUsnLocked) setRegistrationLockState(false);
      }
    } catch (err) {
      // Transient check failure leaves form open for normal registration
    }
  }

  function initRegistration() {
    if (!regForm) return;

    if (!CONFIG.REGISTRATION_OPEN) {
      regForm.classList.add("is-event-closed");
      regForm.querySelectorAll("input, select, button").forEach((el) => {
        el.disabled = true;
      });
    }

    if (usnInput && CONFIG.REGISTRATION_OPEN) {
      usnInput.addEventListener("input", () => {
        clearInputError("reg-usn");
        const currentUsn = usnInput.value.trim().toUpperCase();
        if (regUsnLocked && currentUsn !== lastCheckedUsn) {
          setRegistrationLockState(false);
        }
        clearTimeout(usnCheckTimer);
        if (currentUsn.length === 10 && isValidUSN(currentUsn)) {
          usnCheckTimer = setTimeout(() => {
            checkRegistrationUsn(currentUsn);
          }, 250);
        } else {
          lastCheckedUsn = "";
        }
      });

      usnInput.addEventListener("blur", () => {
        const currentUsn = usnInput.value.trim().toUpperCase();
        if (currentUsn.length === 10 && isValidUSN(currentUsn) && currentUsn !== lastCheckedUsn) {
          checkRegistrationUsn(currentUsn);
        }
      });
    }

    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!CONFIG.REGISTRATION_OPEN || regUsnLocked) return;
      await handleRegistrationSubmit();
    });

    // Track CTA button & WhatsApp contact clicks via Vercel Web Analytics
    document.querySelectorAll(".btn-register, .nav-link-cta").forEach(btn => {
      btn.addEventListener("click", () => {
        if (!CONFIG.REGISTRATION_OPEN) return;
        trackEvent("CTA_Register_Click", {
          location: btn.classList.contains("nav-link-cta") ? "navbar" : "hero"
        });
      });
    });

    document.querySelectorAll("[data-wa]").forEach(link => {
      link.addEventListener("click", () => {
        trackEvent("WhatsApp_Help_Click", {
          contact: link.getAttribute("data-wa")
        });
      });
    });
  }

  async function handleRegistrationSubmit() {
    if (!CONFIG.REGISTRATION_OPEN) {
      showAlert(regAlert, "error", "Registrations have officially concluded. Thank you for contributing!");
      return;
    }
    if (regSubmitting || regUsnLocked) return;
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
    if (!usn) {
      showInputError("reg-usn", "USN is required.");
      hasErrors = true;
    } else if (!isValidUSN(usn)) {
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
    if (!email) {
      showInputError("reg-email", "Email address is required.");
      hasErrors = true;
    } else if (!isValidEmail(email)) {
      showInputError("reg-email", "Please enter a valid email address.");
      hasErrors = true;
    }

    if (hasErrors) return;

    // Only block from localStorage when running offline/demo without a live Google Sheet backend
    if (!isLiveBackendConfigured()) {
      const registeredUSNs = getStoredUSNs(CONFIG.STORAGE_KEYS.REGISTERED_USNS);
      if (registeredUSNs.includes(usn)) {
        setRegistrationLockState(true, { usn });
        return;
      }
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

    regSubmitting = true;
    setButtonLoading(submitRegBtn, true, "Registering...");

    try {
      const response = await sendToBackend(payload, {
        maxRetries: 2,
        onRetry: (attempt) => {
          updateButtonLoadingLabel(submitRegBtn, `Retrying (${attempt}/2)...`);
        }
      });

      if (response.status === "success") {
        saveStoredUSN(CONFIG.STORAGE_KEYS.REGISTERED_USNS, usn);

        // Vercel Web Analytics Custom Event
        trackEvent("Registration_Success", {
          department: department,
          semester: semester
        });

        document.getElementById("success-reg-name").textContent = fullName;
        document.getElementById("success-reg-usn").textContent = usn;
        const successBranchEl = document.getElementById("success-reg-branch");
        const successDayEl = document.getElementById("success-reg-day");
        if (successBranchEl) successBranchEl.textContent = department;
        if (successDayEl) successDayEl.textContent = getSlotDayForBranch(department);

        regForm.setAttribute("hidden", "true");
        regSuccessView.removeAttribute("hidden");
      } else if (response.code === "DUPLICATE_USN") {
        saveStoredUSN(CONFIG.STORAGE_KEYS.REGISTERED_USNS, usn);
        setRegistrationLockState(true, { usn, ...(response.data || {}) });
      } else {
        showAlert(regAlert, "error", response.message || "Failed to register. Please try again.");
      }
    } catch (err) {
      showAlert(regAlert, "error", "High traffic or weak connection. Please tap Confirm Registration again.");
      console.error("Registration error:", err);
    } finally {
      regSubmitting = false;
      setButtonLoading(submitRegBtn, false);
      if (regUsnLocked && submitRegBtn) {
        submitRegBtn.disabled = true;
      }
    }
  }

  // --- 2. PHOTO BOOTH QR CODE ROUTING & FORM ---
  function checkUrlRoute() {
    const urlParams = new URLSearchParams(window.location.search);
    const action = urlParams.get("action");
    const verifyToken = (urlParams.get("verify") || "").trim();
    const hash = window.location.hash.toLowerCase();

    if (verifyToken) {
      openVerifyCertificateModal(verifyToken);
      return;
    }

    if (action === "certificate" || hash === "#certificate") {
      const isLocalPreview = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (CONFIG.CERTIFICATES_RELEASED || isLocalPreview) {
        openCertificatePortal();
      } else {
        const statusOverlay = document.getElementById("cert-status-overlay");
        if (statusOverlay) {
          statusOverlay.removeAttribute("hidden");
          document.body.style.overflow = "hidden";
        }
      }
      return;
    }

    // If participant scans venue QR code (e.g. ?action=submit or #submit)
    if (action === "submit" || hash === "#submit" || hash === "#booth") {
      if (CONFIG.SUBMISSIONS_OPEN) {
        openBoothModal();
      } else {
        openEventThankYouModal();
      }
    }
  }

  function initPhotoBooth() {
    const heroSubmitBtn = document.getElementById("btn-hero-submit-bags");
    const navSubmitBtn = document.getElementById("btn-nav-submit-bags");

    if (CONFIG.SUBMISSIONS_OPEN) {
      if (heroSubmitBtn) heroSubmitBtn.addEventListener("click", openBoothModal);
      if (navSubmitBtn) navSubmitBtn.addEventListener("click", openBoothModal);
    }

    if (!boothOverlay || !formBooth) return;

    if (btnCloseBooth) {
      btnCloseBooth.addEventListener("click", closeBoothModal);
    }

    boothOverlay.addEventListener("click", (e) => {
      if (e.target === boothOverlay) closeBoothModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (photoLightboxOverlay && !photoLightboxOverlay.hasAttribute("hidden")) {
        closePhotoLightbox();
        return;
      }
      if (!boothOverlay.hasAttribute("hidden")) {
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

    if (boothHearAboutSelect) {
      boothHearAboutSelect.addEventListener("change", () => {
        clearInputError("booth-hear-about");
        const isOther = boothHearAboutSelect.value === "Other";
        if (boothHearOtherWrap) {
          if (isOther) {
            boothHearOtherWrap.removeAttribute("hidden");
          } else {
            boothHearOtherWrap.setAttribute("hidden", "true");
          }
        }
        if (boothHearOtherInput) {
          boothHearOtherInput.required = isOther;
          if (!isOther) {
            boothHearOtherInput.value = "";
            clearInputError("booth-hear-other");
          } else {
            boothHearOtherInput.focus();
          }
        }
      });
    }

    // In-app Geotag Camera controls
    if (btnOpenCam) btnOpenCam.addEventListener("click", openGeotagCamera);
    if (btnFlipCam) btnFlipCam.addEventListener("click", flipGeotagCamera);
    if (btnCaptureCam) btnCaptureCam.addEventListener("click", captureGeotagPhoto);
    if (btnCloseCam) btnCloseCam.addEventListener("click", cancelGeotagCamera);
    if (btnRetakePhoto) btnRetakePhoto.addEventListener("click", resetPhotoSelection);

    // Large photo preview & download controls
    if (boothPreviewImg) boothPreviewImg.addEventListener("click", openPhotoLightbox);
    if (btnPreviewLarge) btnPreviewLarge.addEventListener("click", openPhotoLightbox);
    if (btnDownloadPhoto) btnDownloadPhoto.addEventListener("click", triggerPhotoDownload);
    if (btnDownloadLightbox) btnDownloadLightbox.addEventListener("click", triggerPhotoDownload);
    if (btnCloseLightbox) btnCloseLightbox.addEventListener("click", closePhotoLightbox);
    if (photoLightboxOverlay) {
      photoLightboxOverlay.addEventListener("click", (e) => {
        if (e.target === photoLightboxOverlay) closePhotoLightbox();
      });
    }

    formBooth.addEventListener("submit", async (e) => {
      e.preventDefault();
      await handleBoothSubmit();
    });
  }

  function openBoothModal() {
    if (!CONFIG.SUBMISSIONS_OPEN || !boothOverlay) return;
    boothOverlay.removeAttribute("hidden");
    document.body.style.overflow = "hidden";
    trackEvent("PhotoBooth_Opened");
  }

  function closeBoothModal() {
    if (!boothOverlay) return;
    closePhotoLightbox();
    stopGeotagCamera();
    boothOverlay.setAttribute("hidden", "true");
    document.body.style.overflow = "";
  }

  // --- LIVE GEOTAG CAMERA & GPS STAMP ---
  async function openGeotagCamera() {
    clearInputError("booth-photo");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showInputError("booth-photo", "Camera is not supported in this browser. Please use Upload Photo.");
      return;
    }

    if (photoPickerRow) photoPickerRow.setAttribute("hidden", "true");
    if (dropzonePreview) dropzonePreview.setAttribute("hidden", "true");
    if (geotagCamBox) geotagCamBox.removeAttribute("hidden");

    startGpsTracking();
    await startCameraStream(camFacingMode);
  }

  async function startCameraStream(facingMode) {
    stopCameraStreamOnly();

    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      });

      if (geotagVideo) {
        geotagVideo.srcObject = camStream;
        geotagVideo.classList.toggle("is-mirrored", facingMode === "user");
        await geotagVideo.play();
      }
    } catch (err) {
      stopGeotagCamera();
      if (geotagCamBox) geotagCamBox.setAttribute("hidden", "true");
      if (photoPickerRow) photoPickerRow.removeAttribute("hidden");
      showInputError("booth-photo", "Camera permission denied or unavailable. Please allow Camera or use Upload Photo.");
    }
  }

  async function flipGeotagCamera() {
    camFacingMode = camFacingMode === "environment" ? "user" : "environment";
    await startCameraStream(camFacingMode);
  }

  function approxMetersBetween(lat1, lng1, lat2, lng2) {
    if (lat1 === null || lng1 === null || lat2 === null || lng2 === null) return Infinity;
    const dLat = (lat2 - lat1) * 111320;
    const dLng = (lng2 - lng1) * 111320 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
    return Math.hypot(dLat, dLng);
  }

  function startGpsTracking() {
    if (!navigator.geolocation) {
      updateGpsUi("error", "GPS not supported on this device", "Location unavailable");
      gpsState.denied = true;
      return;
    }

    gpsState.denied = false;
    gpsState.addressResolved = false;
    reverseGeocodeAcc = Infinity;
    reverseGeocodeCoords = { lat: null, lng: null };
    reverseGeocodePromise = null;
    updateGpsUi("searching", "Acquiring high-accuracy GPS fix...", "Locating GPS...");

    const onSuccess = (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      const acc = Math.round(accuracy || 0);

      // Keep best GPS lock unless accuracy is comparable/better
      if (gpsState.locked && acc > gpsState.accuracy + 15) {
        return;
      }

      gpsState.locked = true;
      gpsState.denied = false;
      gpsState.lat = latitude;
      gpsState.lng = longitude;
      gpsState.accuracy = acc;

      if (!gpsState.addressResolved) {
        gpsState.titleLine = "Resolving street address...";
        gpsState.streetLine = `${formatCoord(latitude, "N", "S")}, ${formatCoord(longitude, "E", "W")}`;
      }

      const coordText = `${formatCoord(latitude, "N", "S")}  ${formatCoord(longitude, "E", "W")}  (±${acc}m)`;
      const statusMsg = acc <= 35
        ? `High-Accuracy GPS Locked (±${acc}m)`
        : `GPS Locked (±${acc}m)`;
      updateGpsUi("locked", statusMsg, coordText);

      preloadMapTile(latitude, longitude);

      const movedMeters = approxMetersBetween(reverseGeocodeCoords.lat, reverseGeocodeCoords.lng, latitude, longitude);
      if (!gpsState.addressResolved || acc <= reverseGeocodeAcc - 5 || movedMeters >= 18) {
        reverseGeocodeAcc = acc;
        reverseGeocodeCoords = { lat: latitude, lng: longitude };
        reverseGeocodePromise = fetchReverseGeocode(latitude, longitude);
      }
    };

    const onError = () => {
      if (!gpsState.locked) {
        gpsState.denied = true;
        updateGpsUi("error", "Allow Location access for geotag stamp", "Location permission needed");
      }
    };

    if (gpsWatchId !== null) {
      navigator.geolocation.clearWatch(gpsWatchId);
    }

    gpsWatchId = navigator.geolocation.watchPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000
    });
  }

  function preloadMapTile(lat, lng) {
    const zoom = 17;
    const n = Math.pow(2, zoom);
    const xExact = ((lng + 180) / 360) * n;
    const latRad = (lat * Math.PI) / 180;
    const yExact = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    const tileX = Math.floor(xExact);
    const tileY = Math.floor(yExact);
    const fracX = xExact - tileX;
    const fracY = yExact - tileY;
    const tileKey = `${zoom}/${tileX}/${tileY}`;

    mapTileState.fracX = fracX;
    mapTileState.fracY = fracY;

    if (mapTileState.key === tileKey) return;
    mapTileState.key = tileKey;
    mapTileState.ready = false;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (mapTileState.key === tileKey) {
        mapTileState.img = img;
        mapTileState.ready = true;
        if (camLiveMapImg) {
          camLiveMapImg.src = img.src;
          camLiveMapImg.removeAttribute("hidden");
        }
      }
    };
    img.onerror = () => {
      if (mapTileState.key === tileKey) {
        mapTileState.ready = false;
        if (camLiveMapImg) camLiveMapImg.setAttribute("hidden", "true");
      }
    };
    img.src = `https://tile.openstreetmap.org/${tileKey}.png`;
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchReverseGeocode(lat, lng) {
    let resolved = false;

    // 1. Primary: OpenStreetMap Nominatim (layer=address + zoom=20 resolves campus/buildings without interior ATM/bank POI hijacking)
    const osmData = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=20&layer=address&addressdetails=1&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      6000
    );

    if (osmData && osmData.address) {
      const addr = osmData.address;
      const neighbourhood = addr.neighbourhood || addr.quarter || "";
      const suburb = addr.suburb || addr.village || "";
      const locality = neighbourhood || suburb;
      const city = addr.city || addr.town || addr.county || "";
      const state = addr.state || "";
      const pinCode = addr.postcode ? ` ${addr.postcode}` : "";
      const road = addr.road || addr.residential || "";

      const addrLandmark = addr.college || addr.university || addr.building || addr.office || addr.amenity || addr.club || addr.leisure || addr.shop || "";
      const fallbackPoiName = osmData.name && osmData.name !== road && osmData.name !== locality && osmData.name !== suburb && osmData.name !== city
        ? osmData.name
        : "";
      const landmark = addrLandmark || fallbackPoiName;

      if (landmark) {
        gpsState.titleLine = city ? `${landmark}, ${city}` : landmark;
        const detailParts = [
          road,
          locality,
          suburb,
          `${state}${pinCode}`.trim(),
          addr.country || ""
        ].filter((val, idx, arr) => val && arr.indexOf(val) === idx);
        gpsState.streetLine = detailParts.join(", ") || `${formatCoord(lat, "N", "S")}, ${formatCoord(lng, "E", "W")}`;
        resolved = true;
      } else {
        const areaParts = [locality, city, state].filter(Boolean);
        if (areaParts.length > 0) {
          gpsState.titleLine = `${areaParts.slice(0, 3).join(", ")}${pinCode}`;
          const detailParts = [road, suburb || locality, addr.country || ""].filter((val, idx, arr) => val && arr.indexOf(val) === idx);
          gpsState.streetLine = detailParts.join(", ") || `${formatCoord(lat, "N", "S")}, ${formatCoord(lng, "E", "W")}`;
          resolved = true;
        }
      }
    }

    // 2. Fallback: BigDataCloud CORS reverse geocoder if Nominatim fails or throttles
    if (!resolved) {
      const bdcData = await fetchJsonWithTimeout(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`,
        4500
      );
      if (bdcData) {
        const areaParts = [
          bdcData.locality || "",
          bdcData.city || "",
          bdcData.principalSubdivision || ""
        ].filter((val, idx, arr) => val && arr.indexOf(val) === idx);

        if (areaParts.length > 0) {
          const pin = bdcData.postcode ? ` ${bdcData.postcode}` : "";
          gpsState.titleLine = `${areaParts.slice(0, 3).join(", ")}${pin}`;
          const infoNames = (bdcData.localityInfo && Array.isArray(bdcData.localityInfo.informative))
            ? bdcData.localityInfo.informative.map(x => x && x.name).filter(Boolean).slice(-2)
            : [];
          const streetParts = [...infoNames, bdcData.countryName || ""].filter((val, idx, arr) => val && arr.indexOf(val) === idx);
          gpsState.streetLine = streetParts.join(", ") || `${formatCoord(lat, "N", "S")}, ${formatCoord(lng, "E", "W")}`;
          resolved = true;
        }
      }
    }

    if (resolved) {
      gpsState.addressResolved = true;
    } else {
      reverseGeocodeAcc = Infinity; // retry on next GPS fix
      gpsState.titleLine = `GPS Location (±${gpsState.accuracy || 0}m)`;
      gpsState.streetLine = `${formatCoord(lat, "N", "S")}, ${formatCoord(lng, "E", "W")}`;
    }

    gpsState.address = `${gpsState.streetLine} • ${gpsState.titleLine}`;

    if (gpsState.locked) {
      const coordText = `${formatCoord(gpsState.lat, "N", "S")}  ${formatCoord(gpsState.lng, "E", "W")}  (±${gpsState.accuracy}m)`;
      updateGpsUi("locked", camGpsStatus ? camGpsStatus.textContent : "GPS Locked", coordText);
    }
  }

  function updateGpsUi(status, barText, liveCoordsText) {
    if (camGpsDot) {
      camGpsDot.classList.remove("is-locked", "is-error");
      if (status === "locked") camGpsDot.classList.add("is-locked");
      if (status === "error") camGpsDot.classList.add("is-error");
    }
    if (camGpsStatus) camGpsStatus.textContent = barText;
    if (camLiveTitle) camLiveTitle.textContent = status === "error" ? "Location permission needed" : gpsState.titleLine;
    if (camLiveStreet) camLiveStreet.textContent = gpsState.streetLine;
    if (camLiveCoords) camLiveCoords.textContent = liveCoordsText;
    if (camLiveTime) {
      const usnVal = boothUsnInput ? boothUsnInput.value.trim().toUpperCase() : "";
      const nowStr = new Date().toLocaleString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
      camLiveTime.textContent = usnVal ? `${nowStr} IST • USN: ${usnVal}` : `${nowStr} IST`;
    }
  }

  function formatCoord(val, posHem, negHem) {
    const abs = Math.abs(val).toFixed(5);
    return `${abs}° ${val >= 0 ? posHem : negHem}`;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawMiniMapThumbnail(ctx, mapX, mapY, mapSize) {
    ctx.save();
    drawRoundedRect(ctx, mapX, mapY, mapSize, mapSize, 8);
    ctx.clip();

    let drawnTile = false;
    if (mapTileState.ready && mapTileState.img) {
      try {
        // Center crop OSM 256x256 tile around exact GPS fraction
        const srcImg = mapTileState.img;
        const zoomSpan = 160;
        const cx = mapTileState.fracX * srcImg.width;
        const cy = mapTileState.fracY * srcImg.height;
        const sx = Math.max(0, Math.min(srcImg.width - zoomSpan, cx - zoomSpan / 2));
        const sy = Math.max(0, Math.min(srcImg.height - zoomSpan, cy - zoomSpan / 2));
        ctx.drawImage(srcImg, sx, sy, zoomSpan, zoomSpan, mapX, mapY, mapSize, mapSize);
        drawnTile = true;
      } catch (e) {
        drawnTile = false;
      }
    }

    if (!drawnTile) {
      // Crisp vector street-map fallback matching warm map palette
      ctx.fillStyle = "#EAE4D3";
      ctx.fillRect(mapX, mapY, mapSize, mapSize);
      ctx.fillStyle = "#CBE0C4";
      ctx.fillRect(mapX + mapSize * 0.56, mapY + mapSize * 0.08, mapSize * 0.36, mapSize * 0.34);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = Math.max(3, mapSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(mapX, mapY + mapSize * 0.62);
      ctx.lineTo(mapX + mapSize, mapY + mapSize * 0.36);
      ctx.moveTo(mapX + mapSize * 0.35, mapY);
      ctx.lineTo(mapX + mapSize * 0.52, mapY + mapSize);
      ctx.stroke();
      ctx.strokeStyle = "#E4BC7A";
      ctx.lineWidth = Math.max(1.5, mapSize * 0.03);
      ctx.beginPath();
      ctx.moveTo(mapX, mapY + mapSize * 0.28);
      ctx.lineTo(mapX + mapSize, mapY + mapSize * 0.78);
      ctx.stroke();
    }

    // Accuracy radius ring & pinpoint red marker in center
    const pinX = mapX + mapSize * 0.5;
    const pinY = mapY + mapSize * 0.5;

    ctx.fillStyle = "rgba(39, 115, 75, 0.2)";
    ctx.strokeStyle = "rgba(39, 115, 75, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pinX, pinY, mapSize * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Red GPS map pin
    const pinR = Math.max(6, mapSize * 0.095);
    ctx.fillStyle = "#D93829";
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pinX, pinY - pinR * 0.5, pinR, Math.PI, 0, false);
    ctx.lineTo(pinX, pinY + pinR * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(pinX, pinY - pinR * 0.5, pinR * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Bottom tiny GPS label bar
    ctx.fillStyle = "rgba(18, 15, 12, 0.78)";
    ctx.fillRect(mapX, mapY + mapSize - 17, mapSize, 17);
    ctx.fillStyle = "#FAF6EE";
    ctx.font = "700 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LIVE GPS MAP", mapX + mapSize / 2, mapY + mapSize - 8.5);
    ctx.restore();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || "").split(" ");
    const lines = [];
    let current = "";

    for (let i = 0; i < words.length; i++) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = words[i];
        if (lines.length === maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines;
  }

  async function captureGeotagPhoto() {
    clearInputError("booth-photo");

    if (!geotagVideo || !geotagVideo.videoWidth || !geotagVideo.videoHeight) {
      showInputError("booth-photo", "Camera is still starting. Please wait a second.");
      return;
    }

    if (!gpsState.locked) {
      showInputError(
        "booth-photo",
        gpsState.denied
          ? "Location access is required for Geotag Camera. Enable Location or use Upload Photo."
          : "Waiting for GPS signal lock... Please wait a moment or move near an open space."
      );
      return;
    }

    const srcW = geotagVideo.videoWidth;
    const srcH = geotagVideo.videoHeight;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const outW = Math.round(srcW * scale);
    const outH = Math.round(srcH * scale);

    // Freeze current video frame immediately so pose doesn't blur if address lookup finishes shortly after tap
    const freezeCanvas = document.createElement("canvas");
    freezeCanvas.width = outW;
    freezeCanvas.height = outH;
    freezeCanvas.getContext("2d").drawImage(geotagVideo, 0, 0, outW, outH);

    const movedSinceGeo = approxMetersBetween(reverseGeocodeCoords.lat, reverseGeocodeCoords.lng, gpsState.lat, gpsState.lng);
    if ((!gpsState.addressResolved || movedSinceGeo >= 12) && gpsState.lat !== null && gpsState.lng !== null) {
      if (btnCaptureCam) {
        btnCaptureCam.disabled = true;
        btnCaptureCam.textContent = "Resolving address...";
      }
      try {
        if (movedSinceGeo >= 12) {
          reverseGeocodeCoords = { lat: gpsState.lat, lng: gpsState.lng };
          reverseGeocodePromise = fetchReverseGeocode(gpsState.lat, gpsState.lng);
        }
        const lookup = reverseGeocodePromise || fetchReverseGeocode(gpsState.lat, gpsState.lng);
        await Promise.race([lookup, new Promise(resolve => setTimeout(resolve, 2500))]);
      } finally {
        if (btnCaptureCam) {
          btnCaptureCam.disabled = false;
          btnCaptureCam.textContent = "Capture Photo";
        }
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");

    const usnVal = boothUsnInput ? boothUsnInput.value.trim().toUpperCase() : "";

    const renderStampFrame = () => {
      // Draw upright frozen camera frame so stamped paper bags stay readable
      ctx.drawImage(freezeCanvas, 0, 0, outW, outH);

      // Floating Authentic GPS Map Camera Card
      const margin = Math.max(12, Math.round(outW * 0.02));
      const cardW = outW - margin * 2;
      const cardH = Math.max(114, Math.round(outH * 0.21));
      const cardX = margin;
      const cardY = outH - cardH - margin;
      const innerPad = Math.max(10, Math.round(cardH * 0.095));

      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 10);
      ctx.fillStyle = "rgba(16, 15, 13, 0.82)";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.stroke();
      ctx.restore();

      // Left Mini-Map Thumbnail
      const mapSize = cardH - innerPad * 2;
      drawMiniMapThumbnail(ctx, cardX + innerPad, cardY + innerPad, mapSize);

      // Right Column Metadata
      const textX = cardX + innerPad * 2 + mapSize;
      const textMaxW = cardX + cardW - innerPad - textX;
      const baseFont = Math.max(12, Math.round(outH * 0.021));

      // Top-right badge pill inside card
      const badgeText = "GPS Map Camera • RNSIT MUNSoc";
      ctx.font = `700 ${Math.round(baseFont * 0.72)}px sans-serif`;
      const badgeW = Math.min(textMaxW, ctx.measureText(badgeText).width + 22);
      const badgeH = Math.round(baseFont * 1.15);
      const badgeX = cardX + cardW - innerPad - badgeW;
      const badgeY = cardY + innerPad - 2;

      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 4);
      ctx.fillStyle = "rgba(39, 71, 51, 0.9)";
      ctx.fill();
      ctx.fillStyle = "#4ADE80";
      ctx.beginPath();
      ctx.arc(badgeX + 9, badgeY + badgeH / 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#F3EBDD";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, badgeX + 16, badgeY + badgeH / 2 + 0.5, badgeW - 20);

      // Text Stack on Right
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      let cursorY = cardY + innerPad + Math.round(badgeH * 0.88);

      // Line 1: Bold Locality, City, State, PIN
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 ${Math.round(baseFont * 1.02)}px sans-serif`;
      ctx.fillText(gpsState.titleLine, textX, cursorY, textMaxW);
      cursorY += Math.round(baseFont * 1.24);

      // Line 2: Detailed Street / Campus address (wrapped cleanly up to 2 lines)
      ctx.fillStyle = "#EAE2D3";
      ctx.font = `500 ${Math.round(baseFont * 0.82)}px sans-serif`;
      const streetLines = wrapCanvasText(ctx, gpsState.streetLine, textMaxW, 2);
      streetLines.forEach((line) => {
        ctx.fillText(line, textX, cursorY, textMaxW);
        cursorY += Math.round(baseFont * 0.98);
      });

      // Bottom coordinates + timestamp pinned cleanly inside lower half
      const bottomY = cardY + cardH - innerPad - Math.round(baseFont * 1.85);
      const coordY = Math.max(cursorY + 2, bottomY);

      ctx.fillStyle = "#D8E8DC";
      ctx.font = `600 ${Math.round(baseFont * 0.78)}px monospace`;
      const coordStr = `Lat ${formatCoord(gpsState.lat, "N", "S")}  Long ${formatCoord(gpsState.lng, "E", "W")}  (±${gpsState.accuracy}m)`;
      ctx.fillText(coordStr, textX, coordY, textMaxW);

      const nowStr = new Date().toLocaleString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
      ctx.fillStyle = "#C9BFA9";
      ctx.font = `500 ${Math.round(baseFont * 0.75)}px sans-serif`;
      const timeLine = usnVal ? `${nowStr} IST  •  USN: ${usnVal}` : `${nowStr} IST`;
      ctx.fillText(timeLine, textX, coordY + Math.round(baseFont * 0.96), textMaxW);
    };

    renderStampFrame();

    try {
      boothPhotoBase64 = canvas.toDataURL("image/jpeg", 0.88);
    } catch (secErr) {
      mapTileState.ready = false;
      renderStampFrame();
      boothPhotoBase64 = canvas.toDataURL("image/jpeg", 0.88);
    }

    boothPhotoName = `Geotag_${usnVal || "Parishe"}_${Date.now()}.jpg`;
    boothGeotagText = `${gpsState.lat.toFixed(5)}, ${gpsState.lng.toFixed(5)} (±${gpsState.accuracy}m) | https://maps.google.com/?q=${gpsState.lat.toFixed(5)},${gpsState.lng.toFixed(5)}`;

    stopGeotagCamera();
    if (geotagCamBox) geotagCamBox.setAttribute("hidden", "true");
    showPhotoPreview(
      boothPhotoBase64,
      boothPhotoName,
      `${gpsState.titleLine} (±${gpsState.accuracy}m)`
    );
    trackEvent("Geotag_Camera_Captured");
  }

  function cancelGeotagCamera() {
    stopGeotagCamera();
    if (geotagCamBox) geotagCamBox.setAttribute("hidden", "true");
    if (photoPickerRow) photoPickerRow.removeAttribute("hidden");
  }

  function stopCameraStreamOnly() {
    if (camStream) {
      camStream.getTracks().forEach(track => track.stop());
      camStream = null;
    }
    if (geotagVideo) {
      geotagVideo.srcObject = null;
    }
  }

  function stopGeotagCamera() {
    stopCameraStreamOnly();
    if (gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
  }

  function showPhotoPreview(dataUrl, label, metaText) {
    if (boothPreviewImg) boothPreviewImg.src = dataUrl;
    if (boothFilename) boothFilename.textContent = label;
    if (boothGeotagMeta) boothGeotagMeta.textContent = metaText;
    if (photoPickerRow) photoPickerRow.setAttribute("hidden", "true");
    if (dropzonePreview) dropzonePreview.removeAttribute("hidden");
  }

  function openPhotoLightbox() {
    if (!photoLightboxOverlay || !lightboxPreviewImg || !boothPhotoBase64) return;
    lightboxPreviewImg.src = boothPhotoBase64;
    photoLightboxOverlay.removeAttribute("hidden");
    trackEvent("Photo_Lightbox_Opened");
  }

  function closePhotoLightbox() {
    if (!photoLightboxOverlay) return;
    photoLightboxOverlay.setAttribute("hidden", "true");
    if (lightboxPreviewImg) lightboxPreviewImg.src = "";
  }

  function triggerPhotoDownload() {
    if (!boothPhotoBase64) return;
    const link = document.createElement("a");
    link.href = boothPhotoBase64;
    link.download = boothPhotoName || "Kadalekayi_Parishe_Geotag.jpg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    trackEvent("Photo_Downloaded");
  }

  function resetPhotoSelection() {
    closePhotoLightbox();
    stopGeotagCamera();
    boothPhotoBase64 = null;
    boothPhotoName = "";
    boothGeotagText = "";
    if (boothPhotoInput) boothPhotoInput.value = "";
    if (boothPreviewImg) boothPreviewImg.src = "";
    if (dropzonePreview) dropzonePreview.setAttribute("hidden", "true");
    if (geotagCamBox) geotagCamBox.setAttribute("hidden", "true");
    if (photoPickerRow) photoPickerRow.removeAttribute("hidden");
    clearInputError("booth-photo");
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        try {
          const maxDim = CONFIG.IMAGE_MAX_DIM || 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const outW = Math.max(1, Math.round(img.width * scale));
          const outH = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);

          const compressedDataUrl = canvas.toDataURL("image/jpeg", CONFIG.IMAGE_JPEG_QUALITY || 0.84);
          URL.revokeObjectURL(objectUrl);
          resolve(compressedDataUrl);
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Image decode failed"));
      };

      img.src = objectUrl;
    });
  }

  function estimateDataUrlKb(dataUrl) {
    const commaIdx = dataUrl.indexOf(",");
    const base64Len = commaIdx !== -1 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
    return Math.max(1, Math.round((base64Len * 3) / 4 / 1024));
  }

  async function handleBoothFile(file) {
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

    const cleanBase = file.name.replace(/\.[^.]+$/, "");
    boothPhotoName = `${cleanBase || "BagPhoto"}.jpg`;
    boothGeotagText = "Uploaded File";

    try {
      const compressedDataUrl = await compressImageFile(file);
      boothPhotoBase64 = compressedDataUrl;
      const sizeKb = estimateDataUrlKb(compressedDataUrl);
      showPhotoPreview(boothPhotoBase64, boothPhotoName, `Compressed & ready (${sizeKb} KB)`);
    } catch (err) {
      // Fallback to raw DataURL only if image is small (< 2 MB) and canvas couldn't decode
      if (file.size <= 2 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = function (e) {
          boothPhotoBase64 = e.target.result;
          showPhotoPreview(boothPhotoBase64, file.name, "Uploaded photo ready");
        };
        reader.readAsDataURL(file);
      } else {
        showInputError("booth-photo", "Could not process this image format. Please use Geotag Camera or choose a JPG/PNG photo.");
      }
    }
  }

  async function handleBoothSubmit() {
    if (!CONFIG.SUBMISSIONS_OPEN) {
      showAlert(boothAlert, "error", "Bag submissions have officially concluded. Thank you for contributing!");
      return;
    }
    if (boothSubmitting) return;
    hideAlert(boothAlert);
    clearAllErrors(formBooth);

    const fullName = boothNameInput.value.trim();
    const usn = boothUsnInput.value.trim().toUpperCase();
    const department = boothDeptSelect ? boothDeptSelect.value.trim() : "";
    const semester = boothSemSelect ? boothSemSelect.value.trim() : "";
    const email = boothEmailInput ? boothEmailInput.value.trim() : "";
    const bagCount = parseInt(boothBagCountInput.value, 10);
    const hearChoice = boothHearAboutSelect ? boothHearAboutSelect.value.trim() : "";
    const hearOther = boothHearOtherInput ? boothHearOtherInput.value.trim() : "";

    let hasErrors = false;

    if (!fullName || fullName.length < 2) {
      showInputError("booth-name", "Please enter your full name.");
      hasErrors = true;
    }

    if (!usn) {
      showInputError("booth-usn", "Registered USN is required.");
      hasErrors = true;
    } else if (!isValidUSN(usn)) {
      showInputError("booth-usn", "Please enter a valid 10-character USN (e.g. 1IB25CS205).");
      hasErrors = true;
    }

    if (!department || department.length < 2) {
      showInputError("booth-dept", "Please select your branch.");
      hasErrors = true;
    }

    if (!semester) {
      showInputError("booth-sem", "Please select your semester.");
      hasErrors = true;
    } else if (!CONFIG.ALLOWED_SEMESTERS.includes(semester)) {
      showInputError("booth-sem", "Semester must be 1, 3, 5, or 7.");
      hasErrors = true;
    }

    if (!email) {
      showInputError("booth-email", "Email address is required.");
      hasErrors = true;
    } else if (!isValidEmail(email)) {
      showInputError("booth-email", "Please enter a valid email address.");
      hasErrors = true;
    }

    if (isNaN(bagCount) || bagCount < CONFIG.MIN_BAG_COUNT) {
      showInputError("booth-bag-count", `Minimum ${CONFIG.MIN_BAG_COUNT} bags are required.`);
      hasErrors = true;
    }

    if (!hearChoice) {
      showInputError("booth-hear-about", "Please select how you heard about this event.");
      hasErrors = true;
    } else if (hearChoice === "Other" && !hearOther) {
      showInputError("booth-hear-other", "Please add comments specifying how you heard.");
      hasErrors = true;
    }

    if (!boothPhotoBase64) {
      showInputError("booth-photo", "Please upload 1 geotag photo holding your stamped bags.");
      hasErrors = true;
    }

    if (hasErrors) return;

    const todayKey = getLocalDateKey();
    const dailySubmissionKey = `${usn}_${todayKey}`;
    if (!isLiveBackendConfigured()) {
      const submittedEntries = getStoredUSNs(CONFIG.STORAGE_KEYS.SUBMITTED_USNS);
      if (submittedEntries.includes(dailySubmissionKey)) {
        showAlert(boothAlert, "error", `Submission for USN ${usn} has already been recorded today (${todayKey}). Come back on another event day to submit more bags!`);
        return;
      }
    }

    const hearAbout = hearChoice === "Other" ? `Other: ${hearOther}` : hearChoice;

    const payload = {
      action: "submit_bags",
      fullName,
      usn,
      department,
      semester,
      email,
      bagCount,
      hearAbout,
      geotagLocation: boothGeotagText || "Uploaded File",
      photoBase64: boothPhotoBase64,
      fileName: boothPhotoName || `Bags_${usn}.jpg`
    };

    boothSubmitting = true;
    setButtonLoading(submitBoothBtn, true, "Uploading & Saving...");

    try {
      const response = await sendToBackend(payload, {
        maxRetries: 2,
        onRetry: (attempt) => {
          updateButtonLoadingLabel(submitBoothBtn, `Retrying (${attempt}/2)...`);
        }
      });
      if (response.status === "success") {
        saveStoredUSN(CONFIG.STORAGE_KEYS.SUBMITTED_USNS, dailySubmissionKey);
        trackEvent("Bags_Verified_Success", {
          department: department,
          bagCount: bagCount,
          semester: semester
        });

        const totalSubmittedBags = Number((response.data && response.data.totalBags) || bagCount);
        const serverEntries = response.data && Array.isArray(response.data.leaderboard) ? response.data.leaderboard : null;
        if (serverEntries) {
          applyServerLeaderboard(serverEntries);
          lastLeaderboardFetchMs = Date.now();
        }
        if (totalSubmittedBags >= 30) {
          leaderboardHighlightUsns.add(usn);
          upsertLocalLeaderboardEntry({
            usn,
            fullName,
            branch: department,
            bags: totalSubmittedBags,
            timestampMs: Date.now()
          });
          const viewLbBtn = document.getElementById("btn-success-view-lb");
          if (viewLbBtn) viewLbBtn.removeAttribute("hidden");
        } else {
          renderLeaderboard();
        }

        const successMsgEl = boothSuccessView ? boothSuccessView.querySelector("p") : null;
        if (successMsgEl && response.data && response.data.totalBags > bagCount) {
          successMsgEl.textContent = `Thank you! Added ${bagCount} bags today (Total across days: ${response.data.totalBags} bags). Saved for manual verification by RNSIT MUNSoc.`;
        }
        formBooth.setAttribute("hidden", "true");
        boothSuccessView.removeAttribute("hidden");
      } else {
        if (response.code === "DUPLICATE_DAILY_SUBMISSION") {
          saveStoredUSN(CONFIG.STORAGE_KEYS.SUBMITTED_USNS, dailySubmissionKey);
        }
        showAlert(boothAlert, "error", response.message || "Failed to submit. Please try again.");
      }
    } catch (err) {
      showAlert(boothAlert, "error", "High traffic or slow network. Please tap Submit for Verification again.");
      console.error("Booth error:", err);
    } finally {
      boothSubmitting = false;
      setButtonLoading(submitBoothBtn, false);
    }
  }

  // --- 2B. PEANUT POPUP MODALS (FULL GUIDELINES & AICTE ACTIVITY POINTS) ---
  function openEventThankYouModal() {
    const thankOverlay = document.getElementById("event-thankyou-overlay");
    if (!thankOverlay) return;
    thankOverlay.removeAttribute("hidden");
    document.body.style.overflow = "hidden";
  }

  function initHeroOdometers() {
    const readouts = document.querySelectorAll(".odo-readout[data-target]");
    if (!readouts.length) return;
    const reducedMotion = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const formatWithCommas = (rawDigits) => {
      const n = parseInt(rawDigits, 10);
      return Number.isNaN(n) ? rawDigits : n.toLocaleString("en-US");
    };

    readouts.forEach((el, groupIdx) => {
      const targetStr = String(el.getAttribute("data-target") || "").replace(/[^0-9]/g, "");
      if (!targetStr) return;
      const formatted = formatWithCommas(targetStr);
      el.setAttribute("aria-label", formatted);
      if (reducedMotion) {
        el.textContent = formatted;
        return;
      }

      el.textContent = "";
      const strips = [];
      let digitOrdinal = 0;

      for (let i = 0; i < formatted.length; i++) {
        const ch = formatted[i];
        if (ch === ",") {
          const comma = document.createElement("span");
          comma.className = "odo-comma";
          comma.setAttribute("aria-hidden", "true");
          comma.textContent = ",";
          el.appendChild(comma);
          continue;
        }

        const targetDigit = parseInt(ch, 10) || 0;
        const win = document.createElement("span");
        win.className = "odo-digit-window";
        win.setAttribute("aria-hidden", "true");

        const strip = document.createElement("span");
        strip.className = "odo-digit-strip";

        const fullTurns = 1 + (digitOrdinal >= formatted.length - 3 ? 1 : 0);
        const totalSteps = (fullTurns * 10) + targetDigit;
        for (let step = 0; step <= totalSteps; step++) {
          const cell = document.createElement("span");
          cell.className = "odo-digit-cell";
          cell.textContent = String(step % 10);
          strip.appendChild(cell);
        }

        const durMs = 2600 + (groupIdx * 350) + (digitOrdinal * 320);
        const delayMs = 180 + (digitOrdinal * 100);
        strip.style.transition = `transform ${durMs}ms cubic-bezier(0.14, 0.88, 0.24, 1) ${delayMs}ms`;

        win.appendChild(strip);
        el.appendChild(win);
        strips.push({ strip, totalSteps });
        digitOrdinal++;
      }

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          strips.forEach(({ strip, totalSteps }) => {
            const pct = (totalSteps / (totalSteps + 1)) * 100;
            strip.style.transform = `translateY(-${pct}%)`;
          });
        });
      });
    });
  }

  function initEventThankYouModal() {
    const thankOverlay = document.getElementById("event-thankyou-overlay");
    const closePeanutBtn = document.getElementById("btn-close-thankyou");
    if (!thankOverlay) return;

    const closeThankYou = () => {
      thankOverlay.setAttribute("hidden", "true");
      document.body.style.overflow = "";
    };

    if (closePeanutBtn) closePeanutBtn.addEventListener("click", closeThankYou);
    thankOverlay.addEventListener("click", (e) => {
      if (e.target === thankOverlay) closeThankYou();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !thankOverlay.hasAttribute("hidden")) {
        closeThankYou();
      }
    });
  }

  function initGuidelinesModal() {
    setupPeanutModal("btn-open-guidelines", "btn-close-guidelines", "guidelines-overlay", "Guidelines_Opened");
    setupPeanutModal("btn-open-aicte", "btn-close-aicte", "aicte-overlay", "AICTE_Info_Opened");
    if (!CONFIG.CERTIFICATES_RELEASED) {
      setupPeanutModal("btn-get-certificate", "btn-close-cert-status", "cert-status-overlay", "Certificate_Locked_Clicked");
    }
  }

  // --- 2C. LIVE 30+ BAGS CHAMPIONS LEADERBOARD ---
  function sortLeaderboardEntries(list) {
    return list.slice().sort((a, b) => {
      if (b.bags !== a.bags) return b.bags - a.bags;
      return (a.timestampMs || 0) - (b.timestampMs || 0);
    });
  }

  function applyServerLeaderboard(entries) {
    const serverUsns = new Set();
    const cleaned = [];
    (entries || []).forEach(item => {
      const bags = parseInt(item.bags, 10);
      if (isNaN(bags) || bags < 30) return;
      const usn = String(item.usn || "").trim().toUpperCase();
      serverUsns.add(usn);
      cleaned.push({
        usn,
        fullName: String(item.fullName || usn).trim(),
        branch: String(item.branch || "").trim(),
        bags,
        timestampMs: Number(item.timestampMs) || 0
      });
    });

    // Preserve any fresh local 30+ submission not yet returned by backend
    leaderboardEntries.forEach(localItem => {
      if (localItem.usn && leaderboardHighlightUsns.has(localItem.usn) && !serverUsns.has(localItem.usn)) {
        cleaned.push(localItem);
      }
    });

    leaderboardEntries = sortLeaderboardEntries(cleaned);
    updateLeaderboardBadge();
    renderLeaderboard();
  }

  function upsertLocalLeaderboardEntry(entry) {
    if (!entry || entry.bags < 30) return;
    const usn = String(entry.usn || "").trim().toUpperCase();
    const filtered = leaderboardEntries.filter(item => item.usn !== usn);
    filtered.push({
      usn,
      fullName: String(entry.fullName || usn).trim(),
      branch: String(entry.branch || "").trim(),
      bags: entry.bags,
      timestampMs: entry.timestampMs || Date.now()
    });
    leaderboardEntries = sortLeaderboardEntries(filtered);
    updateLeaderboardBadge();
    renderLeaderboard();
  }

  function updateLeaderboardBadge() {
    const countEl = document.getElementById("nav-lb-count");
    if (!countEl) return;
    if (leaderboardEntries.length > 0) {
      countEl.textContent = String(leaderboardEntries.length);
      countEl.removeAttribute("hidden");
    } else {
      countEl.setAttribute("hidden", "true");
    }
  }

  function renderLeaderboard() {
    const bodyEl = document.getElementById("leaderboard-body");
    const champChip = document.getElementById("lb-stat-champions");
    if (!bodyEl) return;

    const totalChampions = leaderboardEntries.length;

    if (champChip) {
      champChip.textContent = `${totalChampions} ${totalChampions === 1 ? "Champion" : "Champions"}`;
    }

    bodyEl.textContent = "";

    if (totalChampions === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "lb-empty-state";

      const title = document.createElement("h4");
      title.className = "lb-empty-title";
      title.textContent = "First 30+ Champion Spot Awaits!";

      const desc = document.createElement("p");
      desc.className = "lb-empty-desc";
      desc.textContent = "Craft 30 or more sturdy newspaper bags (from Bags Made total) and submit your photo to claim Rank #1 on the live Kadalekayi Parishe Honour Roll.";

      emptyBox.appendChild(title);
      emptyBox.appendChild(desc);
      bodyEl.appendChild(emptyBox);
      return;
    }

    const listEl = document.createElement("div");
    listEl.className = "lb-podium-list";

    leaderboardEntries.forEach((entry, index) => {
      const rank = index + 1;
      const isYou = entry.usn && leaderboardHighlightUsns.has(entry.usn);

      const card = document.createElement("div");
      card.className = "lb-card";
      if (rank <= 3) card.classList.add(`lb-rank-${rank}`);
      if (isYou) card.classList.add("lb-row-you");

      const rankSeal = createPeanutRankSeal(rank);

      const personCol = document.createElement("div");
      personCol.className = "lb-person-col";

      const nameRow = document.createElement("div");
      nameRow.className = "lb-name-row";

      const nameSpan = document.createElement("span");
      nameSpan.className = "lb-name";
      nameSpan.textContent = entry.fullName || entry.usn;
      nameRow.appendChild(nameSpan);

      if (isYou) {
        const youBadge = document.createElement("span");
        youBadge.className = "lb-you-pill";
        youBadge.textContent = "Live";
        nameRow.appendChild(youBadge);
      }

      const metaRow = document.createElement("span");
      metaRow.className = "lb-meta-row";
      const metaParts = [];
      if (entry.branch) metaParts.push(entry.branch);
      if (entry.usn) metaParts.push(entry.usn);
      metaRow.textContent = metaParts.join(" • ");

      personCol.appendChild(nameRow);
      personCol.appendChild(metaRow);

      const bagsBadge = createPaperBagCountBadge(entry.bags, rank);

      card.appendChild(rankSeal);
      card.appendChild(personCol);
      card.appendChild(bagsBadge);
      listEl.appendChild(card);
    });

    bodyEl.appendChild(listEl);
  }

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs).forEach(k => el.setAttribute(k, attrs[k]));
    return el;
  }

  function createPeanutRankSeal(rank) {
    const wrap = document.createElement("span");
    wrap.className = "lb-rank-peanut";
    wrap.setAttribute("aria-label", `Rank ${rank}`);

    const palettes = {
      1: { fill: "#EBB63E", shade: "#D49622", hi: "#FDE79C", vein: "#99650D", inner: "#FFF8E1", stroke: "#784D09", text: "#5C3904" },
      2: { fill: "#CEC8BE", shade: "#B3ACA1", hi: "#F0ECE6", vein: "#7D766C", inner: "#FAF8F5", stroke: "#554E45", text: "#2B2620" },
      3: { fill: "#D17F4C", shade: "#B46232", hi: "#F2B58C", vein: "#843E18", inner: "#FFF3EA", stroke: "#693214", text: "#693214" },
      default: { fill: "#DFAA73", shade: "#C88E54", hi: "#F7DBB2", vein: "#9A5D2C", inner: "#FFF7EB", stroke: "#693C1B", text: "#4F2B11" }
    };
    const p = palettes[rank] || palettes.default;

    const svg = createSvgEl("svg", {
      viewBox: "0 0 50 64",
      class: "lb-peanut-svg",
      "aria-hidden": "true"
    });

    // Realistic organic roasted peanut pod silhouette (subtle bumpy contour + natural pinch + slight top tip)
    svg.appendChild(createSvgEl("path", {
      d: "M24.5 7.5 C26.8 7.4 28.5 8.5 31 9.4 C37.2 11.4 41.2 16 40.8 22.2 C40.5 26.2 38.4 29 36.2 31.6 C38.8 34.4 42.4 38.2 42.2 44.5 C42 52.8 35.4 59 25.5 59.5 C23.2 59.6 21 59.1 19 58.6 C11.8 56.8 7.8 51.2 8.1 44.2 C8.4 38.4 11.2 34.8 13.6 31.8 C11.2 29.2 8.6 26.2 8.6 21.6 C8.6 14.5 14.8 8.2 22.6 7.8 C23.3 7.7 23.9 7.5 24.5 7.5 Z",
      fill: p.fill,
      stroke: p.stroke,
      "stroke-width": "2.1",
      "stroke-linejoin": "round"
    }));

    // Subtle right-side curved shadow to give 3D roasted shell depth
    svg.appendChild(createSvgEl("path", {
      d: "M31 11.2 C36 13.4 38.8 17.5 38.4 22.2 C38.1 25.6 36.2 28.2 34.1 31.4 C36.6 34.2 39.8 38 39.6 44.2 C39.4 51.2 34 56.6 26 57.5 C31.5 55.2 35.2 49.8 35.4 44 C35.6 38.4 33 34.6 31 31.6 C33.2 28.4 35.2 25.4 35.4 21.8 C35.6 17.4 33.8 13.6 31 11.2 Z",
      fill: p.shade,
      opacity: "0.45"
    }));

    // Left highlight sheen
    svg.appendChild(createSvgEl("path", {
      d: "M19.5 11 C14.5 12.4 11.5 16.4 11.8 21.2",
      fill: "none",
      stroke: p.hi,
      "stroke-width": "1.6",
      "stroke-linecap": "round"
    }));

    // Realistic reticulated peanut shell net veins (vertical + curved horizontal shell ridges)
    [
      "M19.5 9.5 C18.5 15.5 18.8 21.5 20 27.5",
      "M25 8.8 C24.6 15.5 24.8 22 25.2 27.8",
      "M30.5 10.2 C31.4 16 31.2 22 29.8 27.5",
      "M12.5 16.5 Q24.8 19.8 37.5 16.5",
      "M11.2 22.8 Q24.8 26.2 38.2 22.6",
      "M14.5 28.8 Q24.8 31.2 35.2 28.8"
    ].forEach(d => {
      svg.appendChild(createSvgEl("path", {
        d,
        fill: "none",
        stroke: p.vein,
        "stroke-width": "1.05",
        "stroke-linecap": "round",
        opacity: "0.52"
      }));
    });

    // High-contrast crisp cream seal inside the plump lower lobe so rank number stays sharp
    svg.appendChild(createSvgEl("circle", {
      cx: "25",
      cy: "41",
      r: "11.2",
      fill: p.inner,
      stroke: p.stroke,
      "stroke-width": "1.4"
    }));

    const label = createSvgEl("text", {
      x: "25",
      y: "41.2",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: p.text,
      "font-family": "'Fraunces', Georgia, serif",
      "font-size": rank >= 100 ? "10.5" : (rank >= 10 ? "11.5" : "13"),
      "font-weight": "800"
    });
    label.textContent = `#${rank}`;
    svg.appendChild(label);

    wrap.appendChild(svg);
    return wrap;
  }

  function createPaperBagCountBadge(bags, rank) {
    const wrap = document.createElement("div");
    wrap.className = "lb-paperbag-badge";
    wrap.setAttribute("aria-label", `${bags} newspaper bags`);

    // Authentic handleless folded newspaper bag (like Kadalekayi Parishe groundnut pouches)
    let paperFill = "#F5EDE0";
    let cuffFill = "#E7DAC3";
    let innerRimFill = "#B8A589";
    let gussetFill = "#DFCFB4";
    let edgeStroke = "#6E5A43";
    let inkPrint = "#9E8F79";
    let stampStroke = "#274733";
    let stampBg = "#FFFDF9";
    let numCol = "#1F1B16";
    let unitCol = "#274733";

    if (rank === 1) {
      paperFill = "#FAF2DF";
      cuffFill = "#ECD297";
      innerRimFill = "#B88C38";
      gussetFill = "#E4C57D";
      edgeStroke = "#7D540C";
      inkPrint = "#A6874B";
      stampStroke = "#9A670A";
      stampBg = "#FFF9E8";
      numCol = "#7A4E04";
      unitCol = "#9A670A";
    } else if (rank === 2 || rank === 3) {
      paperFill = "#F4ECE0";
      cuffFill = "#E3D6C0";
      innerRimFill = "#506E5B";
      gussetFill = "#D8C8AF";
      edgeStroke = "#274733";
      inkPrint = "#8C806D";
      stampStroke = "#274733";
      stampBg = "#EAF2ED";
      numCol = "#1B3A26";
      unitCol = "#274733";
    }

    const svg = createSvgEl("svg", {
      viewBox: "0 0 72 62",
      class: "lb-paperbag-svg",
      "aria-hidden": "true"
    });

    // Subtle shadowed inside mouth of the open handleless paper pouch (no handles)
    svg.appendChild(createSvgEl("path", {
      d: "M13 9 Q36 5.5 59 9 L60 14 L12 14 Z",
      fill: innerRimFill,
      stroke: edgeStroke,
      "stroke-width": "1.3",
      "stroke-linejoin": "round"
    }));

    // Handleless folded rectangular newspaper bag body (slightly organic hand-folded paper taper)
    svg.appendChild(createSvgEl("path", {
      d: "M11.5 11 Q36 12.5 60.5 11 L63 55 C63.1 56.8 61.6 58 59.8 58 L12.2 58 C10.4 58 8.9 56.8 9 55 Z",
      fill: paperFill,
      stroke: edgeStroke,
      "stroke-width": "1.8",
      "stroke-linejoin": "round"
    }));

    // Folded-over top newspaper cuff lip (clean straight/creased top edge, zero handles)
    svg.appendChild(createSvgEl("path", {
      d: "M11.5 11 Q36 12.5 60.5 11 L61 20 L11 20 Z",
      fill: cuffFill,
      stroke: edgeStroke,
      "stroke-width": "1.1",
      "stroke-linejoin": "round"
    }));

    // Newspaper masthead text bars inside top folded cuff
    svg.appendChild(createSvgEl("line", {
      x1: "15", y1: "15.8", x2: "37", y2: "15.8",
      stroke: inkPrint,
      "stroke-width": "2.1",
      opacity: "0.78"
    }));
    svg.appendChild(createSvgEl("line", {
      x1: "42", y1: "15.8", x2: "57", y2: "15.8",
      stroke: inkPrint,
      "stroke-width": "1.4",
      opacity: "0.58"
    }));

    // Faint printed newspaper columns along left & right edges
    const colLines = [
      [14.5, 24, 24.5, 24], [14.5, 27, 22, 27], [14.5, 30, 24, 30],
      [14, 34, 23, 34], [14, 37, 25, 37], [13.5, 41, 22, 41],
      [47.5, 24, 57.5, 24], [49, 27, 57.5, 27], [48, 30, 57.5, 30],
      [47, 34, 57, 34], [48, 37, 57.5, 37], [50, 41, 58, 41]
    ];
    colLines.forEach(([x1, y1, x2, y2]) => {
      svg.appendChild(createSvgEl("line", {
        x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2),
        stroke: inkPrint,
        "stroke-width": "1.2",
        "stroke-linecap": "round",
        opacity: "0.48"
      }));
    });

    // Folded bottom newspaper tuck & triangular corner gusset folds
    svg.appendChild(createSvgEl("path", {
      d: "M10 51.5 L62 51.5 L62.5 56 C62.5 57.2 61.5 58 59.8 58 L12.2 58 C10.5 58 9.5 57.2 9.5 56 Z",
      fill: gussetFill,
      opacity: "0.88"
    }));
    svg.appendChild(createSvgEl("path", {
      d: "M10 51.5 L17 46.5 L55 46.5 L62 51.5",
      fill: "none",
      stroke: edgeStroke,
      "stroke-width": "1",
      opacity: "0.45",
      "stroke-linejoin": "round"
    }));
    svg.appendChild(createSvgEl("line", {
      x1: "17", y1: "46.5", x2: "15", y2: "20",
      stroke: edgeStroke,
      "stroke-width": "0.9",
      opacity: "0.28"
    }));
    svg.appendChild(createSvgEl("line", {
      x1: "55", y1: "46.5", x2: "57", y2: "20",
      stroke: edgeStroke,
      "stroke-width": "0.9",
      opacity: "0.28"
    }));

    // Stamped center label card on front of the newspaper bag for crisp bag count
    svg.appendChild(createSvgEl("rect", {
      x: "18.5",
      y: "23",
      width: "35",
      height: "24.5",
      rx: "2.5",
      fill: stampBg,
      stroke: stampStroke,
      "stroke-width": "1.4",
      "stroke-dasharray": rank <= 3 ? "none" : "2.5 1.5"
    }));

    const numText = createSvgEl("text", {
      x: "36",
      y: "32.5",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: numCol,
      "font-family": "'Fraunces', Georgia, serif",
      "font-size": bags >= 100 ? "13.5" : "16",
      "font-weight": "800"
    });
    numText.textContent = String(bags);
    svg.appendChild(numText);

    const unitText = createSvgEl("text", {
      x: "36",
      y: "43",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: unitCol,
      "font-family": "'Plus Jakarta Sans', sans-serif",
      "font-size": "6.3",
      "font-weight": "800",
      "letter-spacing": "0.7"
    });
    unitText.textContent = "BAGS";
    svg.appendChild(unitText);

    wrap.appendChild(svg);
    return wrap;
  }

  async function fetchLeaderboard(forceRefresh) {
    if (leaderboardFetchInFlight) return;
    const minGapMs = forceRefresh ? 5000 : 20000;
    if (lastLeaderboardFetchMs > 0 && Date.now() - lastLeaderboardFetchMs < minGapMs) {
      return;
    }

    leaderboardFetchInFlight = true;
    const statusEl = document.getElementById("lb-live-status");
    const refreshBtn = document.getElementById("btn-refresh-leaderboard");
    if (statusEl && leaderboardEntries.length === 0) {
      statusEl.textContent = "Syncing live standings...";
    }
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.classList.add("is-spinning");
    }

    try {
      const response = await sendToBackend({ action: "get_leaderboard" }, { maxRetries: 0 });
      if (response && response.status === "success" && Array.isArray(response.entries)) {
        lastLeaderboardFetchMs = Date.now();
        applyServerLeaderboard(response.entries);
        if (statusEl) {
          const nowTime = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
          statusEl.textContent = `Updated ${nowTime}`;
        }
      }
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = leaderboardEntries.length > 0 ? "Showing cached standings" : "Could not load — tap Refresh";
      }
    } finally {
      leaderboardFetchInFlight = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove("is-spinning");
      }
    }
  }

  function initLeaderboard() {
    const openBtn = document.getElementById("btn-open-leaderboard");
    const closeBtn = document.getElementById("btn-close-leaderboard");
    const refreshBtn = document.getElementById("btn-refresh-leaderboard");
    const overlay = document.getElementById("leaderboard-overlay");
    const successViewBtn = document.getElementById("btn-success-view-lb");

    if (!openBtn || !closeBtn || !overlay) return;

    const openLbModal = () => {
      renderLeaderboard();
      overlay.removeAttribute("hidden");
      document.body.style.overflow = "hidden";
      trackEvent("Leaderboard_Opened", { champions: leaderboardEntries.length });
      // Strictly click-driven: only fetch from backend when user clicks Leaderboard
      fetchLeaderboard(false);
    };

    const closeLbModal = () => {
      closeBtn.classList.add("is-vibrating");
      setTimeout(() => {
        closeBtn.classList.remove("is-vibrating");
        overlay.setAttribute("hidden", "true");
        document.body.style.overflow = "";
      }, 180);
    };

    openBtn.addEventListener("click", openLbModal);
    closeBtn.addEventListener("click", closeLbModal);
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => fetchLeaderboard(true));
    }

    if (successViewBtn) {
      successViewBtn.addEventListener("click", () => {
        closeBoothModal();
        openLbModal();
      });
    }

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeLbModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !overlay.hasAttribute("hidden")) {
        closeLbModal();
      }
    });
  }

  // --- 2D. AUTOMATED CERTIFICATE GENERATOR & TOKEN VERIFIER ---
  const CERT_THEMES = {
    "Top 5 Winner": {
      tierKey: "top5",
      badgeClass: "tier-top5",
      templateSrc: "assets/cert-top5win.webp",
      templateFallbackSrc: "assets/cert-top5win.png",
      ribbonText: "TOP 5 LEADERBOARD WINNER",
      headline: "Certificate of Appreciation",
      subHeadline: "TOP 5 SUSTAINABILITY LEADER",
      bgPrimary: "#FBF7EC",
      bgGlow: "#F4E5BD",
      outerBorder: "#9E6E14",
      innerBorder: "#274733",
      accentColor: "#B8841E",
      titleColor: "#1F3B29",
      sealBg: "#274733",
      sealRing: "#E3B84F",
      sealText: "#FDEAA8"
    },
    "Sustainability Champion": {
      tierKey: "champion",
      badgeClass: "tier-champion",
      templateSrc: "assets/cert-appre.webp",
      templateFallbackSrc: "assets/cert-appre.png",
      ribbonText: "SUSTAINABILITY CHAMPION (20+ BAGS)",
      headline: "Certificate of Appreciation",
      subHeadline: "20+ NEWSPAPER BAGS ACHIEVEMENT",
      bgPrimary: "#FAF4EA",
      bgGlow: "#F6DFC9",
      outerBorder: "#8D3919",
      innerBorder: "#B8652B",
      accentColor: "#9F4420",
      titleColor: "#6F2B11",
      sealBg: "#8D3919",
      sealRing: "#E5AA6E",
      sealText: "#FFF1DF"
    },
    "Participant": {
      tierKey: "participant",
      badgeClass: "",
      templateSrc: "assets/cert-part.webp",
      templateFallbackSrc: "assets/cert-part.png",
      ribbonText: "CERTIFICATE OF PARTICIPATION",
      headline: "Certificate of Participation",
      subHeadline: "VERIFIED ECO-ACTION CONTRIBUTOR",
      bgPrimary: "#FAF6EE",
      bgGlow: "#E5EFE8",
      outerBorder: "#274733",
      innerBorder: "#8B5A2B",
      accentColor: "#355C43",
      titleColor: "#1F3B29",
      sealBg: "#274733",
      sealRing: "#B98A4E",
      sealText: "#FAF6EE"
    },
    "Volunteer": {
      tierKey: "volunteer",
      badgeClass: "tier-volunteer",
      templateSrc: "assets/cert-volunteer.webp",
      templateFallbackSrc: "assets/Volunteers certs.png",
      ribbonText: "OFFICIAL EVENT VOLUNTEER",
      headline: "Certificate of Appreciation",
      subHeadline: "EVENT VOLUNTEER • KADALEKAYI PARISHE 2026",
      bgPrimary: "#FAF6EE",
      bgGlow: "#E8EEF7",
      outerBorder: "#1F3E6B",
      innerBorder: "#8B5A2B",
      accentColor: "#355D96",
      titleColor: "#1F3E6B",
      sealBg: "#1F3E6B",
      sealRing: "#C9A154",
      sealText: "#FAF6EE"
    }
  };

  let currentCertDataUrl = "";
  let currentCertBlob = null;
  let currentCertBlobPromise = null;
  let currentCertFileName = "";
  let currentCertVerifyUrl = "";
  let currentCertData = null;
  let currentCertUsedFallback = false;
  const certLogoCache = {};
  const certLogoInFlight = {};
  const certRenderCache = {};
  const autoDownloadedShareTokens = new Set();

  function isCachedRenderUrl(url) {
    if (!url) return false;
    return Object.keys(certRenderCache).some((k) => certRenderCache[k] && certRenderCache[k].url === url);
  }

  function revokeCurrentCertObjectUrl() {
    if (currentCertDataUrl && currentCertDataUrl.indexOf("blob:") === 0 && !isCachedRenderUrl(currentCertDataUrl) && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(currentCertDataUrl);
      } catch (e) { /* ignore revoke errors */ }
    }
    currentCertDataUrl = "";
    currentCertBlob = null;
    currentCertBlobPromise = null;
  }

  function normalizeUsnKey(rawUsn) {
    const clean = String(rawUsn || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length >= 11 && clean.endsWith("T")) return clean.slice(0, -1);
    return clean;
  }

  function hasLocalFeedbackSubmitted(rawUsn) {
    const clean = String(rawUsn || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const base = normalizeUsnKey(clean);
    const list = getStoredUSNs(CONFIG.STORAGE_KEYS.FEEDBACK_USNS);
    return Boolean((clean && list.includes(clean)) || (base && list.includes(base)));
  }

  function markLocalFeedbackSubmitted(rawUsn) {
    const clean = String(rawUsn || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const base = normalizeUsnKey(clean);
    if (clean) saveStoredUSN(CONFIG.STORAGE_KEYS.FEEDBACK_USNS, clean);
    if (base && base !== clean) saveStoredUSN(CONFIG.STORAGE_KEYS.FEEDBACK_USNS, base);
  }

  function queuePendingFeedback(payload) {
    if (!payload || !payload.usn) return;
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.PENDING_FEEDBACK);
      const list = raw ? JSON.parse(raw) : [];
      const key = normalizeUsnKey(payload.usn);
      const filtered = Array.isArray(list) ? list.filter((item) => normalizeUsnKey(item && item.usn) !== key) : [];
      filtered.push(payload);
      localStorage.setItem(CONFIG.STORAGE_KEYS.PENDING_FEEDBACK, JSON.stringify(filtered.slice(-10)));
    } catch (e) { /* ignore storage quota */ }
  }

  let flushingPendingFeedback = false;
  async function flushPendingFeedbackQueue() {
    if (flushingPendingFeedback || !isLiveBackendConfigured()) return;
    flushingPendingFeedback = true;
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.PENDING_FEEDBACK);
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list) || list.length === 0) return;

      const remaining = [];
      for (const item of list) {
        if (!item || !item.usn) continue;
        try {
          const res = await sendToBackend(item, { maxRetries: 1 });
          if (!res || res.status !== "success") {
            remaining.push(item);
          } else {
            markLocalFeedbackSubmitted(item.usn);
          }
        } catch (err) {
          remaining.push(item);
        }
      }
      if (remaining.length > 0) {
        localStorage.setItem(CONFIG.STORAGE_KEYS.PENDING_FEEDBACK, JSON.stringify(remaining));
      } else {
        localStorage.removeItem(CONFIG.STORAGE_KEYS.PENDING_FEEDBACK);
      }
    } catch (e) {
      /* ignore */
    } finally {
      flushingPendingFeedback = false;
    }
  }

  function formatPositionOrdinal(cert) {
    const rawPos = String((cert && cert.position) || "").trim();
    if (/^[1-9]\d*(st|nd|rd|th)$/i.test(rawPos)) return rawPos.toLowerCase();
    const num = parseInt(String(rawPos || (cert && cert.rank) || "").replace(/[^0-9]/g, ""), 10) || 0;
    if (num < 1) return "";
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
    return `${num}${{ 1: "st", 2: "nd", 3: "rd" }[num % 10] || "th"}`;
  }

  function formatCertDisplayName(rawName) {
    const clean = String(rawName || "").trim().replace(/\s+/g, " ");
    if (!clean) return "Verified Participant";
    return clean
      .split(" ")
      .map((word) => {
        if (word.length <= 1) return word.toUpperCase();
        // Keep intentional acronyms uppercase, normalize lowercase/mixed words cleanly
        if (/^[A-Z]{2,4}$/.test(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(" ");
  }

  function dataUrlToPngBlob(dataUrl) {
    if (!dataUrl || typeof Blob !== "function") return null;
    try {
      const parts = dataUrl.split(",");
      const byteStr = atob(parts[1] || "");
      const arr = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) {
        arr[i] = byteStr.charCodeAt(i);
      }
      return new Blob([arr], { type: "image/png" });
    } catch (e) {
      return null;
    }
  }

  function triggerCertPngDownload(dataUrl, fileName, prebuiltBlob) {
    if (!dataUrl && !prebuiltBlob) return;
    const blob = prebuiltBlob || dataUrlToPngBlob(dataUrl);
    const link = document.createElement("a");
    let objectUrl = "";
    if (blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
    } else {
      link.href = dataUrl;
    }
    link.download = fileName || "RNSIT_MUNSoc_Certificate.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (objectUrl) {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 2500);
    }
  }

  function buildShareMessages(cert, verifyUrl) {
    const name = formatCertDisplayName(cert.fullName || cert.usn);
    const bags = parseInt(cert.verifiedBags, 10) || 0;
    const rank = parseInt(cert.rank, 10) || 0;
    const posOrdinal = formatPositionOrdinal(cert);
    const { name: tierName } = resolveClientCertTheme(cert);
    const branchText = cert.branch ? ` (${cert.branch})` : "";

    let linkedInIntro = "";
    let achievementLine = "";
    let waHeadline = "";

    if (tierName === "Volunteer") {
      linkedInIntro = `Proud to receive my Certificate of Appreciation for actively volunteering in the Plastic-Free Kadalekayi Parishe 2026: Campus Paper-Bag Making & Sustainability Drive hosted by @RNSIT MUN Society, RNSIT Climate Cell, and The Zero Waste Collective at @RNS Institute of Technology!`;
      achievementLine = `Role: Verified Event Volunteer${branchText} supporting campus coordination, bag verification, and a plastic-free Basavanagudi Kadalekayi Parishe (UN SDGs 11, 12, and 17).`;
      waHeadline = `*Certificate of Appreciation (Event Volunteer)* — honored to volunteer for Plastic-Free Kadalekayi Parishe 2026!`;
    } else if (tierName === "Top 5 Winner") {
      const posPhrase = posOrdinal ? `${posOrdinal} Position` : `Top 5 Position`;
      linkedInIntro = `Honored to receive the Certificate of Appreciation for securing ${posPhrase} on the RNSIT Sustainability Leaderboard in the Plastic-Free Kadalekayi Parishe 2026 Drive hosted by @RNSIT MUN Society, RNSIT Climate Cell, and The Zero Waste Collective at @RNS Institute of Technology!`;
      achievementLine = `Achievement: ${posPhrase} overall by crafting ${bags} verified handmade paper bags${branchText} toward a plastic-free Basavanagudi Kadalekayi Parishe (UN SDGs 11, 12, and 17).`;
      waHeadline = `*Top 5 Winner (${posPhrase})!* Craft milestone: *${bags} paper bags* verified!`;
    } else if (tierName === "Sustainability Champion") {
      linkedInIntro = `Proud to earn the Certificate of Appreciation as a Sustainability Champion in the Plastic-Free Kadalekayi Parishe 2026 Drive hosted by @RNSIT MUN Society, RNSIT Climate Cell, and The Zero Waste Collective at @RNS Institute of Technology!`;
      achievementLine = `Milestone: Crafted 20+ handmade newspaper bags${branchText} (${bags} verified bags) supporting a plastic-free Basavanagudi Kadalekayi Parishe and UN SDGs 11, 12, and 17.`;
      waHeadline = `*Sustainability Champion (20+ Paper Bags)* — Certificate of Appreciation earned!`;
    } else {
      linkedInIntro = `Glad to receive my Certificate of Participation in the Plastic-Free Kadalekayi Parishe 2026: Campus Paper-Bag Making & Sustainability Drive hosted by @RNSIT MUN Society, RNSIT Climate Cell, and The Zero Waste Collective at @RNS Institute of Technology!`;
      achievementLine = `Contribution: Crafted ${bags} verified handmade newspaper bags${branchText} to help replace single-use plastics at Kadalekayi Parishe (aligned with UN SDGs 11, 12, and 17).`;
      waHeadline = `*Certificate of Participation* earned for crafting *${bags} paper bags*!`;
    }

    const linkedInParts = [
      linkedInIntro,
      "",
      achievementLine
    ];
    if (verifyUrl) {
      linkedInParts.push("", `Verify certificate: ${verifyUrl}`);
    }
    linkedInParts.push(
      "",
      "#PlasticFreeKadalekayiParishe #RNSITMUNSoc #RNSITMUNSociety #RNSIT #RNSITClimateCell #TheZeroWasteCollective #SDG12 #Sustainability"
    );
    const linkedInText = linkedInParts.join("\n");

    const whatsAppText = [
      `Official *RNSIT MUN Society x RNSIT Climate Cell x Zero Waste Collective* Certificate — *Plastic-Free Kadalekayi Parishe 2026*`,
      ``,
      `Recipient: ${name}`,
      waHeadline,
      verifyUrl ? `View verified certificate: ${verifyUrl}` : ""
    ].filter(Boolean).join("\n");

    const certUrlName = tierName === "Top 5 Winner" && posOrdinal
      ? `Plastic-Free Kadalekayi Parishe 2026 — ${posOrdinal} Position`
      : tierName === "Volunteer"
        ? "Plastic-Free Kadalekayi Parishe 2026 — Event Volunteer"
        : `Plastic-Free Kadalekayi Parishe 2026 — ${tierName}`;
    const linkedInProfileUrl = "https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME"
      + `&name=${encodeURIComponent(certUrlName)}`
      + `&organizationName=${encodeURIComponent("RNSIT MUN Society")}`
      + `&issueYear=2026&issueMonth=12`
      + `&certId=${encodeURIComponent(cert.token || "")}`
      + `&certUrl=${encodeURIComponent(verifyUrl || "")}`;

    return { linkedInText, whatsAppText, linkedInProfileUrl };
  }

  function loadCertImageOnce(src) {
    return new Promise((resolve) => {
      let settled = false;
      const img = new Image();
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(null);
      }, 20000);
      img.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          resolve(null);
        }
      };
      img.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  function loadCertAssetSafe(src, maxAttempts = 3) {
    const cached = certLogoCache[src];
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
    if (certLogoInFlight[src]) {
      return certLogoInFlight[src];
    }

    const promise = (async () => {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const fetchUrl = attempt === 1
          ? src
          : `${src}${src.indexOf("?") === -1 ? "?" : "&"}retry=${attempt}_${Date.now()}`;
        const img = await loadCertImageOnce(fetchUrl);
        if (img && img.naturalWidth > 0) {
          certLogoCache[src] = img;
          return img;
        }
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, attempt * 500));
        }
      }
      // Never cache failure permanently so the user can retry without refreshing
      return null;
    })().finally(() => {
      delete certLogoInFlight[src];
    });

    certLogoInFlight[src] = promise;
    return promise;
  }

  function preloadCertTemplateForRecord(certsOrCert) {
    const list = Array.isArray(certsOrCert) ? certsOrCert : [certsOrCert];
    list.forEach((cert) => {
      if (!cert) return;
      const { theme } = resolveClientCertTheme(cert);
      if (theme && theme.templateSrc) {
        loadCertAssetSafe(theme.templateSrc, 2).catch(() => {});
      }
    });
  }

  function exportCanvasAsPng(canvas) {
    if (canvas && typeof canvas.toBlob === "function" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      // Fast ~40ms WebP preview URL (at native 3500x2475 / 3000x2121 pixels) while lossless PNG encodes in background
      const previewPromise = new Promise((resolve) => {
        canvas.toBlob((previewBlob) => {
          if (previewBlob && previewBlob.size > 0) {
            resolve(URL.createObjectURL(previewBlob));
            return;
          }
          resolve("");
        }, "image/webp", 0.95);
      });

      const blobPromise = new Promise((resolve) => {
        canvas.toBlob((pngBlob) => {
          if (pngBlob && pngBlob.size > 0) {
            resolve(pngBlob);
            return;
          }
          const fallbackUrl = canvas.toDataURL("image/png");
          resolve(dataUrlToPngBlob(fallbackUrl));
        }, "image/png");
      });

      return previewPromise.then((previewUrl) => {
        if (previewUrl) {
          return { url: previewUrl, blob: null, blobPromise };
        }
        return blobPromise.then((pngBlob) => ({
          url: pngBlob ? URL.createObjectURL(pngBlob) : canvas.toDataURL("image/png"),
          blob: pngBlob,
          blobPromise: Promise.resolve(pngBlob)
        }));
      });
    }

    const dataUrl = canvas.toDataURL("image/png");
    const syncBlob = dataUrlToPngBlob(dataUrl);
    return Promise.resolve({
      url: dataUrl,
      blob: syncBlob,
      blobPromise: Promise.resolve(syncBlob)
    });
  }

  function buildCertVerifyUrl(token) {
    const cleanToken = String(token || "").trim().toUpperCase();
    if (!cleanToken) return "";
    const base = window.location.origin && window.location.origin !== "null"
      ? `${window.location.origin}${window.location.pathname}`
      : window.location.href.split("?")[0].split("#")[0];
    return `${base}?verify=${encodeURIComponent(cleanToken)}`;
  }

  function formatCertTierLabel(cert, tierName) {
    const pos = formatPositionOrdinal(cert);
    if (tierName === "Volunteer") return "Event Volunteer";
    if (tierName === "Top 5 Winner" && pos) return `Top 5 Winner • ${pos} Position`;
    if (tierName === "Sustainability Champion") return "Sustainability Champion • 20+ Bags";
    return tierName;
  }

  function resolveClientCertTheme(cert) {
    const kind = String((cert && cert.kind) || "").trim().toLowerCase();
    const rawTier = String((cert && cert.tier) || "").trim().toLowerCase();
    if (kind === "volunteer" || rawTier.indexOf("volunteer") !== -1) {
      return { name: "Volunteer", theme: CERT_THEMES["Volunteer"] };
    }

    const rank = parseInt(String(cert.position || cert.rank || "").replace(/[^0-9]/g, ""), 10) || 0;
    const bags = parseInt(cert.verifiedBags, 10) || 0;

    if ((rank >= 1 && rank <= 5 && bags >= 30) || rawTier.indexOf("top 5") !== -1 || rawTier === "winner") {
      return { name: "Top 5 Winner", theme: CERT_THEMES["Top 5 Winner"] };
    }
    if (bags >= (CONFIG.CHAMPION_MIN_BAGS || 20) || rawTier.indexOf("champion") !== -1) {
      return { name: "Sustainability Champion", theme: CERT_THEMES["Sustainability Champion"] };
    }
    return { name: "Participant", theme: CERT_THEMES["Participant"] };
  }

  async function renderCertificateCanvas(cert, options) {
    const BASE_W = 1024;
    const BASE_H = 724;
    const CERT_DATA_FONT_FAMILY = '"EB Garamond", Georgia, "Times New Roman", serif';
    const { name: tierName, theme } = resolveClientCertTheme(cert);
    const verifiedBags = parseInt(cert.verifiedBags, 10) || 0;
    const posOrdinal = formatPositionOrdinal(cert);
    const recipientName = formatCertDisplayName(cert.fullName || cert.usn || "Participant");
    const displayUsn = cert.usn ? String(cert.usn).trim().toUpperCase() : "VERIFIED CREDENTIAL";

    const cacheKey = `${tierName}|${cert.token || ""}|${recipientName}|${displayUsn}`;
    if (!(options && options.bypassCache) && certRenderCache[cacheKey] && !certRenderCache[cacheKey].usedFallback) {
      return certRenderCache[cacheKey];
    }

    // Ensure EB Garamond font is loaded cleanly before drawing onto canvas
    try {
      if (document.fonts && typeof document.fonts.load === "function") {
        await Promise.race([
          Promise.all([
            document.fonts.load('500 24px "EB Garamond"'),
            document.fonts.ready
          ]),
          new Promise((res) => setTimeout(res, 1500))
        ]);
      }
    } catch (e) { /* proceed with fallback serif if offline */ }

    let templateImg = theme.templateSrc ? await loadCertAssetSafe(theme.templateSrc, 2) : null;
    if (!templateImg && theme.templateFallbackSrc) {
      templateImg = await loadCertAssetSafe(theme.templateFallbackSrc, 2);
    }

    // Render at exact 1:1 native pixel resolution of the 2048x1448 template to avoid bilinear blur
    const W = templateImg ? Math.max(2048, templateImg.naturalWidth || 2048) : 2048;
    const H = templateImg ? Math.max(1448, templateImg.naturalHeight || 1448) : 1448;
    const scaleX = W / BASE_W;
    const scaleY = H / BASE_H;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (templateImg) {
      ctx.drawImage(templateImg, 0, 0, W, H);
      ctx.save();
      ctx.scale(scaleX, scaleY);

      // 1. Full Name on left underline (x: 77.5..423.6, center: 250.5, rule y: 338.7)
      let nameSize = 24;
      ctx.font = `500 ${nameSize}px ${CERT_DATA_FONT_FAMILY}`;
      while (ctx.measureText(recipientName).width > 330 && nameSize > 13) {
        nameSize -= 1;
        ctx.font = `500 ${nameSize}px ${CERT_DATA_FONT_FAMILY}`;
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#1B2C20";
      ctx.fillText(recipientName, 250.5, 332);

      // 2. USN on right underline (x: 551.8..897.9, center: 724.8, rule y: 339.6)
      let usnSize = cert.usn ? 21.5 : 17;
      ctx.font = `500 ${usnSize}px ${CERT_DATA_FONT_FAMILY}`;
      while (ctx.measureText(displayUsn).width > 325 && usnSize > 12) {
        usnSize -= 1;
        ctx.font = `500 ${usnSize}px ${CERT_DATA_FONT_FAMILY}`;
      }
      ctx.fillStyle = cert.usn ? "#1B2C20" : "#2D4C37";
      ctx.fillText(displayUsn, 724.8, 332);

      // 3. Top 5 Winner inline blanks ("secured ______ position by crafting ______ paper bags")
      if (tierName === "Top 5 Winner") {
        const fillBlank = (centerX, label) => {
          ctx.fillStyle = "#1B2C20";
          ctx.font = `500 17.5px ${CERT_DATA_FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(label, centerX, 374.2);
        };

        fillBlank(511.8, posOrdinal || "Top 5");
        fillBlank(682.8, String(verifiedBags));
      }

      // 4. Discreet bottom-left verification token inside margin above border
      if (cert.token) {
        ctx.textAlign = "left";
        ctx.fillStyle = "rgba(39, 71, 51, 0.82)";
        ctx.font = `500 11.5px ${CERT_DATA_FONT_FAMILY}`;
        ctx.fillText(`VERIFY ID: ${cert.token}`, 78, 703);
      }

      ctx.restore();
      const exported = await exportCanvasAsPng(canvas);
      const resultObj = { url: exported.url, blob: exported.blob, blobPromise: exported.blobPromise, usedFallback: false };
      if (exported.blobPromise) {
        exported.blobPromise.then((b) => {
          if (b) resultObj.blob = b;
        }).catch(() => {});
      }
      certRenderCache[cacheKey] = resultObj;
      return resultObj;
    }

    // Fallback procedural card if custom PNG asset still fails to load after retries
    ctx.fillStyle = theme.bgPrimary;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = theme.outerBorder;
    ctx.lineWidth = 14;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.textAlign = "center";
    ctx.fillStyle = theme.titleColor;
    ctx.font = `500 76px ${CERT_DATA_FONT_FAMILY}`;
    ctx.fillText(theme.headline, W / 2, 340);
    ctx.fillStyle = "#1B2C20";
    ctx.font = `500 70px ${CERT_DATA_FONT_FAMILY}`;
    ctx.fillText(recipientName, W / 2, 560);
    ctx.font = `500 38px ${CERT_DATA_FONT_FAMILY}`;
    ctx.fillText(`${displayUsn}  |  ${verifiedBags} Verified Bags${posOrdinal ? `  |  ${posOrdinal} Position` : ""}`, W / 2, 660);
    ctx.font = `500 28px ${CERT_DATA_FONT_FAMILY}`;
    ctx.fillText(`VERIFY ID: ${cert.token || "VERIFIED"}`, W / 2, 1340);
    const fallbackExported = await exportCanvasAsPng(canvas);
    return { url: fallbackExported.url, blob: fallbackExported.blob, blobPromise: fallbackExported.blobPromise, usedFallback: true };
  }

  function openCertificatePortal() {
    const portalOverlay = document.getElementById("cert-portal-overlay");
    if (!portalOverlay) return;
    const alertEl = document.getElementById("cert-alert");
    hideAlert(alertEl);
    portalOverlay.removeAttribute("hidden");
    document.body.style.overflow = "hidden";
    const usnEl = document.getElementById("cert-usn");
    if (usnEl) usnEl.focus();
  }

  function closeCertificatePortal() {
    const portalOverlay = document.getElementById("cert-portal-overlay");
    const formLookup = document.getElementById("form-cert-lookup");
    const ineligibleView = document.getElementById("cert-ineligible-view");
    const feedbackView = document.getElementById("cert-feedback-view");
    const resultView = document.getElementById("cert-result-view");
    const thanksBanner = document.getElementById("cert-feedback-thanks");
    const goodiesNote = document.getElementById("cert-goodies-note");
    const linkedInDraftBox = document.getElementById("cert-linkedin-draft");
    const retryBanner = document.getElementById("cert-template-retry-banner");
    const switcherBar = document.getElementById("cert-switcher-bar");
    const previewImg = document.getElementById("cert-preview-img");
    const alertEl = document.getElementById("cert-alert");
    const progressStep = document.getElementById("cert-progress-step");
    const progressLabel = document.getElementById("cert-progress-label");
    const progressFill = document.getElementById("cert-progress-fill");
    if (!portalOverlay) return;
    portalOverlay.setAttribute("hidden", "true");
    document.body.style.overflow = "";
    hideAlert(alertEl);
    revokeCurrentCertObjectUrl();
    currentCertData = null;
    currentCertUsedFallback = false;
    if (previewImg) previewImg.removeAttribute("src");
    if (switcherBar) {
      switcherBar.textContent = "";
      switcherBar.setAttribute("hidden", "true");
    }
    if (ineligibleView) ineligibleView.setAttribute("hidden", "true");
    if (resultView) resultView.setAttribute("hidden", "true");
    if (feedbackView) feedbackView.setAttribute("hidden", "true");
    if (thanksBanner) thanksBanner.setAttribute("hidden", "true");
    if (goodiesNote) goodiesNote.setAttribute("hidden", "true");
    if (linkedInDraftBox) linkedInDraftBox.setAttribute("hidden", "true");
    if (retryBanner) retryBanner.setAttribute("hidden", "true");
    if (formLookup) formLookup.removeAttribute("hidden");
    if (progressStep) progressStep.textContent = "Step 1 of 2";
    if (progressLabel) progressLabel.textContent = "Verify your USN";
    if (progressFill) progressFill.style.width = "35%";
  }

  async function openVerifyCertificateModal(token) {
    const verifyOverlay = document.getElementById("cert-verify-overlay");
    const verifyBody = document.getElementById("cert-verify-body");
    if (!verifyOverlay || !verifyBody) return;

    verifyOverlay.removeAttribute("hidden");
    document.body.style.overflow = "hidden";
    verifyBody.innerHTML = '<div class="lb-empty-state"><p>Verifying credential token and rendering certificate...</p></div>';

    try {
      const res = await sendToBackend({ action: "verify_certificate", token }, { maxRetries: 4 });
      verifyBody.textContent = "";

      const card = document.createElement("div");
      if (res && res.status === "success" && res.valid && res.certificate) {
        const cert = res.certificate;
        const { name: tierName, theme } = resolveClientCertTheme(cert);
        const rendered = await renderCertificateCanvas(cert);

        card.className = "cert-verify-card";

        const headerRow = document.createElement("div");
        headerRow.className = "cert-verify-header-row";

        const heading = document.createElement("h4");
        heading.className = "cert-verify-heading";
        heading.textContent = "Verified Authentic Certificate";

        const tierBadge = document.createElement("span");
        tierBadge.className = `cert-tier-pill ${theme.badgeClass}`.trim();
        tierBadge.textContent = formatCertTierLabel(cert, tierName);

        headerRow.appendChild(heading);
        headerRow.appendChild(tierBadge);

        const frame = document.createElement("div");
        frame.className = "cert-canvas-frame";
        const img = document.createElement("img");
        img.src = rendered.url;
        img.alt = `${formatCertDisplayName(cert.fullName)} — Verified RNSIT MUN Society Certificate`;
        img.className = "cert-preview-img";
        frame.appendChild(img);

        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "btn-submit cert-dl-btn";
        dlBtn.textContent = "Download Verified Certificate (PNG)";
        dlBtn.addEventListener("click", async () => {
          const pngBlob = rendered.blob || (rendered.blobPromise ? await rendered.blobPromise : null);
          triggerCertPngDownload(rendered.url, `RNSIT_MUNSoc_Verified_${cert.token || "Certificate"}.png`, pngBlob);
        });

        card.appendChild(headerRow);
        card.appendChild(frame);
        card.appendChild(dlBtn);
      } else {
        card.className = "cert-verify-card is-invalid-token";

        const heading = document.createElement("h4");
        heading.className = "cert-verify-heading";
        heading.textContent = res && res.reason === "revoked"
          ? "Certificate Revoked or Unverified"
          : "Certificate Not Found";

        const meta = document.createElement("p");
        meta.className = "cert-verify-meta";
        meta.textContent = `No active verified RNSIT MUNSoc credential matched token "${String(token || "").toUpperCase()}".`;

        card.appendChild(heading);
        card.appendChild(meta);
      }
      verifyBody.appendChild(card);
    } catch (err) {
      verifyBody.innerHTML = '<div class="cert-verify-card is-invalid-token"><h4 class="cert-verify-heading">Verification Unavailable</h4><p class="cert-verify-meta">Unable to reach verification server right now. Please try again shortly.</p></div>';
    }
  }

  function initCertificatePortal() {
    const getCertBtn = document.getElementById("btn-get-certificate");
    const portalOverlay = document.getElementById("cert-portal-overlay");
    const closePortalBtn = document.getElementById("btn-close-cert-portal");
    const formLookup = document.getElementById("form-cert-lookup");
    const usnInput = document.getElementById("cert-usn");
    const alertEl = document.getElementById("cert-alert");
    const fetchBtn = document.getElementById("btn-fetch-cert");
    const ineligibleView = document.getElementById("cert-ineligible-view");
    const ineligibleMeta = document.getElementById("cert-ineligible-meta");
    const appealForm = document.getElementById("cert-appeal-form");
    const appealTextInput = document.getElementById("cert-appeal-text");
    const appealCount = document.getElementById("cert-appeal-count");
    const appealSuccessBanner = document.getElementById("cert-appeal-success");
    const submitAppealBtn = document.getElementById("btn-submit-appeal");
    const ineligibleBackBtn = document.getElementById("btn-ineligible-back");
    const feedbackView = document.getElementById("cert-feedback-view");
    const fbVerifiedBadge = document.getElementById("fb-verified-badge");
    const fbPeanutMeter = document.getElementById("fb-peanut-meter");
    const fbPeanutStatus = document.getElementById("fb-peanut-status");
    const fbRatingGroup = document.getElementById("fb-rating-group");
    const fbWellGroup = document.getElementById("fb-well-group");
    const fbWellOtherWrap = document.getElementById("fb-well-other-wrap");
    const fbWellOtherInput = document.getElementById("fb-well-other-text");
    const fbWellOtherCount = document.getElementById("fb-well-other-count");
    const fbImproveWrap = document.getElementById("fb-improve-wrap");
    const fbImproveGroup = document.getElementById("fb-improve-group");
    const fbImproveOtherWrap = document.getElementById("fb-improve-other-wrap");
    const fbImproveOtherInput = document.getElementById("fb-improve-other-text");
    const fbImproveOtherCount = document.getElementById("fb-improve-other-count");
    const fbBagStatus = document.getElementById("fb-bag-status");
    const fbFutureGroup = document.getElementById("fb-future-group");
    const fbNoteInput = document.getElementById("fb-note");
    const fbNoteCount = document.getElementById("fb-note-count");
    const fbSubmitBtn = document.getElementById("btn-submit-feedback");
    const resultView = document.getElementById("cert-result-view");
    const thanksBanner = document.getElementById("cert-feedback-thanks");
    const goodiesNote = document.getElementById("cert-goodies-note");
    const linkedInDraftBox = document.getElementById("cert-linkedin-draft");
    const copyLinkedInDraftBtn = document.getElementById("btn-copy-linkedin-draft");
    const switcherBar = document.getElementById("cert-switcher-bar");
    const templateRetryBanner = document.getElementById("cert-template-retry-banner");
    const retryTemplateBtn = document.getElementById("btn-retry-cert-template");
    const progressStep = document.getElementById("cert-progress-step");
    const progressLabel = document.getElementById("cert-progress-label");
    const progressFill = document.getElementById("cert-progress-fill");
    const tierBadge = document.getElementById("cert-tier-badge");
    const tokenDisplay = document.getElementById("cert-token-display");
    const previewImg = document.getElementById("cert-preview-img");
    const downloadBtn = document.getElementById("btn-download-cert");
    const shareLinkedInBtn = document.getElementById("btn-share-linkedin");
    const addLinkedInProfileBtn = document.getElementById("btn-add-linkedin-profile");
    const shareWhatsAppBtn = document.getElementById("btn-share-whatsapp");
    const copyLinkBtn = document.getElementById("btn-copy-verify-link");

    const verifyOverlay = document.getElementById("cert-verify-overlay");
    const closeVerifyBtn = document.getElementById("btn-close-cert-verify");

    if (getCertBtn && CONFIG.CERTIFICATES_RELEASED) {
      getCertBtn.classList.remove("btn-get-cert-locked");
      getCertBtn.classList.add("btn-get-cert-active");
      getCertBtn.setAttribute("aria-disabled", "false");
      getCertBtn.setAttribute("aria-controls", "cert-portal-overlay");
      getCertBtn.setAttribute("title", "Verify your USN to reflect and download your certificate");
      getCertBtn.addEventListener("click", () => {
        openCertificatePortal();
        trackEvent("Certificate_Portal_Opened");
      });
    }

    if (closePortalBtn) closePortalBtn.addEventListener("click", closeCertificatePortal);
    if (portalOverlay) {
      portalOverlay.addEventListener("click", (e) => {
        if (e.target === portalOverlay) closeCertificatePortal();
      });
    }

    if (closeVerifyBtn && verifyOverlay) {
      closeVerifyBtn.addEventListener("click", () => {
        verifyOverlay.setAttribute("hidden", "true");
        document.body.style.overflow = "";
      });
      verifyOverlay.addEventListener("click", (e) => {
        if (e.target === verifyOverlay) {
          verifyOverlay.setAttribute("hidden", "true");
          document.body.style.overflow = "";
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (portalOverlay && !portalOverlay.hasAttribute("hidden")) closeCertificatePortal();
      if (verifyOverlay && !verifyOverlay.hasAttribute("hidden")) {
        verifyOverlay.setAttribute("hidden", "true");
        document.body.style.overflow = "";
      }
    });

    if (usnInput) {
      usnInput.addEventListener("input", () => {
        usnInput.value = usnInput.value.toUpperCase().replace(/[^A-Z0-9-]/g, "");
        clearInputError("cert-usn");
      });
    }

    const ensureCurrentCertPngBlob = async () => {
      if (currentCertBlob) return currentCertBlob;
      if (currentCertBlobPromise) {
        try {
          const resolvedBlob = await currentCertBlobPromise;
          if (resolvedBlob) {
            currentCertBlob = resolvedBlob;
            return resolvedBlob;
          }
        } catch (err) { /* fallback below */ }
      }
      return dataUrlToPngBlob(currentCertDataUrl);
    };

    if (downloadBtn) {
      downloadBtn.addEventListener("click", async () => {
        if (!currentCertDataUrl && !currentCertBlob && !currentCertBlobPromise) return;
        const blob = await ensureCurrentCertPngBlob();
        triggerCertPngDownload(currentCertDataUrl, currentCertFileName, blob);
        if (currentCertData && currentCertData.token) {
          autoDownloadedShareTokens.add(currentCertData.token);
        }
        trackEvent("Certificate_Downloaded");
      });
    }

    const isMobileBrowser = () => /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent || "");

    const copyTextSyncWithClipboard = (txt) => {
      let copied = false;
      try {
        const ta = document.createElement("textarea");
        ta.value = txt;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "0";
        ta.style.left = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus({ preventScroll: true });
        ta.select();
        copied = Boolean(document.execCommand && document.execCommand("copy"));
        document.body.removeChild(ta);
      } catch (err) { /* ignore fallback denial */ }
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(txt).catch(() => {});
          copied = true;
        }
      } catch (err) { /* ignore async denial */ }
      return copied;
    };

    const copyCertPngToClipboard = async () => {
      try {
        const blob = await ensureCurrentCertPngBlob();
        if (blob && navigator.clipboard && typeof navigator.clipboard.write === "function" && typeof ClipboardItem === "function") {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          return true;
        }
      } catch (err) { /* ignore clipboard image write denial on unsupported browsers */ }
      return false;
    };

    const prepareSharePng = async (skipImageClipboard) => {
      const tok = (currentCertData && currentCertData.token) || "local";
      const blob = await ensureCurrentCertPngBlob();
      if ((currentCertDataUrl || blob) && !autoDownloadedShareTokens.has(tok)) {
        triggerCertPngDownload(currentCertDataUrl, currentCertFileName, blob);
        autoDownloadedShareTokens.add(tok);
      }
      if (skipImageClipboard) return false;
      return copyCertPngToClipboard();
    };

    const flashShareBtnLabel = (btn, tempText, defaultText) => {
      const labelEl = btn ? btn.querySelector(".cert-btn-text") : null;
      if (!labelEl) return;
      labelEl.textContent = tempText;
      setTimeout(() => { labelEl.textContent = defaultText; }, 2800);
    };

    if (shareLinkedInBtn) {
      shareLinkedInBtn.addEventListener("click", () => {
        if (!currentCertData) return;
        const { linkedInText } = buildShareMessages(currentCertData, currentCertVerifyUrl);
        const isMobile = isMobileBrowser();
        const targetShareUrl = currentCertVerifyUrl || window.location.href.split("?")[0].split("#")[0];
        const { name: activeTier } = resolveClientCertTheme(currentCertData);
        const certTitle = activeTier === "Volunteer"
          ? "Plastic-Free Kadalekayi Parishe 2026 — Volunteer Certificate"
          : "Plastic-Free Kadalekayi Parishe 2026 — RNSIT MUNSoc Certificate";

        if (isMobile) {
          copyTextSyncWithClipboard(linkedInText);
          if (linkedInDraftBox) linkedInDraftBox.removeAttribute("hidden");
        }

        // Mobile uses /shareArticle (registered LinkedIn App Link like /profile/add, avoiding browser login walls);
        // Desktop opens /feed/?shareActive=true&text=... with full formatted post prefilled.
        const shareUrl = isMobile
          ? `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(targetShareUrl)}&title=${encodeURIComponent(certTitle)}&summary=${encodeURIComponent(linkedInText)}`
          : `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(linkedInText)}`;
        window.open(shareUrl, "_blank", "noopener,noreferrer");

        prepareSharePng(isMobile).then((copiedImg) => {
          flashShareBtnLabel(
            shareLinkedInBtn,
            isMobile ? "Text Copied • Paste" : (copiedImg ? "Copied PNG • Ctrl+V" : "PNG Saved • Attach"),
            "Share on LinkedIn"
          );
        });
        trackEvent("Certificate_Shared_LinkedIn");
      });
    }

    if (copyLinkedInDraftBtn) {
      copyLinkedInDraftBtn.addEventListener("click", () => {
        if (!currentCertData) return;
        const { linkedInText } = buildShareMessages(currentCertData, currentCertVerifyUrl);
        copyTextSyncWithClipboard(linkedInText);
        const orig = copyLinkedInDraftBtn.textContent;
        copyLinkedInDraftBtn.textContent = "Copied!";
        setTimeout(() => { copyLinkedInDraftBtn.textContent = orig; }, 2000);
      });
    }

    if (addLinkedInProfileBtn) {
      addLinkedInProfileBtn.addEventListener("click", () => {
        if (!currentCertData) return;
        const { linkedInProfileUrl } = buildShareMessages(currentCertData, currentCertVerifyUrl);
        window.open(linkedInProfileUrl, "_blank", "noopener,noreferrer");
        trackEvent("Certificate_Added_LinkedIn_Profile");
      });
    }

    if (shareWhatsAppBtn) {
      shareWhatsAppBtn.addEventListener("click", () => {
        if (!currentCertData) return;
        const { whatsAppText } = buildShareMessages(currentCertData, currentCertVerifyUrl);
        const isMobile = isMobileBrowser();
        const waBase = isMobile ? "https://api.whatsapp.com/send" : "https://web.whatsapp.com/send";
        const waUrl = `${waBase}?text=${encodeURIComponent(whatsAppText)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");
        prepareSharePng(isMobile).then((copiedImg) => {
          flashShareBtnLabel(
            shareWhatsAppBtn,
            copiedImg ? "Copied PNG • Ctrl+V" : "PNG Saved • Attach",
            "Share on WhatsApp"
          );
        });
        trackEvent("Certificate_Shared_WhatsApp");
      });
    }

    if (copyLinkBtn) {
      copyLinkBtn.addEventListener("click", async () => {
        if (!currentCertVerifyUrl) return;
        const labelEl = copyLinkBtn.querySelector(".cert-btn-text");
        try {
          await navigator.clipboard.writeText(currentCertVerifyUrl);
          if (labelEl) {
            labelEl.textContent = "Link Copied!";
            setTimeout(() => { labelEl.textContent = "Copy Verify Link"; }, 1800);
          }
        } catch (err) {
          showAlert(alertEl, "success", `Verification link: ${currentCertVerifyUrl}`);
        }
      });
    }

    const createMiniSvg = (cls, w, h, children) => {
      const svg = createSvgEl("svg", { viewBox: `0 0 ${w} ${h}`, class: cls, fill: "none", "aria-hidden": "true" });
      children.forEach((node) => svg.appendChild(node));
      return svg;
    };

    if (fbPeanutMeter) {
      fbPeanutMeter.querySelectorAll(".fb-peanut-pod").forEach((pod) => {
        if (pod.childElementCount > 0) return;
        pod.appendChild(createMiniSvg("fb-peanut-svg", 40, 56, [
          createSvgEl("path", {
            class: "fb-pn-shell",
            d: "M20 3C13.5 3 8 8.5 8 15C8 20 11 23.5 13.5 26.5C11 29.5 8 33 8 38C8 46.5 13.5 53 20 53C26.5 53 32 46.5 32 38C32 33 29 29.5 26.5 26.5C29 23.5 32 20 32 15C32 8.5 26.5 3 20 3Z",
            "stroke-width": "2.1",
            "stroke-linejoin": "round"
          }),
          createSvgEl("path", { class: "fb-pn-detail", d: "M14 13C17 15 23 15 26 13", "stroke-width": "1.4", "stroke-linecap": "round" }),
          createSvgEl("path", { class: "fb-pn-detail", d: "M13 20C16 22 24 22 27 20", "stroke-width": "1.4", "stroke-linecap": "round" }),
          createSvgEl("path", { class: "fb-pn-detail", d: "M14 35C17 37 23 37 26 35", "stroke-width": "1.4", "stroke-linecap": "round" }),
          createSvgEl("path", { class: "fb-pn-detail", d: "M13 42C16 44 24 44 27 42", "stroke-width": "1.4", "stroke-linecap": "round" })
        ]));
      });
    }

    if (fbFutureGroup) {
      fbFutureGroup.querySelectorAll(".fb-bag-slot").forEach((slot) => {
        if (slot.childElementCount > 0) return;
        slot.appendChild(createMiniSvg("fb-bag-svg", 36, 32, [
          createSvgEl("path", {
            class: "fb-bg-body",
            d: "M6 6 Q18 7.5 30 6 L31.5 28 C31.6 29.2 30.7 30 29.5 30 L6.5 30 C5.3 30 4.4 29.2 4.5 28 Z",
            "stroke-width": "2",
            "stroke-linejoin": "round"
          }),
          createSvgEl("line", { x1: "7", y1: "11", x2: "29", y2: "11", stroke: "currentColor", "stroke-width": "1.3", opacity: "0.45" })
        ]));
      });
    }

    let pendingCertRecord = null;
    let pendingCertList = [];
    let pendingIneligibleContext = null;
    const fbState = {
      rating: 0,
      ratingLabel: "",
      workedWell: new Set(),
      couldImprove: new Set(),
      future: 0
    };

    const setPortalStage = (stage) => {
      if (formLookup) {
        if (stage === "lookup") formLookup.removeAttribute("hidden");
        else formLookup.setAttribute("hidden", "true");
      }
      if (ineligibleView) {
        if (stage === "ineligible") ineligibleView.removeAttribute("hidden");
        else ineligibleView.setAttribute("hidden", "true");
      }
      if (feedbackView) {
        if (stage === "feedback") feedbackView.removeAttribute("hidden");
        else feedbackView.setAttribute("hidden", "true");
      }
      if (resultView) {
        if (stage === "certificate") resultView.removeAttribute("hidden");
        else resultView.setAttribute("hidden", "true");
      }
      if (stage !== "certificate") {
        revokeCurrentCertObjectUrl();
      }
      if (progressStep && progressLabel && progressFill) {
        if (stage === "lookup") {
          progressStep.textContent = "Step 1 of 2";
          progressLabel.textContent = "Verify your USN";
          progressFill.style.width = "35%";
        } else if (stage === "ineligible") {
          progressStep.textContent = "Eligibility Notice";
          progressLabel.textContent = "Review or Appeal";
          progressFill.style.width = "50%";
        } else if (stage === "feedback") {
          progressStep.textContent = "Step 2 of 2";
          progressLabel.textContent = "Quick reflection";
          progressFill.style.width = "72%";
        } else {
          progressStep.textContent = "Completed";
          progressLabel.textContent = "Certificate unlocked";
          progressFill.style.width = "100%";
        }
      }
    };

    const resetAppealView = (ctx) => {
      pendingIneligibleContext = ctx;
      if (ineligibleMeta) {
        ineligibleMeta.textContent = `USN: ${ctx.usn}${ctx.reason ? ` — ${ctx.reason}` : ""}`;
      }
      if (appealTextInput) {
        appealTextInput.value = "";
        appealTextInput.disabled = false;
        clearInputError("cert-appeal-text");
      }
      if (appealCount) appealCount.textContent = "0 / 350";
      if (appealSuccessBanner) {
        appealSuccessBanner.setAttribute("hidden", "true");
        appealSuccessBanner.textContent = "";
      }
      if (submitAppealBtn) {
        submitAppealBtn.removeAttribute("hidden");
        submitAppealBtn.disabled = false;
      }
    };

    const isOtherValid = (selectedSet, otherInput) => {
      if (!selectedSet.has("Other")) return true;
      return Boolean(otherInput && otherInput.value.trim().length >= 2);
    };

    const buildSelectedChipValues = (selectedSet, otherInput) => {
      const otherVal = otherInput ? otherInput.value.trim().slice(0, 150) : "";
      return Array.from(selectedSet).map((item) => (
        item === "Other" && otherVal ? `Other: ${otherVal}` : item
      ));
    };

    const resetOtherField = (wrap, input, countEl) => {
      if (wrap) wrap.setAttribute("hidden", "true");
      if (input) input.value = "";
      if (countEl) countEl.textContent = "0 / 150";
    };

    const updateFeedbackButtonState = (isRetry) => {
      if (!fbSubmitBtn) return;
      const needsImprove = fbState.rating > 0 && fbState.rating <= 3;
      const wellOk = fbState.workedWell.size > 0 && isOtherValid(fbState.workedWell, fbWellOtherInput);
      const improveOk = !needsImprove || (fbState.couldImprove.size > 0 && isOtherValid(fbState.couldImprove, fbImproveOtherInput));
      const ready = Boolean(fbState.rating >= 1 && wellOk && improveOk && fbState.future >= 1);
      fbSubmitBtn.classList.toggle("is-incomplete", !ready);
      const labelEl = fbSubmitBtn.querySelector(".btn-label");
      if (labelEl) {
        labelEl.textContent = isRetry
          ? "Retry & Unlock Certificate"
          : ready
            ? "Save Reflection & View Certificate"
            : "Complete Required Questions to Unlock";
      }
    };

    const resetFeedbackForm = () => {
      fbState.rating = 0;
      fbState.ratingLabel = "";
      fbState.workedWell.clear();
      fbState.couldImprove.clear();
      fbState.future = 0;
      if (fbPeanutMeter) {
        fbPeanutMeter.querySelectorAll(".fb-peanut-pod").forEach((pod) => pod.classList.remove("is-roasted", "is-vibrating"));
      }
      if (fbPeanutStatus) fbPeanutStatus.textContent = "Select 1–5";
      if (fbRatingGroup) {
        fbRatingGroup.querySelectorAll(".fb-choice-row").forEach((btn) => {
          btn.classList.remove("is-selected");
          btn.setAttribute("aria-checked", "false");
        });
      }
      if (fbWellGroup) {
        fbWellGroup.querySelectorAll(".fb-chip").forEach((btn) => {
          btn.classList.remove("is-selected");
          btn.setAttribute("aria-pressed", "false");
        });
      }
      resetOtherField(fbWellOtherWrap, fbWellOtherInput, fbWellOtherCount);
      if (fbImproveGroup) {
        fbImproveGroup.querySelectorAll(".fb-chip").forEach((btn) => {
          btn.classList.remove("is-selected");
          btn.setAttribute("aria-pressed", "false");
        });
      }
      resetOtherField(fbImproveOtherWrap, fbImproveOtherInput, fbImproveOtherCount);
      if (fbImproveWrap) fbImproveWrap.setAttribute("hidden", "true");
      if (fbBagStatus) fbBagStatus.textContent = "Select 1–5";
      if (fbFutureGroup) {
        fbFutureGroup.querySelectorAll(".fb-scale-btn").forEach((btn) => {
          btn.classList.remove("is-selected", "is-filled-bag");
          btn.setAttribute("aria-checked", "false");
        });
      }
      if (fbNoteInput) fbNoteInput.value = "";
      if (fbNoteCount) fbNoteCount.textContent = "0 / 150";
      clearInputError("fb-rating");
      clearInputError("fb-well");
      clearInputError("fb-improve");
      clearInputError("fb-future");
      updateFeedbackButtonState(false);
    };

    let lastShownThanks = false;
    let activeCertIdx = 0;
    let certRenderSeq = 0;

    const getCertTabLabel = (cert) => {
      const { name: tName } = resolveClientCertTheme(cert);
      return tName === "Volunteer" ? "Volunteer Certificate" : "Participation Certificate";
    };

    const renderSwitcherTabs = (certList, selectedIdx) => {
      if (!switcherBar) return;
      switcherBar.textContent = "";
      if (!Array.isArray(certList) || certList.length <= 1) {
        switcherBar.setAttribute("hidden", "true");
        return;
      }
      certList.forEach((item, idx) => {
        const tabBtn = document.createElement("button");
        tabBtn.type = "button";
        tabBtn.className = `cert-switcher-tab${idx === selectedIdx ? " is-active" : ""}`;
        tabBtn.setAttribute("role", "tab");
        tabBtn.setAttribute("aria-selected", idx === selectedIdx ? "true" : "false");
        tabBtn.textContent = getCertTabLabel(item);
        tabBtn.addEventListener("click", () => {
          if (idx === activeCertIdx) return;
          revealCertificateResult(certList[idx], false, idx, certList);
        });
        switcherBar.appendChild(tabBtn);
      });
      switcherBar.removeAttribute("hidden");
    };

    const revealCertificateResult = async (cert, showThanks, idxOverride, listOverride, renderOpts) => {
      const mySeq = ++certRenderSeq;
      const activeList = Array.isArray(listOverride) && listOverride.length
        ? listOverride
        : (pendingCertList.length ? pendingCertList : [cert]);
      activeCertIdx = typeof idxOverride === "number" ? idxOverride : Math.max(0, activeList.indexOf(cert));
      currentCertData = cert;
      lastShownThanks = Boolean(showThanks);
      const { name: tierName, theme } = resolveClientCertTheme(cert);
      renderSwitcherTabs(activeList, activeCertIdx);
      if (previewImg && !resultView.hasAttribute("hidden")) {
        previewImg.style.opacity = "0.55";
      }

      const rendered = await renderCertificateCanvas(cert, renderOpts);
      if (mySeq !== certRenderSeq) {
        if (rendered && rendered.url && rendered.url.indexOf("blob:") === 0 && !isCachedRenderUrl(rendered.url) && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          try { URL.revokeObjectURL(rendered.url); } catch (e) { /* ignore */ }
        }
        return;
      }

      const prevUrl = currentCertDataUrl;
      currentCertDataUrl = rendered.url;
      currentCertBlob = rendered.blob;
      currentCertBlobPromise = rendered.blobPromise || null;
      if (!currentCertBlob && currentCertBlobPromise) {
        currentCertBlobPromise.then((b) => {
          if (mySeq === certRenderSeq && b) currentCertBlob = b;
        }).catch(() => {});
      }
      currentCertUsedFallback = Boolean(rendered.usedFallback);
      currentCertVerifyUrl = buildCertVerifyUrl(cert.token);
      currentCertFileName = tierName === "Volunteer"
        ? `RNSIT_MUNSoc_Volunteer_Certificate_${cert.token || cert.usn}.png`
        : `RNSIT_MUNSoc_Certificate_${cert.token || cert.usn}.png`;

      if (previewImg) {
        previewImg.src = currentCertDataUrl;
        previewImg.style.opacity = "";
      }
      if (prevUrl && prevUrl !== currentCertDataUrl && !isCachedRenderUrl(prevUrl) && prevUrl.indexOf("blob:") === 0 && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        try { URL.revokeObjectURL(prevUrl); } catch (e) { /* ignore */ }
      }
      if (templateRetryBanner) {
        if (currentCertUsedFallback) templateRetryBanner.removeAttribute("hidden");
        else templateRetryBanner.setAttribute("hidden", "true");
      }
      if (linkedInDraftBox) {
        linkedInDraftBox.setAttribute("hidden", "true");
      }
      if (tierBadge) {
        tierBadge.textContent = formatCertTierLabel(cert, tierName);
        tierBadge.className = `cert-tier-pill ${theme.badgeClass}`.trim();
      }
      if (tokenDisplay) tokenDisplay.textContent = cert.token || "VERIFIED";
      if (thanksBanner) {
        if (showThanks) thanksBanner.removeAttribute("hidden");
        else thanksBanner.setAttribute("hidden", "true");
      }
      if (goodiesNote) {
        const verifiedBags = parseInt(cert.verifiedBags, 10) || 0;
        if (tierName !== "Volunteer" && verifiedBags >= (CONFIG.CHAMPION_MIN_BAGS || 20)) {
          goodiesNote.removeAttribute("hidden");
        } else {
          goodiesNote.setAttribute("hidden", "true");
        }
      }

      setPortalStage("certificate");
      trackEvent("Certificate_Generated", { tier: tierName, bags: cert.verifiedBags, fallback: currentCertUsedFallback });
    };

    if (retryTemplateBtn) {
      retryTemplateBtn.addEventListener("click", async () => {
        if (!currentCertData) return;
        const origLabel = retryTemplateBtn.textContent;
        retryTemplateBtn.disabled = true;
        retryTemplateBtn.textContent = "Reloading...";
        try {
          await revealCertificateResult(currentCertData, lastShownThanks, activeCertIdx, pendingCertList, { bypassCache: true });
        } finally {
          retryTemplateBtn.disabled = false;
          retryTemplateBtn.textContent = origLabel;
        }
      });
    }

    const selectRating = (val, animatePod) => {
      const targetBtn = fbRatingGroup
        ? fbRatingGroup.querySelector(`.fb-choice-row[data-rating="${val}"]`)
        : null;
      const label = targetBtn ? (targetBtn.getAttribute("data-label") || "") : "";
      fbState.rating = val;
      fbState.ratingLabel = label;

      if (fbPeanutMeter) {
        fbPeanutMeter.querySelectorAll(".fb-peanut-pod").forEach((pod) => {
          const pVal = parseInt(pod.getAttribute("data-rating"), 10) || 0;
          pod.classList.toggle("is-roasted", pVal <= val);
          if (animatePod && pVal === val) {
            pod.classList.add("is-vibrating");
            setTimeout(() => pod.classList.remove("is-vibrating"), 420);
          }
        });
      }
      if (fbPeanutStatus) {
        fbPeanutStatus.textContent = `${val} / 5`;
      }

      if (fbRatingGroup) {
        fbRatingGroup.querySelectorAll(".fb-choice-row").forEach((other) => {
          const rVal = parseInt(other.getAttribute("data-rating"), 10) || 0;
          const active = rVal === val;
          other.classList.toggle("is-selected", active);
          other.setAttribute("aria-checked", active ? "true" : "false");
        });
      }

      if (fbImproveWrap) {
        if (val > 0 && val <= 3) {
          fbImproveWrap.removeAttribute("hidden");
        } else {
          fbImproveWrap.setAttribute("hidden", "true");
          fbState.couldImprove.clear();
          clearInputError("fb-improve");
          if (fbImproveGroup) {
            fbImproveGroup.querySelectorAll(".fb-chip").forEach((c) => {
              c.classList.remove("is-selected");
              c.setAttribute("aria-pressed", "false");
            });
          }
          resetOtherField(fbImproveOtherWrap, fbImproveOtherInput, fbImproveOtherCount);
        }
      }
      clearInputError("fb-rating");
      updateFeedbackButtonState(false);
    };

    if (fbPeanutMeter) {
      fbPeanutMeter.querySelectorAll(".fb-peanut-pod").forEach((pod) => {
        pod.addEventListener("click", () => {
          const val = parseInt(pod.getAttribute("data-rating"), 10) || 0;
          if (val >= 1 && val <= 5) selectRating(val, true);
        });
      });
    }

    if (fbRatingGroup) {
      fbRatingGroup.querySelectorAll(".fb-choice-row").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = parseInt(btn.getAttribute("data-rating"), 10) || 0;
          if (val >= 1 && val <= 5) selectRating(val, true);
        });
      });
    }

    const bindChipGroup = (groupEl, targetSet, errorKey, otherWrap, otherInput, otherCount) => {
      if (!groupEl) return;
      groupEl.querySelectorAll(".fb-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          const val = chip.getAttribute("data-value") || "";
          if (!val) return;
          const willSelect = !targetSet.has(val);
          if (willSelect) {
            targetSet.add(val);
            chip.classList.add("is-selected");
            chip.setAttribute("aria-pressed", "true");
          } else {
            targetSet.delete(val);
            chip.classList.remove("is-selected");
            chip.setAttribute("aria-pressed", "false");
          }
          if (val === "Other" && otherWrap) {
            if (willSelect) {
              otherWrap.removeAttribute("hidden");
              if (otherInput) otherInput.focus();
            } else {
              resetOtherField(otherWrap, otherInput, otherCount);
            }
          }
          if (errorKey) clearInputError(errorKey);
          updateFeedbackButtonState(false);
        });
      });
      if (otherInput) {
        otherInput.addEventListener("input", () => {
          if (otherCount) otherCount.textContent = `${otherInput.value.length} / 150`;
          if (errorKey) clearInputError(errorKey);
          updateFeedbackButtonState(false);
        });
      }
    };
    bindChipGroup(fbWellGroup, fbState.workedWell, "fb-well", fbWellOtherWrap, fbWellOtherInput, fbWellOtherCount);
    bindChipGroup(fbImproveGroup, fbState.couldImprove, "fb-improve", fbImproveOtherWrap, fbImproveOtherInput, fbImproveOtherCount);

    if (fbFutureGroup) {
      fbFutureGroup.querySelectorAll(".fb-scale-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = parseInt(btn.getAttribute("data-scale"), 10) || 0;
          fbState.future = val;
          fbFutureGroup.querySelectorAll(".fb-scale-btn").forEach((other) => {
            const sVal = parseInt(other.getAttribute("data-scale"), 10) || 0;
            const active = sVal === val;
            other.classList.toggle("is-selected", active);
            other.classList.toggle("is-filled-bag", sVal <= val);
            other.setAttribute("aria-checked", active ? "true" : "false");
          });
          if (fbBagStatus) {
            fbBagStatus.textContent = `${val} / 5`;
          }
          clearInputError("fb-future");
          updateFeedbackButtonState(false);
        });
      });
    }

    if (fbNoteInput && fbNoteCount) {
      fbNoteInput.addEventListener("input", () => {
        fbNoteCount.textContent = `${fbNoteInput.value.length} / 150`;
      });
    }

    if (feedbackView) {
      feedbackView.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert(alertEl);

        if (!pendingCertRecord || !pendingCertRecord.usn) {
          showAlert(alertEl, "error", "Session expired. Please verify your USN again.");
          setPortalStage("lookup");
          return;
        }

        let hasErr = false;
        if (fbState.rating < 1 || fbState.rating > 5) {
          showInputError("fb-rating", "Please select an overall experience rating (1–5).");
          hasErr = true;
        }
        if (fbState.workedWell.size === 0) {
          showInputError("fb-well", "Please choose at least one aspect that worked well.");
          hasErr = true;
        } else if (!isOtherValid(fbState.workedWell, fbWellOtherInput)) {
          showInputError("fb-well", "Please enter a brief comment for 'Other'.");
          hasErr = true;
        }
        if (fbState.rating > 0 && fbState.rating <= 3) {
          if (fbState.couldImprove.size === 0) {
            showInputError("fb-improve", "Required for ratings 3 or below: please select at least one area to improve.");
            hasErr = true;
          } else if (!isOtherValid(fbState.couldImprove, fbImproveOtherInput)) {
            showInputError("fb-improve", "Please enter a brief comment for 'Other'.");
            hasErr = true;
          }
        }
        if (fbState.future < 1 || fbState.future > 5) {
          showInputError("fb-future", "Please select a 1–5 rating.");
          hasErr = true;
        }
        if (hasErr) {
          showAlert(alertEl, "error", "Please complete the highlighted required reflection items before unlocking your certificate.");
          return;
        }

        const noteVal = fbNoteInput ? fbNoteInput.value.trim().slice(0, 150) : "";
        const payload = {
          action: "submit_feedback",
          usn: pendingCertRecord.usn,
          overallRating: fbState.rating,
          ratingLabel: fbState.ratingLabel,
          workedWell: buildSelectedChipValues(fbState.workedWell, fbWellOtherInput),
          couldImprove: fbState.rating <= 3 ? buildSelectedChipValues(fbState.couldImprove, fbImproveOtherInput) : [],
          futureLikelihood: fbState.future,
          optionalNote: noteVal
        };

        setButtonLoading(fbSubmitBtn, true, "Unlocking certificate...");
        try {
          const fbRes = await sendToBackend(payload, {
            maxRetries: 2,
            onRetry: (attempt) => {
              if (attempt >= 2) updateButtonLoadingLabel(fbSubmitBtn, "Unlocking...");
            }
          });
          if (fbRes && fbRes.status === "success") {
            markLocalFeedbackSubmitted(pendingCertRecord.usn);
            trackEvent("Feedback_Submitted", { rating: fbState.rating, future: fbState.future });
            await revealCertificateResult(pendingCertList[0] || pendingCertRecord, true, 0, pendingCertList);
            return;
          }
          if (fbRes && fbRes.code === "UNVERIFIED") {
            showAlert(alertEl, "error", fbRes.message || "Feedback can only be submitted for verified participants or volunteers.");
            updateFeedbackButtonState(true);
            return;
          }
          // Transient backend burst/lock contention: queue reflection quietly & unlock already-verified certificate immediately
          queuePendingFeedback(payload);
          markLocalFeedbackSubmitted(pendingCertRecord.usn);
          setTimeout(flushPendingFeedbackQueue, 4000);
          trackEvent("Feedback_Queued_Unlocked", { rating: fbState.rating, future: fbState.future });
          await revealCertificateResult(pendingCertList[0] || pendingCertRecord, true, 0, pendingCertList);
        } catch (err) {
          queuePendingFeedback(payload);
          markLocalFeedbackSubmitted(pendingCertRecord.usn);
          setTimeout(flushPendingFeedbackQueue, 4000);
          trackEvent("Feedback_Queued_Unlocked", { rating: fbState.rating, future: fbState.future });
          await revealCertificateResult(pendingCertList[0] || pendingCertRecord, true, 0, pendingCertList);
        } finally {
          setButtonLoading(fbSubmitBtn, false);
          updateFeedbackButtonState(Boolean(alertEl && !alertEl.hasAttribute("hidden")));
        }
      });
    }

    if (!formLookup) return;

    formLookup.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideAlert(alertEl);
      clearAllErrors(formLookup);

      const rawUsn = usnInput ? usnInput.value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "") : "";
      if (usnInput && rawUsn) usnInput.value = rawUsn;
      const usn = rawUsn.replace(/[^A-Z0-9]/g, "");

      if (!usn || !isValidUSN(usn)) {
        showInputError("cert-usn", "Please enter a valid USN (e.g. 1IB25CS205 or 1RN26CS000-T).");
        return;
      }

      setButtonLoading(fetchBtn, true, "Verifying USN...");
      try {
        const res = await sendToBackend(
          { action: "get_certificate", usn },
          {
            maxRetries: 4,
            onRetry: (attempt) => {
              if (attempt >= 2) updateButtonLoadingLabel(fetchBtn, `Verifying (${attempt}/4)...`);
            }
          }
        );

        if (!res || res.status !== "success" || !res.certificate) {
          const errCode = (res && res.code) || "";
          if (errCode === "SERVER_BUSY" || errCode === "DRIVE_BUSY" || errCode === "NOT_RELEASED" || !res) {
            showAlert(alertEl, "error", (res && res.message) || "High traffic right now. Please tap Continue again in a moment.");
            return;
          }
          resetAppealView({
            usn,
            fullName: "",
            code: errCode || "UNAVAILABLE",
            reason: (res && res.message) || "Certificate is unavailable for this USN."
          });
          setPortalStage("ineligible");
          return;
        }

        const rawList = Array.isArray(res.certificates) && res.certificates.length
          ? res.certificates
          : [res.certificate];
        const typedTempSuffix = /-?T$/i.test(rawUsn) && usn.length >= 11;
        const certList = rawList.map((item) => {
          if (!item || !item.usn) return item;
          const sheetUsn = String(item.usn).trim().toUpperCase();
          const cleanSheet = sheetUsn.replace(/[^A-Z0-9]/g, "");
          let finalDisplayUsn = sheetUsn;
          if (!typedTempSuffix && cleanSheet.length >= 11 && cleanSheet.endsWith("T")) {
            finalDisplayUsn = sheetUsn.replace(/[-]?T$/i, "");
          } else if (typedTempSuffix && cleanSheet.length === 10) {
            finalDisplayUsn = /-T$/i.test(rawUsn) ? `${cleanSheet}-T` : `${cleanSheet}T`;
          }
          return Object.assign({}, item, { usn: finalDisplayUsn });
        });
        const cert = certList[0];
        pendingCertRecord = cert;
        pendingCertList = certList;
        preloadCertTemplateForRecord(certList);

        // If feedback has already been recorded for this USN (server or local queue), unlock directly
        if (res.feedbackSubmitted === true || hasLocalFeedbackSubmitted(usn)) {
          await revealCertificateResult(cert, false, 0, certList);
          return;
        }

        // Otherwise show mandatory quick reflection step before unlocking certificate download
        resetFeedbackForm();
        if (fbVerifiedBadge) {
          fbVerifiedBadge.textContent = `Reflecting as ${formatCertDisplayName(cert.fullName || cert.usn)} • ${cert.usn}`;
        }
        setPortalStage("feedback");
      } catch (err) {
        showAlert(alertEl, "error", "High traffic right now. Please tap Continue again.");
      } finally {
        setButtonLoading(fetchBtn, false);
      }
    });

    if (appealTextInput && appealCount) {
      appealTextInput.addEventListener("input", () => {
        appealCount.textContent = `${appealTextInput.value.length} / 350`;
        clearInputError("cert-appeal-text");
      });
    }

    if (ineligibleBackBtn) {
      ineligibleBackBtn.addEventListener("click", () => {
        hideAlert(alertEl);
        setPortalStage("lookup");
        if (usnInput) usnInput.focus();
      });
    }

    if (appealForm) {
      appealForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAlert(alertEl);
        clearInputError("cert-appeal-text");

        if (!pendingIneligibleContext || !pendingIneligibleContext.usn) {
          setPortalStage("lookup");
          return;
        }

        const msg = appealTextInput ? appealTextInput.value.trim() : "";
        if (!msg || msg.length < 5) {
          showInputError("cert-appeal-text", "Please share a brief explanation (at least 5 characters) before submitting an appeal.");
          return;
        }

        setButtonLoading(submitAppealBtn, true, "Submitting appeal...");
        try {
          const apRes = await sendToBackend(
            {
              action: "submit_appeal",
              usn: pendingIneligibleContext.usn,
              fullName: pendingIneligibleContext.fullName || "",
              lookupStatus: pendingIneligibleContext.code || "UNAVAILABLE",
              lookupReason: pendingIneligibleContext.reason || "",
              appealMessage: msg
            },
            {
              maxRetries: 3,
              onRetry: (attempt) => updateButtonLoadingLabel(submitAppealBtn, `High traffic — retrying (${attempt}/3)...`)
            }
          );

          if (!apRes || apRes.status !== "success") {
            showAlert(alertEl, "error", (apRes && apRes.message) || "Could not submit your appeal right now. Please tap Appeal to try again.");
            return;
          }

          if (appealTextInput) appealTextInput.disabled = true;
          if (submitAppealBtn) submitAppealBtn.setAttribute("hidden", "true");
          if (appealSuccessBanner) {
            appealSuccessBanner.textContent = apRes.message || "Appeal recorded for review. Official updates will be sent via your college email-id.";
            appealSuccessBanner.removeAttribute("hidden");
          }
          trackEvent("Certificate_Appeal_Submitted", { code: pendingIneligibleContext.code });
        } catch (err) {
          showAlert(alertEl, "error", "High traffic right now. Your text is preserved — please tap Appeal again.");
        } finally {
          setButtonLoading(submitAppealBtn, false);
        }
      });
    }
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

      const showDelayMs = triggerPeanut ? 220 : 0;
      setTimeout(() => {
        if (triggerPeanut) triggerPeanut.classList.remove("is-vibrating");
        overlay.removeAttribute("hidden");
        document.body.style.overflow = "hidden";
        if (analyticsEvent) trackEvent(analyticsEvent);
      }, showDelayMs);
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
  function isLiveBackendConfigured() {
    return Boolean(CONFIG.APPS_SCRIPT_URL && CONFIG.APPS_SCRIPT_URL.startsWith("https://script.google.com/"));
  }

  async function postJsonWithTimeout(payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONFIG.BACKEND_TIMEOUT_MS || 35000);

    try {
      const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (!response.ok) {
        const err = new Error(`Server returned HTTP ${response.status}`);
        err.transient = response.status === 429 || response.status >= 500;
        throw err;
      }
      const rawText = await response.text();
      try {
        return JSON.parse(rawText);
      } catch (parseErr) {
        // Google returns HTML page instead of JSON on 429/concurrency burst
        const err = new Error("Server returned a busy non-JSON response.");
        err.transient = true;
        throw err;
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        err.transient = true;
      } else if (err && err.transient === undefined) {
        err.transient = true;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendToBackend(payload, options) {
    if (isLiveBackendConfigured()) {
      const maxRetries = (options && typeof options.maxRetries === "number") ? options.maxRetries : 0;
      const onRetry = options && typeof options.onRetry === "function" ? options.onRetry : null;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const result = await postJsonWithTimeout(payload);
          const isBusyCode = result && (result.code === "SERVER_BUSY" || result.code === "DRIVE_BUSY");
          if (isBusyCode && attempt < maxRetries) {
            if (onRetry) onRetry(attempt + 1);
            await new Promise(r => setTimeout(r, 550 + attempt * 500 + Math.random() * 500));
            continue;
          }
          return result;
        } catch (err) {
          if (err && err.transient && attempt < maxRetries) {
            if (onRetry) onRetry(attempt + 1);
            await new Promise(r => setTimeout(r, 550 + attempt * 500 + Math.random() * 500));
            continue;
          }
          throw err;
        }
      }
    }

    // Instant offline/fallback simulation mode
    console.info("Simulating backend response for demo/testing.", payload);
    await new Promise(resolve => setTimeout(resolve, 600));

    if (payload.action === "get_leaderboard") {
      return {
        status: "success",
        minBags: 30,
        entries: leaderboardEntries,
        totalChampions: leaderboardEntries.length
      };
    }

    if (payload.action === "check_registration") {
      return {
        status: "success",
        registered: getStoredUSNs(CONFIG.STORAGE_KEYS.REGISTERED_USNS).includes(payload.usn),
        usn: payload.usn
      };
    }

    if (payload.action === "get_certificate") {
      return {
        status: "success",
        feedbackSubmitted: false,
        certificate: {
          fullName: payload.fullName || "RNSIT Verified Participant",
          usn: payload.usn,
          branch: "CSE",
          verifiedBags: 24,
          rank: 0,
          tier: "Sustainability Champion",
          token: "KP26-DEMO-7F3A-91C4",
          issuedAt: new Date().toISOString()
        }
      };
    }

    if (payload.action === "submit_feedback") {
      return {
        status: "success",
        duplicate: false,
        message: "Thank you for being part of it."
      };
    }

    if (payload.action === "verify_certificate") {
      return {
        status: "success",
        valid: String(payload.token || "").toUpperCase() === "KP26-DEMO-7F3A-91C4",
        certificate: {
          fullName: "RNSIT Verified Participant",
          branch: "CSE",
          verifiedBags: 24,
          rank: 0,
          tier: "Sustainability Champion",
          token: "KP26-DEMO-7F3A-91C4",
          issuedAt: new Date().toISOString()
        }
      };
    }

    return {
      status: "success",
      message: payload.action === "register" ? "Registration recorded successfully!" : "Bags verified and recorded!",
      fileUrl: payload.action === "submit_bags" ? "https://drive.google.com/file/d/mock-preview-id/view" : null
    };
  }

  // --- 4. HELPERS ---
  function isValidUSN(usn) {
    const clean = String(usn || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const usnRegex = /^[1-4][A-Z0-9]{2}[0-9]{2}[A-Z]{2}[0-9]{3}[A-Z0-9]{0,2}$/i;
    return usnRegex.test(clean) || (clean.length >= 10 && clean.length <= 13);
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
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

  function showStructuredSuccessAlert(alertEl, highlightText, quoteText) {
    if (!alertEl) return;
    alertEl.className = "form-status-alert alert-success";
    alertEl.textContent = "";

    const highlightSpan = document.createElement("span");
    highlightSpan.className = "alert-highlight-line";
    highlightSpan.textContent = highlightText;

    const quoteSpan = document.createElement("span");
    quoteSpan.className = "alert-quote-line";
    quoteSpan.textContent = quoteText;

    alertEl.appendChild(highlightSpan);
    alertEl.appendChild(quoteSpan);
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

  function updateButtonLoadingLabel(btn, text) {
    if (!btn) return;
    const label = btn.querySelector(".btn-label");
    if (label && text) label.textContent = text;
  }

  function removeStoredUSN(key, usn) {
    try {
      const list = getStoredUSNs(key).filter(item => item !== usn);
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) { /* ignore */ }
  }

  function getLocalDateKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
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
