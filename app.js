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
    CERTIFICATES_RELEASED: false,
    MAX_FILE_SIZE_MB: 15,
    IMAGE_MAX_DIM: 1280,
    IMAGE_JPEG_QUALITY: 0.84,
    BACKEND_TIMEOUT_MS: 35000,
    STORAGE_KEYS: {
      REGISTERED_USNS: "rnsit_munsoc_parishe_reg_usns",
      SUBMITTED_USNS: "rnsit_munsoc_parishe_sub_usns"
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

    initRegistration();
    initPhotoBooth();
    initGuidelinesModal();
    initLeaderboard();
    initCertificatePortal();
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

    if (usnInput) {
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
      if (regUsnLocked) return;
      await handleRegistrationSubmit();
    });

    // Track CTA button & WhatsApp contact clicks via Vercel Web Analytics
    document.querySelectorAll(".btn-register, .nav-link-cta").forEach(btn => {
      btn.addEventListener("click", () => {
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
      openCertificatePortal();
      return;
    }

    // If participant scans venue QR code (e.g. ?action=submit or #submit)
    if (action === "submit" || hash === "#submit" || hash === "#booth") {
      openBoothModal();
    }
  }

  function initPhotoBooth() {
    const heroSubmitBtn = document.getElementById("btn-hero-submit-bags");
    const navSubmitBtn = document.getElementById("btn-nav-submit-bags");

    if (heroSubmitBtn) heroSubmitBtn.addEventListener("click", openBoothModal);
    if (navSubmitBtn) navSubmitBtn.addEventListener("click", openBoothModal);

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
    if (!boothOverlay) return;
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
      ribbonText: "TOP 5 LEADERBOARD WINNER",
      headline: "Certificate of Excellence",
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
      ribbonText: "SUSTAINABILITY CHAMPION",
      headline: "Certificate of Distinction",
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
      ribbonText: "OFFICIAL PARTICIPATION",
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
    }
  };

  let currentCertDataUrl = "";
  let currentCertFileName = "";
  let currentCertVerifyUrl = "";
  let currentCertData = null;
  const certLogoCache = {};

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

  function buildShareMessages(cert, verifyUrl) {
    const name = formatCertDisplayName(cert.fullName || cert.usn);
    const bags = parseInt(cert.verifiedBags, 10) || 0;
    const rank = parseInt(cert.rank, 10) || 0;
    const { name: tierName } = resolveClientCertTheme(cert);
    const branchText = cert.branch ? ` (${cert.branch})` : "";

    const tierHighlight = tierName === "Top 5 Winner" && rank > 0
      ? `Honored to achieve Top 5 Winner (Rank #${rank}) in the Plastic-Free Kadalekayi Parishe 2026 Sustainability Drive hosted by RNSIT MUN Society at RNS Institute of Technology-India!`
      : tierName === "Sustainability Champion"
        ? `Proud to earn the Sustainability Champion distinction in the Plastic-Free Kadalekayi Parishe 2026 Sustainability Drive hosted by RNSIT MUN Society at RNS Institute of Technology-India!`
        : `Glad to contribute to the Plastic-Free Kadalekayi Parishe 2026 Sustainability Drive hosted by RNSIT MUN Society at RNS Institute of Technology-India!`;

    const linkedInText = [
      tierHighlight,
      "",
      `I handcrafted and verified ${bags} handmade newspaper bags${branchText} to help replace single-use plastic across Bengaluru's Kadalekayi Parishe 2026 (aligned with AICTE Activity Points).`,
      "",
      `Recognition Tier: ${tierName}`,
      "",
      "#PlasticFreeKadalekayiParishe #RNSITMUNSociety #RNSIT #ZeroWaste #Sustainability #AICTE"
    ].join("\n");

    const whatsAppText = [
      `Just received my official *RNSIT MUN Society* certificate for *Plastic-Free Kadalekayi Parishe 2026* at *RNS Institute of Technology-India*!`,
      ``,
      `Name: ${name}`,
      `Tier: ${tierName}${rank >= 1 && rank <= 5 ? ` (Rank #${rank})` : ""} | Verified Bags: ${bags}`
    ].join("\n");

    const certUrlName = `Plastic-Free Kadalekayi Parishe 2026 — ${tierName}`;
    const linkedInProfileUrl = "https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME"
      + `&name=${encodeURIComponent(certUrlName)}`
      + `&organizationName=${encodeURIComponent("RNSIT MUN Society")}`
      + `&issueYear=2026&issueMonth=12`
      + `&certId=${encodeURIComponent(cert.token || "")}`
      + `&certUrl=${encodeURIComponent(verifyUrl || "")}`;

    return { linkedInText, whatsAppText, linkedInProfileUrl };
  }

  function drawImageContain(ctx, img, boxX, boxY, boxW, boxH, alignX) {
    if (!img) return;
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = Math.min(boxW / natW, boxH / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const dx = alignX === "right"
      ? boxX + boxW - drawW
      : alignX === "center"
        ? boxX + (boxW - drawW) / 2
        : boxX;
    const dy = boxY + (boxH - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  function loadCertAssetSafe(src) {
    if (certLogoCache[src] !== undefined) {
      return Promise.resolve(certLogoCache[src]);
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        certLogoCache[src] = img;
        resolve(img);
      };
      img.onerror = () => {
        certLogoCache[src] = null;
        resolve(null);
      };
      img.src = src;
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

  function formatCertIssueDate(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date();
    if (isNaN(d.getTime())) return "December 2026";
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }

  function resolveClientCertTheme(cert) {
    const rank = parseInt(cert.rank, 10) || 0;
    const bags = parseInt(cert.verifiedBags, 10) || 0;
    const rawTier = String(cert.tier || "").trim().toLowerCase();

    if ((rank >= 1 && rank <= 5 && bags >= 30) || rawTier.indexOf("top 5") !== -1 || rawTier === "winner") {
      return { name: "Top 5 Winner", theme: CERT_THEMES["Top 5 Winner"] };
    }
    if (bags >= (CONFIG.CHAMPION_MIN_BAGS || 20) || rawTier.indexOf("champion") !== -1) {
      return { name: "Sustainability Champion", theme: CERT_THEMES["Sustainability Champion"] };
    }
    return { name: "Participant", theme: CERT_THEMES["Participant"] };
  }

  async function renderCertificateCanvas(cert) {
    const W = 1600;
    const H = 1130;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const { name: tierName, theme } = resolveClientCertTheme(cert);
    const verifiedBags = parseInt(cert.verifiedBags, 10) || 0;
    const rank = parseInt(cert.rank, 10) || 0;
    const verifyUrl = buildCertVerifyUrl(cert.token);
    const issueLabel = formatCertIssueDate(cert.issuedAt);
    const recipientName = formatCertDisplayName(cert.fullName || cert.usn || "Participant");

    // 1. Warm heritage parchment background & subtle radial glow
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, "#FDF9F1");
    bgGrad.addColorStop(0.55, theme.bgPrimary);
    bgGrad.addColorStop(1, "#F3E9D8");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const radial = ctx.createRadialGradient(W / 2, H * 0.45, 90, W / 2, H * 0.45, 760);
    radial.addColorStop(0, theme.bgGlow);
    radial.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    // Faint central watermark crest
    ctx.save();
    ctx.globalAlpha = 0.035;
    ctx.strokeStyle = theme.titleColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.49, 250, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.49, 224, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = theme.titleColor;
    ctx.textAlign = "center";
    ctx.font = '800 54px Georgia, "Playfair Display", serif';
    ctx.fillText("RNSIT MUNSOC", W / 2, H * 0.50);
    ctx.restore();

    // 2. Ornamental double borders + corner medallions
    ctx.strokeStyle = theme.outerBorder;
    ctx.lineWidth = 10;
    ctx.strokeRect(32, 32, W - 64, H - 64);
    ctx.strokeStyle = theme.innerBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(50, 50, W - 100, H - 100);

    const cornerCoords = [
      [50, 50, 1, 1],
      [W - 50, 50, -1, 1],
      [50, H - 50, 1, -1],
      [W - 50, H - 50, -1, -1]
    ];
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 4;
    cornerCoords.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 8, cy + dy * 46);
      ctx.lineTo(cx + dx * 8, cy + dy * 8);
      ctx.lineTo(cx + dx * 46, cy + dy * 8);
      ctx.stroke();
      ctx.fillStyle = theme.accentColor;
      ctx.fillRect(cx + dx * 14 - 3, cy + dy * 14 - 3, 6, 6);
    });

    // 3. Aspect-ratio-preserved header logos & centered institution masthead
    const [societyLogo, eventLogo] = await Promise.all([
      loadCertAssetSafe("assets/society logo.png"),
      loadCertAssetSafe("assets/event logo.png")
    ]);

    // Left wide wordmark logo (5.23:1) & right badge logo (1.34:1) rendered without distortion
    drawImageContain(ctx, societyLogo, 84, 72, 240, 68, "left");
    drawImageContain(ctx, eventLogo, W - 84 - 138, 66, 138, 90, "right");

    ctx.textAlign = "center";
    ctx.fillStyle = "#5C4A38";
    ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText("RNS INSTITUTE OF TECHNOLOGY, BENGALURU  •  ZERO WASTE COLLECTIVE", W / 2, 108, W - 640);

    ctx.fillStyle = theme.titleColor;
    ctx.font = '700 30px Georgia, "Playfair Display", serif';
    ctx.fillText("Plastic-Free Kadalekayi Parishe 2026", W / 2, 150, W - 640);

    // 4. Tier Ribbon & Main Certificate Title
    const ribbonLabel = tierName === "Top 5 Winner" && rank > 0
      ? `TOP 5 LEADERBOARD WINNER  •  RANK #${rank}`
      : theme.ribbonText;
    ctx.font = '800 17px "Plus Jakarta Sans", Arial, sans-serif';
    const pillW = Math.min(620, Math.max(380, ctx.measureText(ribbonLabel).width + 88));
    const pillH = 40;
    ctx.fillStyle = theme.sealBg;
    drawRoundedRect(ctx, (W - pillW) / 2, 198, pillW, pillH, 20);
    ctx.fill();
    ctx.strokeStyle = theme.sealRing;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, (W - pillW) / 2, 198, pillW, pillH, 20);
    ctx.stroke();

    ctx.fillStyle = theme.sealText;
    ctx.fillText(ribbonLabel, W / 2, 224);

    ctx.fillStyle = theme.titleColor;
    ctx.font = '700 68px Georgia, "Playfair Display", serif';
    ctx.fillText(theme.headline, W / 2, 314);

    ctx.fillStyle = theme.accentColor;
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(theme.subHeadline, W / 2, 352);

    // Ornamental divider with centered diamond
    ctx.strokeStyle = theme.innerBorder;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W * 0.24, 380);
    ctx.lineTo(W / 2 - 18, 380);
    ctx.moveTo(W / 2 + 18, 380);
    ctx.lineTo(W * 0.76, 380);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(W / 2, 380);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = theme.accentColor;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();

    // 5. Recipient Block
    ctx.fillStyle = "#5C4A38";
    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText("THIS OFFICIAL CREDENTIAL IS PROUDLY PRESENTED TO", W / 2, 432);

    let nameFontSize = 62;
    ctx.font = `700 ${nameFontSize}px Georgia, "Playfair Display", serif`;
    while (ctx.measureText(recipientName).width > W - 280 && nameFontSize > 34) {
      nameFontSize -= 2;
      ctx.font = `700 ${nameFontSize}px Georgia, "Playfair Display", serif`;
    }
    ctx.fillStyle = "#1B1712";
    ctx.fillText(recipientName, W / 2, 512);

    // Gold flourish rule beneath recipient name
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(W * 0.21, 535);
    ctx.lineTo(W * 0.79, 535);
    ctx.stroke();

    // USN + Branch + Drive Pill (omits USN in public ?verify= photo view for privacy)
    const metaLabel = cert.usn
      ? `USN: ${cert.usn}   •   BRANCH: ${cert.branch || "RNSIT"}   •   ZERO WASTE COLLECTIVE`
      : `BRANCH: ${cert.branch || "RNSIT"}   •   VERIFIED CREDENTIAL   •   ZERO WASTE COLLECTIVE`;
    ctx.font = '700 19px "Plus Jakarta Sans", Arial, sans-serif';
    const metaW = Math.min(1220, Math.max(540, ctx.measureText(metaLabel).width + 84));
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    drawRoundedRect(ctx, (W - metaW) / 2, 558, metaW, 46, 6);
    ctx.fill();
    ctx.strokeStyle = theme.innerBorder;
    ctx.lineWidth = 1.4;
    drawRoundedRect(ctx, (W - metaW) / 2, 558, metaW, 46, 6);
    ctx.stroke();

    ctx.fillStyle = "#2B2219";
    ctx.fillText(metaLabel, W / 2, 588);

    // 6. Verified Contribution Statement
    const tierNarrative = tierName === "Top 5 Winner"
      ? `for securing Rank #${rank || "-"} overall on the RNSIT Sustainability Leaderboard by handcrafting and verifying ${verifiedBags} newspaper bags, replacing single-use plastic across Bengaluru's Kadalekayi Parishe 2026 (AICTE Activity Points aligned).`
      : tierName === "Sustainability Champion"
        ? `for earning the Sustainability Champion distinction by handcrafting and verifying ${verifiedBags} sturdy newspaper bags (20+ milestone), advancing plastic-free street vending at Kadalekayi Parishe 2026 (AICTE Activity Points aligned).`
        : `for contributing ${verifiedBags} desk-verified handmade newspaper bags toward the Plastic-Free Kadalekayi Parishe 2026 sustainability drive hosted by RNSIT MUNSoc (AICTE Activity 10 & 15 aligned).`;

    ctx.fillStyle = "#3A3128";
    ctx.font = '400 23px "Plus Jakarta Sans", Arial, sans-serif';
    const bodyLines = wrapCanvasText(ctx, tierNarrative, W - 340, 4);
    let bodyY = 654;
    bodyLines.forEach((line) => {
      ctx.fillText(line, W / 2, bodyY);
      bodyY += 35;
    });

    // 7. Editorial Metrics Plinth, Multi-Ring Seal & Authorized Signatory
    const statBoxY = 794;
    const colW = 390;
    const leftCenterX = 112 + colW / 2;
    const rightCenterX = W - 112 - colW / 2;

    // Subtle open editorial plinth lines (top gold hairline + bottom green hairline)
    const drawPlinthRules = (cx) => {
      ctx.strokeStyle = theme.accentColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 145, statBoxY + 6);
      ctx.lineTo(cx + 145, statBoxY + 6);
      ctx.moveTo(cx - 145, statBoxY + 102);
      ctx.lineTo(cx + 145, statBoxY + 102);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    drawPlinthRules(leftCenterX);
    ctx.textAlign = "center";
    ctx.fillStyle = theme.accentColor;
    ctx.font = '800 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText("VERIFIED ECO-CONTRIBUTION", leftCenterX, statBoxY + 28);
    ctx.fillStyle = theme.titleColor;
    ctx.font = '700 36px Georgia, "Playfair Display", serif';
    ctx.fillText(`${verifiedBags} BAGS`, leftCenterX, statBoxY + 68);
    ctx.fillStyle = "#5C4A38";
    ctx.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
    const statSub = tierName === "Top 5 Winner" && rank > 0
      ? `Overall Leaderboard Rank #${rank}`
      : tierName === "Sustainability Champion"
        ? "20+ Bags Sustainability Milestone"
        : "AICTE Activity 10 & 15 Verified";
    ctx.fillText(statSub, leftCenterX, statBoxY + 90);

    // Center Multi-Ring Seal
    const sealX = W / 2;
    const sealY = 850;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 68, 0, Math.PI * 2);
    ctx.fillStyle = theme.sealBg;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = theme.sealRing;
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(sealX, sealY, 57, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.sealRing;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = theme.sealText;
    ctx.font = '800 12px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText("RNSIT MUN SOCIETY", sealX, sealY - 22);
    ctx.font = '700 22px Georgia, "Playfair Display", serif';
    ctx.fillText(tierName === "Top 5 Winner" && rank > 0 ? `#${rank}` : tierName === "Sustainability Champion" ? "20+" : "KP26", sealX, sealY + 9);
    ctx.font = '700 11px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText("AUTHENTICATED", sealX, sealY + 32);

    // Right Open Editorial Signatory Block
    drawPlinthRules(rightCenterX);
    ctx.fillStyle = theme.titleColor;
    ctx.font = 'italic 700 25px Georgia, "Playfair Display", serif';
    ctx.fillText("RNSIT MUN Society", rightCenterX, statBoxY + 40);

    ctx.strokeStyle = "#6F5943";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(rightCenterX - 135, statBoxY + 54);
    ctx.lineTo(rightCenterX + 135, statBoxY + 54);
    ctx.stroke();

    ctx.fillStyle = "#2E261E";
    ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText("Organizing Committee & Faculty Desk", rightCenterX, statBoxY + 75);
    ctx.fillStyle = "#5C4A38";
    ctx.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Issued ${issueLabel}  •  Bengaluru`, rightCenterX, statBoxY + 94);

    // 8. Tamper-Evident Footer Verification Strip (Zero USN in Verify URL)
    ctx.fillStyle = theme.sealBg;
    ctx.fillRect(58, H - 118, W - 116, 54);

    ctx.textAlign = "left";
    ctx.fillStyle = theme.sealText;
    ctx.font = '700 16px monospace';
    ctx.fillText(`TOKEN: ${cert.token || "UNVERIFIED"}`, 86, H - 85);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
    const compactVerifyUrl = verifyUrl.replace(/^https?:\/\//, "");
    ctx.fillText(`Verify: ${compactVerifyUrl}`, W - 86, H - 85, W - 560);

    return canvas.toDataURL("image/png");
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
    const resultView = document.getElementById("cert-result-view");
    const alertEl = document.getElementById("cert-alert");
    if (!portalOverlay) return;
    portalOverlay.setAttribute("hidden", "true");
    document.body.style.overflow = "";
    hideAlert(alertEl);
    if (resultView) resultView.setAttribute("hidden", "true");
    if (formLookup) formLookup.removeAttribute("hidden");
  }

  async function openVerifyCertificateModal(token) {
    const verifyOverlay = document.getElementById("cert-verify-overlay");
    const verifyBody = document.getElementById("cert-verify-body");
    if (!verifyOverlay || !verifyBody) return;

    verifyOverlay.removeAttribute("hidden");
    document.body.style.overflow = "hidden";
    verifyBody.innerHTML = '<div class="lb-empty-state"><p>Verifying credential token and rendering certificate...</p></div>';

    try {
      const res = await sendToBackend({ action: "verify_certificate", token }, { maxRetries: 1 });
      verifyBody.textContent = "";

      const card = document.createElement("div");
      if (res && res.status === "success" && res.valid && res.certificate) {
        const cert = res.certificate;
        const { name: tierName, theme } = resolveClientCertTheme(cert);
        const certDataUrl = await renderCertificateCanvas(cert);

        card.className = "cert-verify-card";

        const headerRow = document.createElement("div");
        headerRow.className = "cert-verify-header-row";

        const heading = document.createElement("h4");
        heading.className = "cert-verify-heading";
        heading.textContent = "Verified Authentic Certificate";

        const tierBadge = document.createElement("span");
        tierBadge.className = `cert-tier-pill ${theme.badgeClass}`.trim();
        tierBadge.textContent = tierName === "Top 5 Winner" && cert.rank
          ? `Top 5 Winner • Rank #${cert.rank}`
          : tierName;

        headerRow.appendChild(heading);
        headerRow.appendChild(tierBadge);

        const frame = document.createElement("div");
        frame.className = "cert-canvas-frame";
        const img = document.createElement("img");
        img.src = certDataUrl;
        img.alt = `${formatCertDisplayName(cert.fullName)} — Verified RNSIT MUN Society Certificate`;
        img.className = "cert-preview-img";
        frame.appendChild(img);

        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "btn-submit cert-dl-btn";
        dlBtn.textContent = "Download Verified Certificate (PNG)";
        dlBtn.addEventListener("click", () => {
          const link = document.createElement("a");
          link.href = certDataUrl;
          link.download = `RNSIT_MUNSoc_Verified_${cert.token || "Certificate"}.png`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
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
    const nameInput = document.getElementById("cert-name");
    const alertEl = document.getElementById("cert-alert");
    const fetchBtn = document.getElementById("btn-fetch-cert");
    const resultView = document.getElementById("cert-result-view");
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
      const badge = getCertBtn.querySelector(".cert-lock-badge");
      if (badge) badge.textContent = "Available";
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
        usnInput.value = usnInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
        clearInputError("cert-usn");
      });
    }
    if (nameInput) {
      nameInput.addEventListener("input", () => clearInputError("cert-name"));
    }

    if (downloadBtn) {
      downloadBtn.addEventListener("click", () => {
        if (!currentCertDataUrl) return;
        const link = document.createElement("a");
        link.href = currentCertDataUrl;
        link.download = currentCertFileName || "RNSIT_MUNSoc_Certificate.png";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        trackEvent("Certificate_Downloaded");
      });
    }

    if (shareLinkedInBtn) {
      shareLinkedInBtn.addEventListener("click", async () => {
        if (!currentCertData) return;
        const { linkedInText } = buildShareMessages(currentCertData, currentCertVerifyUrl);
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            await navigator.clipboard.writeText(linkedInText);
          }
        } catch (err) { /* ignore clipboard denial */ }
        const shareUrl = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(linkedInText)}`;
        window.open(shareUrl, "_blank", "noopener,noreferrer");
        const labelEl = shareLinkedInBtn.querySelector(".cert-btn-text");
        if (labelEl) {
          labelEl.textContent = "Opened + Copied";
          setTimeout(() => { labelEl.textContent = "Share on LinkedIn"; }, 2200);
        }
        trackEvent("Certificate_Shared_LinkedIn");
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
        const waUrl = `https://wa.me/?text=${encodeURIComponent(whatsAppText)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");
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

    if (!formLookup) return;

    formLookup.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideAlert(alertEl);
      clearAllErrors(formLookup);

      const usn = usnInput ? usnInput.value.trim().toUpperCase() : "";
      const fullName = nameInput ? nameInput.value.trim() : "";

      if (!usn || !isValidUSN(usn)) {
        showInputError("cert-usn", "Please enter a valid 10-character USN.");
        return;
      }

      setButtonLoading(fetchBtn, true, "Generating Certificate...");
      try {
        const res = await sendToBackend(
          { action: "get_certificate", usn, fullName },
          { maxRetries: 1 }
        );

        if (!res || res.status !== "success" || !res.certificate) {
          showAlert(alertEl, "error", (res && res.message) || "Certificate is unavailable for this USN.");
          return;
        }

        const cert = res.certificate;
        currentCertData = cert;
        const { name: tierName, theme } = resolveClientCertTheme(cert);
        currentCertDataUrl = await renderCertificateCanvas(cert);
        currentCertVerifyUrl = buildCertVerifyUrl(cert.token);
        currentCertFileName = `RNSIT_MUNSoc_Certificate_${cert.token || usn}.png`;

        if (previewImg) previewImg.src = currentCertDataUrl;
        if (tierBadge) {
          tierBadge.textContent = tierName === "Top 5 Winner" && cert.rank
            ? `Top 5 Winner • Rank #${cert.rank}`
            : tierName;
          tierBadge.className = `cert-tier-pill ${theme.badgeClass}`.trim();
        }
        if (tokenDisplay) tokenDisplay.textContent = cert.token || "VERIFIED";

        formLookup.setAttribute("hidden", "true");
        if (resultView) resultView.removeAttribute("hidden");
        trackEvent("Certificate_Generated", { tier: tierName, bags: cert.verifiedBags });
      } catch (err) {
        showAlert(alertEl, "error", "Could not connect to certificate service. Please try again.");
      } finally {
        setButtonLoading(fetchBtn, false);
      }
    });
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
            await new Promise(r => setTimeout(r, 1400 + Math.random() * 1800));
            continue;
          }
          return result;
        } catch (err) {
          if (err && err.transient && attempt < maxRetries) {
            if (onRetry) onRetry(attempt + 1);
            await new Promise(r => setTimeout(r, 1400 + Math.random() * 1800));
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
    const usnRegex = /^[1-4][A-Z0-9]{2}[0-9]{2}[A-Z]{2}[0-9]{3}$/i;
    return usnRegex.test(usn) || usn.length === 10;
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
