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
  let usnCheckTimer = null;
  let lastCheckedUsn = "";
  let usnCheckSeq = 0;
  let leaderboardEntries = [];
  let leaderboardHighlightUsns = new Set();
  let leaderboardPollTimer = null;
  let leaderboardFetchInFlight = false;
  let boothPhotoName = "";
  let boothGeotagText = "";
  let camStream = null;
  let camFacingMode = "environment";
  let gpsWatchId = null;
  let reverseGeocodeAcc = Infinity;
  let mapTileState = { img: null, ready: false, fracX: 0.5, fracY: 0.5, key: "" };
  let gpsState = {
    locked: false,
    denied: false,
    lat: null,
    lng: null,
    accuracy: null,
    titleLine: "Bengaluru, Karnataka, India",
    streetLine: "Kadalekayi Parishe • RNSIT Campus",
    address: "Bengaluru, Karnataka, India"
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

    // Fast path if already stored on this device
    const localRegistered = getStoredUSNs(CONFIG.STORAGE_KEYS.REGISTERED_USNS);
    if (localRegistered.includes(usn)) {
      setRegistrationLockState(true, { usn });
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
      } else if (response && response.status === "success" && response.registered === false && !localRegistered.includes(usn)) {
        if (regUsnLocked) setRegistrationLockState(false);
      }
    } catch (err) {
      // Network/transient failure leaves form usable for normal submission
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

    // Device-level duplicate check
    const registeredUSNs = getStoredUSNs(CONFIG.STORAGE_KEYS.REGISTERED_USNS);
    if (registeredUSNs.includes(usn)) {
      setRegistrationLockState(true, { usn });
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
      showAlert(regAlert, "error", "Network error. Please check your internet connection.");
      console.error("Registration error:", err);
    } finally {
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
    const hash = window.location.hash.toLowerCase();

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

  function startGpsTracking() {
    if (!navigator.geolocation) {
      updateGpsUi("error", "GPS not supported on this device", "Location unavailable");
      gpsState.denied = true;
      return;
    }

    gpsState.denied = false;
    reverseGeocodeAcc = Infinity;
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

      const coordText = `${formatCoord(latitude, "N", "S")}  ${formatCoord(longitude, "E", "W")}  (±${acc}m)`;
      const statusMsg = acc <= 35
        ? `High-Accuracy GPS Locked (±${acc}m)`
        : `GPS Locked (±${acc}m)`;
      updateGpsUi("locked", statusMsg, coordText);

      preloadMapTile(latitude, longitude);

      if (acc < reverseGeocodeAcc - 15 || reverseGeocodeAcc === Infinity) {
        reverseGeocodeAcc = acc;
        fetchReverseGeocode(latitude, longitude);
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

  async function fetchReverseGeocode(lat, lng) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!res.ok) return;
      const data = await res.json();
      const addr = data && data.address ? data.address : {};

      const areaParts = [
        addr.suburb || addr.neighbourhood || addr.quarter || addr.village,
        addr.city || addr.town || addr.county || "Bengaluru",
        addr.state || "Karnataka"
      ].filter(Boolean);
      const pinCode = addr.postcode ? ` ${addr.postcode}` : "";

      if (areaParts.length > 0) {
        gpsState.titleLine = `${areaParts.slice(0, 3).join(", ")}${pinCode}`;
      }

      const detailParts = [
        addr.amenity || addr.building || addr.college || addr.university,
        addr.road || addr.residential,
        addr.suburb || addr.neighbourhood,
        addr.country || "India"
      ].filter((val, idx, arr) => val && arr.indexOf(val) === idx);

      if (detailParts.length > 0) {
        gpsState.streetLine = detailParts.join(", ");
      }

      gpsState.address = `${gpsState.streetLine} • ${gpsState.titleLine}`;

      if (gpsState.locked) {
        const coordText = `${formatCoord(gpsState.lat, "N", "S")}  ${formatCoord(gpsState.lng, "E", "W")}  (±${gpsState.accuracy}m)`;
        updateGpsUi("locked", camGpsStatus ? camGpsStatus.textContent : "GPS Locked", coordText);
      }
    } catch (e) {
      // Fallback lines stay populated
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

  function captureGeotagPhoto() {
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

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");

    const usnVal = boothUsnInput ? boothUsnInput.value.trim().toUpperCase() : "";

    const renderStampFrame = () => {
      // Draw upright un-mirrored camera frame so stamped paper bags stay readable
      ctx.drawImage(geotagVideo, 0, 0, outW, outH);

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
    boothGeotagText = "Uploaded File";
    const reader = new FileReader();
    reader.onload = function (e) {
      boothPhotoBase64 = e.target.result;
      showPhotoPreview(boothPhotoBase64, file.name, "Uploaded photo ready");
    };
    reader.readAsDataURL(file);
  }

  async function handleBoothSubmit() {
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
    const submittedEntries = getStoredUSNs(CONFIG.STORAGE_KEYS.SUBMITTED_USNS);
    if (submittedEntries.includes(dailySubmissionKey)) {
      showAlert(boothAlert, "error", `Submission for USN ${usn} has already been recorded today (${todayKey}). Come back on another event day to submit more bags!`);
      return;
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

    setButtonLoading(submitBoothBtn, true, "Submitting...");

    try {
      const response = await sendToBackend(payload);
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
      showAlert(boothAlert, "error", "Network error while uploading photo. Please try again.");
      console.error("Booth error:", err);
    } finally {
      setButtonLoading(submitBoothBtn, false);
    }
  }

  // --- 2B. PEANUT POPUP MODALS (FULL GUIDELINES & AICTE ACTIVITY POINTS) ---
  function initGuidelinesModal() {
    setupPeanutModal("btn-open-guidelines", "btn-close-guidelines", "guidelines-overlay", "Guidelines_Opened");
    setupPeanutModal("btn-open-aicte", "btn-close-aicte", "aicte-overlay", "AICTE_Info_Opened");
    setupPeanutModal("btn-get-certificate", "btn-close-cert-status", "cert-status-overlay", "Certificate_Locked_Clicked");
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

      const rankSeal = document.createElement("span");
      rankSeal.className = "lb-rank-seal";
      rankSeal.textContent = `#${rank}`;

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

      const bagsBadge = document.createElement("div");
      bagsBadge.className = "lb-bags-badge";

      const bagsNum = document.createElement("span");
      bagsNum.className = "lb-bags-num";
      bagsNum.textContent = String(entry.bags);

      const bagsUnit = document.createElement("span");
      bagsUnit.className = "lb-bags-unit";
      bagsUnit.textContent = "bags";

      bagsBadge.appendChild(bagsNum);
      bagsBadge.appendChild(bagsUnit);

      card.appendChild(rankSeal);
      card.appendChild(personCol);
      card.appendChild(bagsBadge);
      listEl.appendChild(card);
    });

    bodyEl.appendChild(listEl);
  }

  async function fetchLeaderboard() {
    if (leaderboardFetchInFlight) return;
    leaderboardFetchInFlight = true;
    const statusEl = document.getElementById("lb-live-status");

    try {
      const response = await sendToBackend({ action: "get_leaderboard" });
      if (response && response.status === "success" && Array.isArray(response.entries)) {
        applyServerLeaderboard(response.entries);
        if (statusEl) {
          const nowTime = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
          statusEl.textContent = `Live • Updated ${nowTime}`;
        }
      }
    } catch (err) {
      if (statusEl && leaderboardEntries.length === 0) {
        statusEl.textContent = "Live sync ready";
      }
    } finally {
      leaderboardFetchInFlight = false;
    }
  }

  function initLeaderboard() {
    const openBtn = document.getElementById("btn-open-leaderboard");
    const closeBtn = document.getElementById("btn-close-leaderboard");
    const overlay = document.getElementById("leaderboard-overlay");
    const successViewBtn = document.getElementById("btn-success-view-lb");

    if (!openBtn || !closeBtn || !overlay) return;

    const openLbModal = () => {
      renderLeaderboard();
      overlay.removeAttribute("hidden");
      document.body.style.overflow = "hidden";
      trackEvent("Leaderboard_Opened", { champions: leaderboardEntries.length });
      fetchLeaderboard();

      clearInterval(leaderboardPollTimer);
      leaderboardPollTimer = setInterval(() => {
        if (!overlay.hasAttribute("hidden")) {
          fetchLeaderboard();
        }
      }, 15000);
    };

    const closeLbModal = () => {
      clearInterval(leaderboardPollTimer);
      leaderboardPollTimer = null;
      closeBtn.classList.add("is-vibrating");
      setTimeout(() => {
        closeBtn.classList.remove("is-vibrating");
        overlay.setAttribute("hidden", "true");
        document.body.style.overflow = "";
      }, 180);
    };

    openBtn.addEventListener("click", openLbModal);
    closeBtn.addEventListener("click", closeLbModal);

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

    // Quiet initial fetch so navbar count stays live on load
    fetchLeaderboard();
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
  async function sendToBackend(payload) {
    if (CONFIG.APPS_SCRIPT_URL && CONFIG.APPS_SCRIPT_URL.startsWith("https://script.google.com/")) {
      const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}`);
      }
      return await response.json();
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
