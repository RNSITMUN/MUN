/**
 * ============================================================================
 * PLASTIC-FREE KADALEKAYI PARISHE 2026 - GOOGLE APPS SCRIPT BACKEND
 * Hosted by RNSIT MUNSoc
 * ============================================================================
 * 
 * INSTRUCTIONS FOR DEPLOYMENT:
 * 1. Open Google Sheets (create a new blank spreadsheet, e.g. "Kadalekayi Parishe 2026 Data").
 * 2. Click Extensions > Apps Script.
 * 3. Delete any code in Code.gs and paste this entire file.
 * 4. Click "Deploy" > "New deployment".
 * 5. Select type: "Web app".
 * 6. Configuration:
 *    - Description: "Kadalekayi Parishe 2026 API"
 *    - Execute as: "Me" (your Google account)
 *    - Who has access: "Anyone" (Required so participants can submit from mobile without Google sign-in)
 * 7. Click "Deploy", authorize permissions when prompted.
 * 8. Copy the Web App URL (ends with /exec).
 * 9. Paste this Web App URL into `app.js` under `CONFIG.APPS_SCRIPT_URL`.
 * ============================================================================
 */

const CONFIG = {
  REGISTRATION_SHEET: "Registration",
  SUBMISSIONS_SHEET: "Submissions",
  CERTIFICATES_SHEET: "Certificates",
  FEEDBACK_SHEET: "Feedback",
  APPEALS_SHEET: "Appeals",
  DRIVE_FOLDER_NAME: "Kadalekayi_Parishe_2026_Uploads",
  REGISTRATION_OPEN: false,
  SUBMISSIONS_OPEN: false,
  LEADERBOARD_MIN_BAGS: 30,
  CHAMPION_MIN_BAGS: 20,
  LEADERBOARD_CACHE_KEY: "kadalekayi_lb_30plus_v1",
  LEADERBOARD_CACHE_TTL_SEC: 60
};

/**
 * Health check & status endpoint (GET)
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action === "leaderboard") {
    return handleGetLeaderboard();
  }
  if (e && e.parameter && e.parameter.action === "verify_certificate") {
    return handleVerifyCertificate({ token: e.parameter.token || "" });
  }
  return createJsonResponse({
    status: "success",
    message: "RNSIT MUNSoc - Kadalekayi Parishe 2026 Backend is active.",
    timestamp: new Date().toISOString()
  });
}

/**
 * Main submission handler (POST)
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({
        status: "error",
        message: "No payload received."
      }, 400);
    }

    let payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (err) {
      return createJsonResponse({
        status: "error",
        message: "Invalid JSON payload."
      }, 400);
    }

    const action = payload.action;

    if (action === "register") {
      return handleRegistration(payload);
    } else if (action === "submit_bags") {
      return handleBagSubmission(payload);
    } else if (action === "check_registration") {
      return handleCheckRegistration(payload);
    } else if (action === "get_leaderboard") {
      return handleGetLeaderboard();
    } else if (action === "get_certificate") {
      return handleGetCertificate(payload);
    } else if (action === "verify_certificate") {
      return handleVerifyCertificate(payload);
    } else if (action === "submit_feedback") {
      return handleSubmitFeedback(payload);
    } else if (action === "submit_appeal") {
      return handleSubmitAppeal(payload);
    } else {
      return createJsonResponse({
        status: "error",
        message: "Invalid action specified. Supported: register, submit_bags, check_registration, get_leaderboard, get_certificate, verify_certificate, submit_feedback, submit_appeal"
      }, 400);
    }

  } catch (error) {
    return createJsonResponse({
      status: "error",
      message: "Server error: " + error.toString()
    }, 500);
  }
}

/**
 * Shared script-lock wrapper so concurrent Sheet reads + writes never drop or overwrite rows.
 * Throws if lock cannot be acquired within 15s so the client retries gracefully.
 */
function withScriptLock(fn, timeoutMs) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(timeoutMs || 22000)) {
    return createJsonResponse({
      status: "error",
      code: "SERVER_BUSY",
      message: "High traffic right now. Retrying automatically..."
    });
  }
  try {
    return fn();
  } finally {
    try {
      SpreadsheetApp.flush();
    } catch (flushErr) { /* ignore flush error */ }
    try {
      lock.releaseLock();
    } catch (relErr) { /* ignore release error */ }
  }
}

function readScriptCacheJson(key) {
  try {
    if (typeof CacheService === "undefined") return null;
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function writeScriptCacheJson(key, val, ttlSec) {
  try {
    if (typeof CacheService === "undefined") return;
    CacheService.getScriptCache().put(key, JSON.stringify(val), ttlSec || 60);
  } catch (e) { /* non-fatal */ }
}

/**
 * 1. REGISTRATION HANDLER
 */
function handleRegistration(data) {
  if (!CONFIG.REGISTRATION_OPEN) {
    return createJsonResponse({
      status: "error",
      code: "REGISTRATION_CLOSED",
      message: "Registrations have officially concluded for Plastic-Free Kadalekayi Parishe 2026. Thank you for contributing!"
    });
  }

  // Sanitize & Validate before acquiring lock
  const fullName = String(data.fullName || "").trim();
  const usn = String(data.usn || "").trim().toUpperCase();
  const department = String(data.department || "").trim();
  const semester = String(data.semester || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const phone = String(data.phone || "").trim();

  if (!fullName || !usn || !department || !semester || !email || !phone) {
    return createJsonResponse({
      status: "error",
      message: "All fields are required."
    });
  }

  // Validate semester is 1, 3, 5, or 7
  if (!["1", "3", "5", "7"].includes(semester)) {
    return createJsonResponse({
      status: "error",
      message: "Please select a valid semester (1, 3, 5, or 7)."
    });
  }

  return withScriptLock(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(CONFIG.REGISTRATION_SHEET);
    const canonicalHeaders = [
      "Timestamp",
      "Full Name",
      "USN",
      "Department",
      "Semester",
      "Email",
      "Phone Number",
      "Status"
    ];

    if (!sheet) {
      sheet = ss.insertSheet(CONFIG.REGISTRATION_SHEET);
      sheet.appendRow(canonicalHeaders);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    } else if (sheet.getLastRow() === 0) {
      sheet.appendRow(canonicalHeaders);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    }

    // Check duplicate USN inside lock
    const existingRecord = findRegistrationByUsn(sheet, usn);
    if (existingRecord) {
      return createJsonResponse({
        status: "error",
        code: "DUPLICATE_USN",
        message: "USN " + usn + " is already registered for this event.",
        data: existingRecord
      });
    }

    const lastCol = sheet.getLastColumn();
    const headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : canonicalHeaders;
    const timestamp = new Date();
    const rowMap = {
      "Timestamp": timestamp,
      "Full Name": fullName,
      "USN": usn,
      "Department": department,
      "Branch": department,
      "Semester": semester,
      "Email": email,
      "Phone Number": phone,
      "Status": "Registered"
    };
    const orderedRow = headers.map(function (col) {
      return rowMap.hasOwnProperty(col) ? rowMap[col] : "";
    });

    sheet.appendRow(orderedRow);
    const lastRow = sheet.getLastRow();
    const semColIdx = headers.indexOf("Semester");
    if (semColIdx !== -1 && lastRow > 1) {
      sheet.getRange(lastRow, semColIdx + 1).setNumberFormat("0");
    }
    SpreadsheetApp.flush();

    return createJsonResponse({
      status: "success",
      message: "Registration successful! Welcome to the initiative.",
      data: { usn: usn, fullName: fullName, semester: semester }
    });
  });
}

/**
 * Shared helper: locate an existing registration row by USN without exposing private email/phone.
 */
function findRegistrationByUsn(sheet, usn) {
  if (!sheet || !usn || sheet.getLastRow() < 2) return null;

  const rows = sheet.getDataRange().getValues();
  const headers = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const usnColIdx = headers.indexOf("usn") !== -1 ? headers.indexOf("usn") : 2;
  const nameColIdx = headers.indexOf("full name") !== -1 ? headers.indexOf("full name") : 1;
  const deptColIdx = headers.indexOf("department") !== -1 ? headers.indexOf("department") : (headers.indexOf("branch") !== -1 ? headers.indexOf("branch") : 3);

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][usnColIdx] || "").trim().toUpperCase() === usn) {
      return {
        usn: usn,
        fullName: String(rows[i][nameColIdx] || "").trim(),
        department: String(rows[i][deptColIdx] || "").trim()
      };
    }
  }
  return null;
}

/**
 * 1B. REGISTRATION STATUS CHECK HANDLER (BY USN)
 */
function handleCheckRegistration(data) {
  const usn = String(data.usn || "").trim().toUpperCase();
  if (!usn) {
    return createJsonResponse({ status: "success", registered: false });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.REGISTRATION_SHEET);
  const record = findRegistrationByUsn(sheet, usn);

  if (record) {
    return createJsonResponse({
      status: "success",
      registered: true,
      usn: record.usn,
      fullName: record.fullName,
      department: record.department
    });
  }

  return createJsonResponse({
    status: "success",
    registered: false,
    usn: usn
  });
}

/**
 * Helper: resolve & ensure Submissions sheet headers safely.
 */
function ensureSubmissionsHeaders(ss) {
  const canonicalHeaders = [
    "Timestamp",
    "Full Name",
    "USN",
    "Branch",
    "Semester",
    "Email",
    "Bags Made",
    "Daily Breakdown",
    "Photo Drive Link",
    "Geotag",
    "Heard From",
    "Status"
  ];

  let sheet = ss.getSheetByName(CONFIG.SUBMISSIONS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SUBMISSIONS_SHEET);
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    return { sheet: sheet, headers: canonicalHeaders.slice() };
  }

  const lastCol = sheet.getLastColumn();
  let headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    headers = canonicalHeaders.slice();
  } else if (sheet.getLastRow() === 1 && headers.indexOf("Branch") === -1) {
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setValues([canonicalHeaders]).setFontWeight("bold").setBackground("#F4EFE6");
    headers = canonicalHeaders.slice();
  } else {
    ["Branch", "Semester", "Email", "Daily Breakdown", "Photo Drive Link", "Geotag", "Heard From"].forEach(function (colName) {
      if (headers.indexOf(colName) === -1) {
        headers.push(colName);
        sheet.getRange(1, headers.length).setValue(colName).setFontWeight("bold").setBackground("#F4EFE6");
      }
    });
  }

  return { sheet: sheet, headers: headers };
}

function findDailyDuplicateStatus(sheet, headers, usn, todayKey, todayLabel) {
  const usnColIdx = headers.indexOf("USN");
  const tsColIdx = headers.indexOf("Timestamp");
  const breakdownColIdx = headers.indexOf("Daily Breakdown");

  let existingRowNumber = -1;
  let existingRowValues = null;

  if (usnColIdx !== -1 && sheet.getLastRow() > 1) {
    const existingRows = sheet.getDataRange().getValues();
    for (let i = 1; i < existingRows.length; i++) {
      if (String(existingRows[i][usnColIdx] || "").trim().toUpperCase() === usn) {
        existingRowNumber = i + 1; // 1-indexed sheet row
        existingRowValues = existingRows[i];
        break;
      }
    }
  }

  let alreadySubmittedToday = false;
  if (existingRowValues) {
    const prevTimestamp = tsColIdx !== -1 ? existingRowValues[tsColIdx] : null;
    const prevBreakdown = breakdownColIdx !== -1 ? String(existingRowValues[breakdownColIdx] || "").trim() : "";
    const prevDateKey = prevTimestamp instanceof Date ? formatIstDateKey(prevTimestamp) : "";

    alreadySubmittedToday = Boolean(
      (prevBreakdown && prevBreakdown.indexOf(todayLabel + ":") !== -1) ||
      (prevDateKey && prevDateKey === todayKey)
    );
  }

  return {
    existingRowNumber: existingRowNumber,
    existingRowValues: existingRowValues,
    alreadySubmittedToday: alreadySubmittedToday
  };
}

/**
 * 2. BAG & PHOTO SUBMISSION HANDLER (FOR PHOTO BOOTH QR CODE)
 */
function handleBagSubmission(data) {
  if (!CONFIG.SUBMISSIONS_OPEN) {
    return createJsonResponse({
      status: "error",
      code: "SUBMISSIONS_CLOSED",
      message: "Bag submissions have officially concluded for Plastic-Free Kadalekayi Parishe 2026. Thank you for contributing!"
    });
  }

  const fullName = String(data.fullName || "").trim();
  const usn = String(data.usn || "").trim().toUpperCase();
  const department = String(data.department || "").trim();
  const semester = String(data.semester || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const bagCount = parseInt(data.bagCount, 10);
  const heardFrom = String(data.hearAbout || "").trim();
  const geotagLocation = String(data.geotagLocation || "Uploaded File").trim();
  const photoBase64 = data.photoBase64;
  const fileName = data.fileName || ("BagSubmission_" + usn + ".jpg");

  if (!fullName || !usn || !department || !semester || !email) {
    return createJsonResponse({
      status: "error",
      message: "Full Name, USN, Branch, Semester, and Email are required."
    });
  }

  if (!["1", "3", "5", "7"].includes(semester)) {
    return createJsonResponse({
      status: "error",
      message: "Please select a valid semester (1, 3, 5, or 7)."
    });
  }

  if (isNaN(bagCount) || bagCount < 3) {
    return createJsonResponse({
      status: "error",
      message: "Minimum 3 handmade newspaper bags are required."
    });
  }

  if (!photoBase64) {
    return createJsonResponse({
      status: "error",
      message: "A geotag photograph with the stamped bags is required."
    });
  }

  const now = new Date();
  const todayKey = formatIstDateKey(now);
  const todayLabel = formatIstDateLabel(now);
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // Fast pre-check before Drive upload (no lock held)
  const preSheet = ss.getSheetByName(CONFIG.SUBMISSIONS_SHEET);
  if (preSheet && preSheet.getLastRow() > 1) {
    const preHeaders = preSheet.getRange(1, 1, 1, preSheet.getLastColumn()).getValues()[0].map(String);
    const preCheck = findDailyDuplicateStatus(preSheet, preHeaders, usn, todayKey, todayLabel);
    if (preCheck.alreadySubmittedToday) {
      return createJsonResponse({
        status: "error",
        code: "DUPLICATE_DAILY_SUBMISSION",
        message: "Submission for USN " + usn + " has already been recorded today (" + todayLabel + "). Visit again on another event day to add more bags!"
      });
    }
  }

  // Upload today's photo to Google Drive OUTSIDE ScriptLock so up to 30 Drive uploads run in parallel
  let fileUrl = "";
  let uploadedFile = null;
  try {
    const driveFolder = getOrCreateUploadsFolder(CONFIG.DRIVE_FOLDER_NAME);

    let cleanBase64 = photoBase64;
    let mimeType = MimeType.JPEG;
    if (photoBase64.indexOf("data:") === 0) {
      const match = photoBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      if (match) {
        mimeType = match[1];
        cleanBase64 = photoBase64.substring(match[0].length);
      }
    }

    const decodedBytes = Utilities.base64Decode(cleanBase64);
    const sanitizedFileName = (usn + "_" + now.getTime() + "_" + fileName).replace(/[^a-zA-Z0-9_.-]/g, "_");
    const blob = Utilities.newBlob(decodedBytes, mimeType, sanitizedFileName);
    uploadedFile = driveFolder.createFile(blob);

    try {
      uploadedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {}

    fileUrl = uploadedFile.getUrl();
  } catch (driveErr) {
    return createJsonResponse({
      status: "error",
      code: "DRIVE_BUSY",
      message: "Failed to upload photo to Google Drive: " + driveErr.toString()
    });
  }

  // Acquire ScriptLock ONLY for fast serialized Sheet read + write + flush (~0.3s per request)
  return withScriptLock(function () {
    const sheetSetup = ensureSubmissionsHeaders(ss);
    const sheet = sheetSetup.sheet;
    const headers = sheetSetup.headers;

    const tsColIdx = headers.indexOf("Timestamp");
    const bagsColIdx = headers.indexOf("Bags Made");
    const breakdownColIdx = headers.indexOf("Daily Breakdown");
    const photoColIdx = headers.indexOf("Photo Drive Link");
    const geotagColIdx = headers.indexOf("Geotag");
    const heardColIdx = headers.indexOf("Heard From");

    const lockedCheck = findDailyDuplicateStatus(sheet, headers, usn, todayKey, todayLabel);
    if (lockedCheck.alreadySubmittedToday) {
      try {
        if (uploadedFile) uploadedFile.setTrashed(true);
      } catch (trashErr) {}
      return createJsonResponse({
        status: "error",
        code: "DUPLICATE_DAILY_SUBMISSION",
        message: "Submission for USN " + usn + " has already been recorded today (" + todayLabel + "). Visit again on another event day to add more bags!"
      });
    }

    const todayBagsEntry = todayLabel + ": " + bagCount + " bags";
    let totalBags = bagCount;
    let targetRowNumber = -1;
    let finalPhotoText = "[" + todayLabel + "] " + fileUrl;
    let finalGeotagText = "[" + todayLabel + "] " + geotagLocation;

    if (lockedCheck.existingRowNumber !== -1 && lockedCheck.existingRowValues) {
      const existingRowValues = lockedCheck.existingRowValues;
      const prevTimestamp = tsColIdx !== -1 && existingRowValues[tsColIdx] instanceof Date ? existingRowValues[tsColIdx] : null;
      const prevDateLabel = prevTimestamp ? formatIstDateLabel(prevTimestamp) : "Previous Day";
      const prevBags = bagsColIdx !== -1 ? (parseInt(existingRowValues[bagsColIdx], 10) || 0) : 0;
      const prevBreakdown = breakdownColIdx !== -1 ? String(existingRowValues[breakdownColIdx] || "").trim() : "";
      const prevPhoto = photoColIdx !== -1 ? String(existingRowValues[photoColIdx] || "").trim() : "";
      const prevGeotag = geotagColIdx !== -1 ? String(existingRowValues[geotagColIdx] || "").trim() : "";
      const prevHeard = heardColIdx !== -1 ? String(existingRowValues[heardColIdx] || "").trim() : "";

      totalBags = prevBags + bagCount;
      const baseBreakdown = prevBreakdown || (prevBags > 0 ? (prevDateLabel + ": " + prevBags + " bags") : "");
      const updatedBreakdown = baseBreakdown ? (baseBreakdown + "\n" + todayBagsEntry) : todayBagsEntry;
      finalPhotoText = appendDateTaggedEntry(prevPhoto, prevDateLabel, todayLabel, fileUrl);
      finalGeotagText = appendDateTaggedEntry(prevGeotag, prevDateLabel, todayLabel, geotagLocation);
      const updatedHeard = prevHeard && heardFrom && prevHeard.indexOf(heardFrom) === -1
        ? (prevHeard + "; " + heardFrom)
        : (prevHeard || heardFrom);

      const updateMap = {
        "Timestamp": now,
        "Full Name": fullName,
        "Branch": department,
        "Semester": semester,
        "Email": email,
        "Bags Made": totalBags,
        "Daily Breakdown": updatedBreakdown,
        "Photo Drive Link": finalPhotoText,
        "Geotag": finalGeotagText,
        "Heard From": updatedHeard,
        "Status": "Pending Manual Verification"
      };

      const updatedRow = headers.map(function (col, idx) {
        return updateMap.hasOwnProperty(col) ? updateMap[col] : existingRowValues[idx];
      });
      sheet.getRange(lockedCheck.existingRowNumber, 1, 1, headers.length).setValues([updatedRow]);
      targetRowNumber = lockedCheck.existingRowNumber;
    } else {
      const rowMap = {
        "Timestamp": now,
        "Full Name": fullName,
        "USN": usn,
        "Branch": department,
        "Semester": semester,
        "Email": email,
        "Bags Made": totalBags,
        "Daily Breakdown": todayBagsEntry,
        "Photo Drive Link": finalPhotoText,
        "Geotag": finalGeotagText,
        "Heard From": heardFrom,
        "Status": "Pending Manual Verification"
      };

      const orderedRow = headers.map(function (col) {
        return rowMap.hasOwnProperty(col) ? rowMap[col] : "";
      });
      sheet.appendRow(orderedRow);
      targetRowNumber = sheet.getLastRow();
    }

    // Convert date-prefixed & multi-line Drive/Maps URLs into true clickable hyperlinks inside the cell
    if (photoColIdx !== -1 && targetRowNumber > 1) {
      applyClickableLinks(sheet.getRange(targetRowNumber, photoColIdx + 1), finalPhotoText);
    }
    if (geotagColIdx !== -1 && targetRowNumber > 1) {
      applyClickableLinks(sheet.getRange(targetRowNumber, geotagColIdx + 1), finalGeotagText);
    }

    // Format numeric cells cleanly on target row
    ["Bags Made", "Semester"].forEach(function (numCol) {
      const colIdx = headers.indexOf(numCol);
      if (colIdx !== -1 && targetRowNumber > 1) {
        sheet.getRange(targetRowNumber, colIdx + 1).setNumberFormat("0");
      }
    });

    SpreadsheetApp.flush();

    // Update cached leaderboard immediately if 30+ threshold reached (so Sheet read quota is untouched for readers!)
    let freshEntries = null;
    if (totalBags >= CONFIG.LEADERBOARD_MIN_BAGS) {
      const leaderboardSnapshot = buildLeaderboardData(sheet);
      saveLeaderboardCache(leaderboardSnapshot);
      freshEntries = leaderboardSnapshot.entries;
    }

    const responseData = {
      usn: usn,
      fullName: fullName,
      department: department,
      semester: semester,
      email: email,
      bagCount: bagCount,
      totalBags: totalBags,
      dateLabel: todayLabel,
      fileUrl: fileUrl
    };
    if (freshEntries) {
      responseData.leaderboard = freshEntries;
    }

    return createJsonResponse({
      status: "success",
      message: totalBags > bagCount
        ? "Added " + bagCount + " bags for " + todayLabel + " (Total: " + totalBags + " bags)!"
        : "Submission saved for manual verification!",
      data: responseData
    });
  });
}

/**
 * 3. LIVE LEADERBOARD HANDLER (30+ BAGS FROM "Bags Made" COLUMN ONLY)
 */
function buildLeaderboardData(sheet) {
  if (!sheet || sheet.getLastRow() < 2) {
    return { entries: [], totalChampions: 0, totalBags30Plus: 0, updatedAt: new Date().toISOString() };
  }

  const rows = sheet.getDataRange().getValues();
  const headers = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const bagsColIdx = headers.indexOf("bags made");
  if (bagsColIdx === -1) {
    return { entries: [], totalChampions: 0, totalBags30Plus: 0, updatedAt: new Date().toISOString() };
  }

  const nameColIdx = headers.indexOf("full name") !== -1 ? headers.indexOf("full name") : 1;
  const usnColIdx = headers.indexOf("usn") !== -1 ? headers.indexOf("usn") : 2;
  const branchColIdx = headers.indexOf("branch") !== -1 ? headers.indexOf("branch") : (headers.indexOf("department") !== -1 ? headers.indexOf("department") : 3);
  const tsColIdx = headers.indexOf("timestamp") !== -1 ? headers.indexOf("timestamp") : 0;

  const entries = [];
  let totalBags30Plus = 0;

  for (let i = 1; i < rows.length; i++) {
    const bagsVal = parseInt(rows[i][bagsColIdx], 10);
    if (isNaN(bagsVal) || bagsVal < CONFIG.LEADERBOARD_MIN_BAGS) continue;

    const fullName = String(rows[i][nameColIdx] || "").trim();
    const usn = String(rows[i][usnColIdx] || "").trim().toUpperCase();
    const branch = String(rows[i][branchColIdx] || "").trim();
    const tsVal = rows[i][tsColIdx];
    const timestampMs = tsVal instanceof Date ? tsVal.getTime() : i;

    if (!fullName && !usn) continue;

    totalBags30Plus += bagsVal;
    entries.push({
      usn: usn,
      fullName: fullName || usn,
      branch: branch,
      bags: bagsVal,
      timestampMs: timestampMs
    });
  }

  entries.sort(function (a, b) {
    if (b.bags !== a.bags) return b.bags - a.bags;
    return a.timestampMs - b.timestampMs;
  });

  return {
    entries: entries,
    totalChampions: entries.length,
    totalBags30Plus: totalBags30Plus,
    updatedAt: new Date().toISOString()
  };
}

function saveLeaderboardCache(snapshot) {
  try {
    const cache = CacheService.getScriptCache();
    cache.put(
      CONFIG.LEADERBOARD_CACHE_KEY,
      JSON.stringify(snapshot),
      CONFIG.LEADERBOARD_CACHE_TTL_SEC
    );
  } catch (e) { /* Cache write failure is non-fatal */ }
}

function handleGetLeaderboard() {
  try {
    const cache = CacheService.getScriptCache();
    const cachedRaw = cache.get(CONFIG.LEADERBOARD_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      return createJsonResponse({
        status: "success",
        cached: true,
        minBags: CONFIG.LEADERBOARD_MIN_BAGS,
        entries: cached.entries || [],
        totalChampions: cached.totalChampions || 0,
        totalBags30Plus: cached.totalBags30Plus || 0,
        updatedAt: cached.updatedAt || new Date().toISOString()
      });
    }
  } catch (cacheErr) { /* Fall through to sheet read */ }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SUBMISSIONS_SHEET);
  const snapshot = buildLeaderboardData(sheet);
  saveLeaderboardCache(snapshot);

  return createJsonResponse({
    status: "success",
    cached: false,
    minBags: CONFIG.LEADERBOARD_MIN_BAGS,
    entries: snapshot.entries,
    totalChampions: snapshot.totalChampions,
    totalBags30Plus: snapshot.totalBags30Plus,
    updatedAt: snapshot.updatedAt
  });
}

/**
 * ONE-TIME RECOVERY HELPER (Run manually from Apps Script Editor if Photo Drive Link column had blank cells):
 * Scans Kadalekayi_Parishe_2026_Uploads in Google Drive, matches files by <USN>_...,
 * and restores clickable Photo Drive Links into any empty Photo Drive Link cells.
 */
function backfillMissingPhotoLinks() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SUBMISSIONS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return;

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  const usnColIdx = headers.indexOf("USN");
  const photoColIdx = headers.indexOf("Photo Drive Link");
  if (usnColIdx === -1 || photoColIdx === -1) {
    throw new Error("Ensure 'USN' and 'Photo Drive Link' header names exist in Row 1 first.");
  }

  const driveFolder = getOrCreateUploadsFolder(CONFIG.DRIVE_FOLDER_NAME);
  const filesByUsn = {};
  const files = driveFolder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    const parts = file.getName().split("_");
    const fileUsn = (parts[0] || "").trim().toUpperCase();
    if (!fileUsn) continue;
    if (!filesByUsn[fileUsn]) filesByUsn[fileUsn] = [];
    filesByUsn[fileUsn].push({
      created: file.getDateCreated(),
      dateLabel: formatIstDateLabel(file.getDateCreated()),
      url: file.getUrl()
    });
  }

  const rows = sheet.getDataRange().getValues();
  let restoredCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const rowUsn = String(rows[i][usnColIdx] || "").trim().toUpperCase();
    const existingPhoto = String(rows[i][photoColIdx] || "").trim();
    if (!rowUsn || existingPhoto || !filesByUsn[rowUsn]) continue;

    const entries = filesByUsn[rowUsn].slice().sort(function (a, b) {
      return a.created.getTime() - b.created.getTime();
    });
    const combinedText = entries.map(function (item) {
      return "[" + item.dateLabel + "] " + item.url;
    }).join("\n");

    applyClickableLinks(sheet.getRange(i + 1, photoColIdx + 1), combinedText);
    restoredCount++;
  }

  Logger.log("Restored Photo Drive Link for " + restoredCount + " row(s).");
}

/**
 * ============================================================================
 * 4. THIRD SHEET: CERTIFICATES (VERIFIED PARTICIPANTS, TIERS & TOKENS)
 * ============================================================================
 */
function ensureCertificatesSheet(ss) {
  const canonicalHeaders = [
    "Timestamp",
    "Full Name",
    "USN",
    "Branch",
    "Verified Bags",
    "Rank",
    "Position",
    "Certificate Tier",
    "Verification Status",
    "Verification Token",
    "Generated At",
    "Download Count"
  ];

  let sheet = ss.getSheetByName(CONFIG.CERTIFICATES_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.CERTIFICATES_SHEET);
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    return { sheet: sheet, headers: canonicalHeaders.slice() };
  }

  const lastCol = sheet.getLastColumn();
  let headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    headers = canonicalHeaders.slice();
  } else {
    canonicalHeaders.forEach(function (colName) {
      if (headers.indexOf(colName) === -1) {
        headers.push(colName);
        sheet.getRange(1, headers.length).setValue(colName).setFontWeight("bold").setBackground("#F4EFE6");
      }
    });
  }
  return { sheet: sheet, headers: headers };
}

function isApprovedCertificateStatus(statusStr) {
  const s = String(statusStr || "").trim().toLowerCase();
  if (!s) return false;
  if (s.indexOf("pending") !== -1 || s.indexOf("reject") !== -1 || s.indexOf("disqual") !== -1 || s.indexOf("unverified") !== -1) {
    return false;
  }
  return s === "verified" || s === "approved" || s.indexOf("verified") === 0;
}

function formatOrdinalPosition(num) {
  const n = parseInt(num, 10) || 0;
  if (n < 1) return "";
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return n + "th";
  const suffixes = { 1: "st", 2: "nd", 3: "rd" };
  return n + (suffixes[n % 10] || "th");
}

function resolveCertificateTier(bags, rank) {
  const b = parseInt(bags, 10) || 0;
  const r = parseInt(rank, 10) || 0;
  if (r >= 1 && r <= 5 && b >= CONFIG.LEADERBOARD_MIN_BAGS) {
    return "Top 5 Winner";
  }
  if (b >= CONFIG.CHAMPION_MIN_BAGS) {
    return "Sustainability Champion";
  }
  return "Participant";
}

function generateUnguessableToken(existingTokensSet) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const seed = Utilities.getUuid() + "|" + new Date().getTime() + "|" + Math.random();
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed);
    let hex = "";
    for (let i = 0; i < digest.length; i++) {
      const byteVal = (digest[i] + 256) % 256;
      hex += ("0" + byteVal.toString(16)).slice(-2);
    }
    const token = "KP26-" + hex.slice(0, 4).toUpperCase() + "-" + hex.slice(4, 8).toUpperCase() + "-" + hex.slice(8, 12).toUpperCase();
    if (!existingTokensSet || !existingTokensSet[token]) {
      return token;
    }
  }
  return "KP26-" + Utilities.getUuid().replace(/-/g, "").slice(0, 12).toUpperCase();
}

/**
 * ORGANIZER SYNC HELPER (Run from Apps Script Editor after verifying entries in Submissions):
 * Copies only Verified submissions into the "Certificates" tab with frozen Verified Bags, Rank & Tier,
 * while preserving existing Verification Tokens, Generated At timestamps, and marking newly rejected entries as Rejected.
 */
function syncVerifiedParticipantsForCertificates() {
  return withScriptLock(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const subSheet = ss.getSheetByName(CONFIG.SUBMISSIONS_SHEET);
    if (!subSheet || subSheet.getLastRow() < 2) {
      Logger.log("No submissions found to sync.");
      return 0;
    }

    const certSetup = ensureCertificatesSheet(ss);
    const certSheet = certSetup.sheet;
    const certHeaders = certSetup.headers;

    const subRows = subSheet.getDataRange().getValues();
    const subHeaders = subRows[0].map(function (h) { return String(h).trim().toLowerCase(); });
    const sUsnIdx = subHeaders.indexOf("usn");
    const sNameIdx = subHeaders.indexOf("full name");
    const sBranchIdx = subHeaders.indexOf("branch") !== -1 ? subHeaders.indexOf("branch") : subHeaders.indexOf("department");
    const sBagsIdx = subHeaders.indexOf("bags made");
    const sStatusIdx = subHeaders.indexOf("status");
    const sTsIdx = subHeaders.indexOf("timestamp");

    if (sUsnIdx === -1 || sBagsIdx === -1 || sStatusIdx === -1) {
      throw new Error("Submissions sheet must contain USN, Bags Made, and Status columns.");
    }

    const verifiedList = [];
    const rejectedUsns = {};

    for (let i = 1; i < subRows.length; i++) {
      const usn = String(subRows[i][sUsnIdx] || "").trim().toUpperCase();
      const statusRaw = String(subRows[i][sStatusIdx] || "").trim();
      const bags = parseInt(subRows[i][sBagsIdx], 10) || 0;
      if (!usn) continue;

      if (isApprovedCertificateStatus(statusRaw) && bags >= 3) {
        const tsVal = sTsIdx !== -1 ? subRows[i][sTsIdx] : null;
        verifiedList.push({
          usn: usn,
          fullName: String(subRows[i][sNameIdx] || usn).trim(),
          branch: String(subRows[i][sBranchIdx] || "").trim(),
          bags: bags,
          tsMs: tsVal instanceof Date ? tsVal.getTime() : i
        });
      } else if (statusRaw.toLowerCase().indexOf("reject") !== -1 || statusRaw.toLowerCase().indexOf("disqual") !== -1) {
        rejectedUsns[usn] = statusRaw;
      }
    }

    // Sort verified entries by highest Bags Made, then earliest submission for clean Rank 1..N
    verifiedList.sort(function (a, b) {
      if (b.bags !== a.bags) return b.bags - a.bags;
      return a.tsMs - b.tsMs;
    });

    // Load existing Certificates rows so tokens & generation history are never overwritten/duplicated
    const certData = certSheet.getLastRow() > 1 ? certSheet.getDataRange().getValues() : [];
    const cUsnIdx = certHeaders.indexOf("USN");
    const cTokenIdx = certHeaders.indexOf("Verification Token");
    const cGenAtIdx = certHeaders.indexOf("Generated At");
    const cDlCountIdx = certHeaders.indexOf("Download Count");
    const cStatusIdx = certHeaders.indexOf("Verification Status");

    const existingRowByUsn = {};
    for (let r = 1; r < certData.length; r++) {
      const rowUsn = String(certData[r][cUsnIdx] || "").trim().toUpperCase();
      if (rowUsn) {
        existingRowByUsn[rowUsn] = { rowNumber: r + 1, values: certData[r] };
        // If student was later rejected in Submissions, revoke status cleanly
        if (rejectedUsns[rowUsn] && cStatusIdx !== -1) {
          certSheet.getRange(r + 1, cStatusIdx + 1).setValue("Rejected");
        }
      }
    }

    const now = new Date();
    const newRowsToAppend = [];

    verifiedList.forEach(function (item, idx) {
      const rank = idx + 1;
      const tier = resolveCertificateTier(item.bags, rank);
      const positionLabel = tier === "Top 5 Winner" ? formatOrdinalPosition(rank) : "";
      const existing = existingRowByUsn[item.usn];

      const rowMap = {
        "Timestamp": now,
        "Full Name": item.fullName,
        "USN": item.usn,
        "Branch": item.branch,
        "Verified Bags": item.bags,
        "Rank": rank,
        "Position": positionLabel,
        "Certificate Tier": tier,
        "Verification Status": "Verified",
        "Verification Token": existing && cTokenIdx !== -1 ? existing.values[cTokenIdx] : "",
        "Generated At": existing && cGenAtIdx !== -1 ? existing.values[cGenAtIdx] : "",
        "Download Count": existing && cDlCountIdx !== -1 ? (parseInt(existing.values[cDlCountIdx], 10) || 0) : 0
      };

      const ordered = certHeaders.map(function (col, cIdx) {
        return rowMap.hasOwnProperty(col) ? rowMap[col] : (existing ? existing.values[cIdx] : "");
      });

      if (existing) {
        certSheet.getRange(existing.rowNumber, 1, 1, certHeaders.length).setValues([ordered]);
      } else {
        newRowsToAppend.push(ordered);
      }
    });

    if (newRowsToAppend.length > 0) {
      certSheet.getRange(certSheet.getLastRow() + 1, 1, newRowsToAppend.length, certHeaders.length).setValues(newRowsToAppend);
    }

    const finalLastRow = certSheet.getLastRow();
    ["Verified Bags", "Rank", "Download Count"].forEach(function (numCol) {
      const colIdx = certHeaders.indexOf(numCol);
      if (colIdx !== -1 && finalLastRow > 1) {
        certSheet.getRange(2, colIdx + 1, finalLastRow - 1, 1).setNumberFormat("0");
      }
    });

    SpreadsheetApp.flush();
    Logger.log("Synced " + verifiedList.length + " verified participant(s) to Certificates sheet.");
    return verifiedList.length;
  });
}

function normalizeCertName(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function buildCertHeaderIndexMap(headers) {
  const lower = headers.map(function (h) { return String(h).trim().toLowerCase(); });
  return {
    name: lower.indexOf("full name"),
    usn: lower.indexOf("usn"),
    branch: lower.indexOf("branch") !== -1 ? lower.indexOf("branch") : lower.indexOf("department"),
    bags: lower.indexOf("verified bags") !== -1 ? lower.indexOf("verified bags") : lower.indexOf("bags made"),
    rank: lower.indexOf("rank"),
    position: lower.indexOf("position"),
    tier: lower.indexOf("certificate tier"),
    status: lower.indexOf("verification status") !== -1 ? lower.indexOf("verification status") : lower.indexOf("status"),
    token: lower.indexOf("verification token"),
    generatedAt: lower.indexOf("generated at"),
    downloads: lower.indexOf("download count")
  };
}

function resolveRowCertMetrics(row, cols) {
  const verifiedBags = cols.bags !== -1 ? (parseInt(row[cols.bags], 10) || 0) : 0;
  const parseNum = function (val) {
    const cleaned = String(val || "").replace(/[^0-9]/g, "");
    return cleaned ? (parseInt(cleaned, 10) || 0) : 0;
  };
  const posNum = cols.position !== -1 ? parseNum(row[cols.position]) : 0;
  const rankNum = cols.rank !== -1 ? parseNum(row[cols.rank]) : 0;
  const rank = posNum > 0 ? posNum : rankNum;
  const existingTierRaw = cols.tier !== -1 ? String(row[cols.tier] || "").trim() : "";
  const existingTierLower = existingTierRaw.toLowerCase();
  const tier = (existingTierLower.indexOf("top 5") !== -1 || existingTierLower === "winner")
    ? "Top 5 Winner"
    : resolveCertificateTier(verifiedBags, rank);
  const position = (tier === "Top 5 Winner" && rank >= 1 && rank <= 5) ? formatOrdinalPosition(rank) : "";
  return { verifiedBags: verifiedBags, rank: rank, position: position, tier: tier, existingTierRaw: existingTierRaw };
}

function findCertRowByUsn(certSheet, usn) {
  const setupHeaders = certSheet.getLastColumn() > 0
    ? certSheet.getRange(1, 1, 1, certSheet.getLastColumn()).getValues()[0].map(String)
    : [];
  const cols = buildCertHeaderIndexMap(setupHeaders);
  const rows = certSheet.getDataRange().getValues();
  let matchRowIdx = -1;
  const existingTokens = {};
  for (let i = 1; i < rows.length; i++) {
    const rowToken = cols.token !== -1 ? String(rows[i][cols.token] || "").trim().toUpperCase() : "";
    if (rowToken) existingTokens[rowToken] = true;
    const rowUsn = cols.usn !== -1 ? String(rows[i][cols.usn] || "").trim().toUpperCase() : "";
    if (rowUsn === usn && matchRowIdx === -1) {
      matchRowIdx = i;
    }
  }
  return { rows: rows, cols: cols, matchRowIdx: matchRowIdx, existingTokens: existingTokens };
}

function validateCertLookupMatch(found, usn, fullNameInput) {
  if (found.matchRowIdx === -1) {
    return {
      errorResponse: createJsonResponse({
        status: "error",
        code: "NOT_FOUND",
        message: "No verified record found for USN " + usn + ". Certificates are issued only for verified submissions."
      })
    };
  }

  const cols = found.cols;
  const row = found.rows[found.matchRowIdx];
  const rowStatus = cols.status !== -1 ? String(row[cols.status] || "").trim() : "";
  if (!isApprovedCertificateStatus(rowStatus)) {
    return {
      errorResponse: createJsonResponse({
        status: "error",
        code: "UNVERIFIED",
        message: "Certificate cannot be generated for USN " + usn + " (Status: " + (rowStatus || "Unverified") + ")."
      })
    };
  }

  const rowName = cols.name !== -1 ? String(row[cols.name] || "").trim() : "";
  if (fullNameInput) {
    const normIn = normalizeCertName(fullNameInput);
    const normSheet = normalizeCertName(rowName);
    if (normIn.length < 2 || (normSheet && normSheet.indexOf(normIn) === -1 && normIn.indexOf(normSheet) === -1)) {
      return {
        errorResponse: createJsonResponse({
          status: "error",
          code: "NAME_MISMATCH",
          message: "Full Name does not match our verified record for USN " + usn + "."
        })
      };
    }
  }

  const metrics = resolveRowCertMetrics(row, cols);
  if (metrics.verifiedBags < 3) {
    return {
      errorResponse: createJsonResponse({
        status: "error",
        code: "MIN_BAGS_NOT_MET",
        message: "Minimum 3 verified bags are required for a certificate."
      })
    };
  }

  return { row: row, rowName: rowName, metrics: metrics };
}

function handleGetCertificate(data) {
  const usn = String(data.usn || "").trim().toUpperCase();
  const fullNameInput = String(data.fullName || "").trim();

  if (!usn) {
    return createJsonResponse({
      status: "error",
      message: "USN is required to fetch your certificate."
    });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const certSheet = ss.getSheetByName(CONFIG.CERTIFICATES_SHEET);
  if (!certSheet || certSheet.getLastRow() < 2) {
    return createJsonResponse({
      status: "error",
      code: "NOT_RELEASED",
      message: "Verified certificates are not available in the sheet yet."
    });
  }

  // Fast lock-free read path first so hundreds of concurrent lookups don't queue on ScriptLock
  const preFound = findCertRowByUsn(certSheet, usn);
  const preCheck = validateCertLookupMatch(preFound, usn, fullNameInput);
  if (preCheck.errorResponse) {
    return preCheck.errorResponse;
  }

  const preCols = preFound.cols;
  const preRow = preCheck.row;
  const preMetrics = preCheck.metrics;
  const existingToken = preCols.token !== -1 ? String(preRow[preCols.token] || "").trim().toUpperCase() : "";
  const existingPos = preCols.position !== -1 ? String(preRow[preCols.position] || "").trim() : "";
  const needsWrite = !existingToken
    || (preCols.tier !== -1 && preMetrics.existingTierRaw !== preMetrics.tier)
    || (preCols.position !== -1 && preMetrics.position && existingPos !== preMetrics.position);

  // If token & metadata are already minted, avoid blocking readers on heavy ScriptLock contention
  if (!needsWrite) {
    const issuedVal = preCols.generatedAt !== -1 ? preRow[preCols.generatedAt] : null;
    const issuedIso = issuedVal instanceof Date ? issuedVal.toISOString() : new Date().toISOString();
    const rowNum = preFound.matchRowIdx + 1;
    if (preCols.downloads !== -1 && typeof LockService !== "undefined") {
      try {
        const fastLock = LockService.getScriptLock();
        if (fastLock.tryLock(1500)) {
          try {
            const curDl = parseInt(certSheet.getRange(rowNum, preCols.downloads + 1).getValue(), 10) || 0;
            certSheet.getRange(rowNum, preCols.downloads + 1).setValue(curDl + 1).setNumberFormat("0");
            SpreadsheetApp.flush();
          } finally {
            fastLock.releaseLock();
          }
        }
      } catch (cntErr) { /* best-effort counter under burst */ }
    }

    const fbDone = hasFeedbackForUsn(ss, usn);
    return createJsonResponse({
      status: "success",
      feedbackSubmitted: fbDone,
      certificate: {
        fullName: preCheck.rowName,
        usn: usn,
        branch: preCols.branch !== -1 ? String(preRow[preCols.branch] || "").trim() : "",
        verifiedBags: preMetrics.verifiedBags,
        rank: preMetrics.rank,
        position: preMetrics.position,
        tier: preMetrics.tier,
        token: existingToken,
        issuedAt: issuedIso
      }
    });
  }

  // First-time token minting or metadata upgrade acquires ScriptLock safely
  return withScriptLock(function () {
    const setup = ensureCertificatesSheet(ss);
    const cols = buildCertHeaderIndexMap(setup.headers);
    const found = findCertRowByUsn(certSheet, usn);
    const check = validateCertLookupMatch(found, usn, fullNameInput);
    if (check.errorResponse) return check.errorResponse;

    const row = check.row;
    const metrics = check.metrics;
    const branch = cols.branch !== -1 ? String(row[cols.branch] || "").trim() : "";
    const rowNum = found.matchRowIdx + 1;
    let token = cols.token !== -1 ? String(row[cols.token] || "").trim().toUpperCase() : "";
    let issuedAtVal = cols.generatedAt !== -1 ? row[cols.generatedAt] : null;
    const now = new Date();

    if (!token) {
      token = generateUnguessableToken(found.existingTokens);
      issuedAtVal = now;
      if (cols.token !== -1) certSheet.getRange(rowNum, cols.token + 1).setValue(token);
      if (cols.generatedAt !== -1) certSheet.getRange(rowNum, cols.generatedAt + 1).setValue(issuedAtVal);
    }
    if (cols.tier !== -1 && metrics.existingTierRaw !== metrics.tier) {
      certSheet.getRange(rowNum, cols.tier + 1).setValue(metrics.tier);
    }
    if (cols.position !== -1 && metrics.position && String(row[cols.position] || "").trim() !== metrics.position) {
      certSheet.getRange(rowNum, cols.position + 1).setValue(metrics.position);
    }
    if (cols.downloads !== -1) {
      const prevDl = parseInt(row[cols.downloads], 10) || 0;
      certSheet.getRange(rowNum, cols.downloads + 1).setValue(prevDl + 1).setNumberFormat("0");
    }

    SpreadsheetApp.flush();

    const issuedIso = issuedAtVal instanceof Date ? issuedAtVal.toISOString() : now.toISOString();
    const feedbackSubmitted = hasFeedbackForUsn(ss, usn);

    return createJsonResponse({
      status: "success",
      feedbackSubmitted: feedbackSubmitted,
      certificate: {
        fullName: check.rowName,
        usn: usn,
        branch: branch,
        verifiedBags: metrics.verifiedBags,
        rank: metrics.rank,
        position: metrics.position,
        tier: metrics.tier,
        token: token,
        issuedAt: issuedIso
      }
    });
  }, 25000);
}

function sanitizeSheetCellText(raw, maxLen) {
  let clean = String(raw || "").replace(/[\r\n]+/g, " ").trim();
  if (maxLen && clean.length > maxLen) {
    clean = clean.slice(0, maxLen).trim();
  }
  if (/^[=+\-@]/.test(clean)) {
    clean = "'" + clean;
  }
  return clean;
}

function ensureCanonicalSheet(ss, sheetName, canonicalHeaders) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    return { sheet: sheet, headers: canonicalHeaders.slice() };
  }

  const lastCol = sheet.getLastColumn();
  let headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
    headers = canonicalHeaders.slice();
  } else {
    canonicalHeaders.forEach(function (colName) {
      if (headers.indexOf(colName) === -1) {
        headers.push(colName);
        sheet.getRange(1, headers.length).setValue(colName).setFontWeight("bold").setBackground("#F4EFE6");
      }
    });
  }
  return { sheet: sheet, headers: headers };
}

function ensureFeedbackSheet(ss) {
  return ensureCanonicalSheet(ss, CONFIG.FEEDBACK_SHEET, [
    "Timestamp",
    "USN",
    "Full Name",
    "Branch",
    "Overall Rating",
    "Rating Label",
    "Worked Well",
    "Could Improve",
    "Future Participation (1-5)",
    "Optional Note"
  ]);
}

function ensureAppealsSheet(ss) {
  return ensureCanonicalSheet(ss, CONFIG.APPEALS_SHEET, [
    "Timestamp",
    "USN",
    "Submitted Name",
    "Lookup Status",
    "Lookup Reason",
    "Appeal Message",
    "Review Status"
  ]);
}

function hasFeedbackForUsn(ss, usn) {
  const targetUsn = String(usn || "").trim().toUpperCase();
  if (!targetUsn) return false;

  const fbSheet = ss.getSheetByName(CONFIG.FEEDBACK_SHEET);
  if (!fbSheet || fbSheet.getLastRow() < 2) return false;
  const rows = fbSheet.getDataRange().getValues();
  const headers = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const usnIdx = headers.indexOf("usn");
  if (usnIdx === -1) return false;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][usnIdx] || "").trim().toUpperCase() === targetUsn) {
      return true;
    }
  }
  return false;
}

function handleSubmitFeedback(data) {
  const usn = String(data.usn || "").trim().toUpperCase();
  const overallRating = parseInt(data.overallRating, 10) || 0;
  const ratingLabel = String(data.ratingLabel || "").trim();
  const workedWellList = Array.isArray(data.workedWell)
    ? data.workedWell.map(function (v) { return sanitizeSheetCellText(v, 180); }).filter(Boolean)
    : [];
  const couldImproveList = Array.isArray(data.couldImprove)
    ? data.couldImprove.map(function (v) { return sanitizeSheetCellText(v, 180); }).filter(Boolean)
    : [];
  const futureLikelihood = parseInt(data.futureLikelihood, 10) || 0;
  const optionalNote = sanitizeSheetCellText(data.optionalNote || "", 150);

  if (!usn) {
    return createJsonResponse({ status: "error", message: "Verified USN is required." });
  }
  if (overallRating < 1 || overallRating > 5) {
    return createJsonResponse({ status: "error", message: "Please select an overall experience rating (1-5)." });
  }
  if (workedWellList.length === 0) {
    return createJsonResponse({ status: "error", message: "Please select at least one aspect that worked well." });
  }
  if (overallRating <= 3 && couldImproveList.length === 0) {
    return createJsonResponse({ status: "error", message: "Please select at least one area that could be improved." });
  }
  if (futureLikelihood < 1 || futureLikelihood > 5) {
    return createJsonResponse({ status: "error", message: "Please select how likely you are to join another initiative (1-5)." });
  }

  // Check verified registration + eligibility before acquiring lock

  return withScriptLock(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const certSheet = ss.getSheetByName(CONFIG.CERTIFICATES_SHEET);
    if (!certSheet || certSheet.getLastRow() < 2) {
      return createJsonResponse({ status: "error", code: "UNVERIFIED", message: "Certificate record not found for USN " + usn + "." });
    }

    const certRows = certSheet.getDataRange().getValues();
    const cols = buildCertHeaderIndexMap(certRows[0]);
    let verifiedRow = null;
    for (let i = 1; i < certRows.length; i++) {
      const rowUsn = cols.usn !== -1 ? String(certRows[i][cols.usn] || "").trim().toUpperCase() : "";
      if (rowUsn === usn) {
        verifiedRow = certRows[i];
        break;
      }
    }

    const rowStatus = verifiedRow && cols.status !== -1 ? String(verifiedRow[cols.status] || "").trim() : "";
    if (!verifiedRow || !isApprovedCertificateStatus(rowStatus)) {
      return createJsonResponse({ status: "error", code: "UNVERIFIED", message: "Feedback can only be submitted for verified participants." });
    }

    const fbSetup = ensureFeedbackSheet(ss);
    const fbSheet = fbSetup.sheet;
    const fbHeaders = fbSetup.headers;

    // Prevent duplicate feedback rows per USN
    if (hasFeedbackForUsn(ss, usn)) {
      return createJsonResponse({
        status: "success",
        duplicate: true,
        message: "Thank you for being part of it."
      });
    }

    const ratingNames = {
      5: "Excellent - exceeded expectations",
      4: "Very good - thoroughly enjoyed it",
      3: "Good - met expectations",
      2: "Fair - some aspects could improve",
      1: "Poor - several aspects need attention"
    };

    const fullName = cols.name !== -1 ? String(verifiedRow[cols.name] || "").trim() : "";
    const branch = cols.branch !== -1 ? String(verifiedRow[cols.branch] || "").trim() : "";

    const rowDataMap = {
      "Timestamp": new Date(),
      "USN": usn,
      "Full Name": fullName,
      "Branch": branch,
      "Overall Rating": overallRating,
      "Rating Label": ratingLabel || ratingNames[overallRating] || String(overallRating),
      "Worked Well": workedWellList.join(", "),
      "Could Improve": overallRating <= 3 ? couldImproveList.join(", ") : "",
      "Future Participation (1-5)": futureLikelihood,
      "Optional Note": optionalNote
    };

    const orderedRow = fbHeaders.map(function (col) {
      return rowDataMap.hasOwnProperty(col) ? rowDataMap[col] : "";
    });
    fbSheet.appendRow(orderedRow);

    const lastRow = fbSheet.getLastRow();
    ["Overall Rating", "Future Participation (1-5)"].forEach(function (numCol) {
      const idx = fbHeaders.indexOf(numCol);
      if (idx !== -1 && lastRow > 1) {
        fbSheet.getRange(lastRow, idx + 1).setNumberFormat("0");
      }
    });

    SpreadsheetApp.flush();

    return createJsonResponse({
      status: "success",
      duplicate: false,
      message: "Thank you for being part of it."
    });
  }, 25000);
}

function handleSubmitAppeal(data) {
  const usn = String(data.usn || "").trim().toUpperCase();
  const submittedName = sanitizeSheetCellText(data.fullName || "", 120);
  const lookupStatus = sanitizeSheetCellText(data.lookupStatus || "UNAVAILABLE", 40);
  const lookupReason = sanitizeSheetCellText(data.lookupReason || "", 240);
  const appealMessage = sanitizeSheetCellText(data.appealMessage || "", 500);

  if (!usn || !/^[0-9A-Z]{8,14}$/.test(usn)) {
    return createJsonResponse({
      status: "error",
      message: "Valid USN is required to file an appeal."
    });
  }
  if (!appealMessage || appealMessage.length < 5) {
    return createJsonResponse({
      status: "error",
      message: "Please share a short explanation (at least 5 characters) for your appeal."
    });
  }

  return withScriptLock(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const appealSetup = ensureAppealsSheet(ss);
    const appealSheet = appealSetup.sheet;
    const appealHeaders = appealSetup.headers;

    // Prevent repeat spam from the same USN if an appeal row is already logged
    if (appealSheet.getLastRow() >= 2) {
      const existingRows = appealSheet.getDataRange().getValues();
      const usnColIdx = appealHeaders.map(function (h) { return String(h).trim().toLowerCase(); }).indexOf("usn");
      if (usnColIdx !== -1) {
        for (let i = 1; i < existingRows.length; i++) {
          if (String(existingRows[i][usnColIdx] || "").trim().toUpperCase() === usn) {
            return createJsonResponse({
              status: "success",
              duplicate: true,
              message: "An appeal for USN " + usn + " is already recorded for organizer review."
            });
          }
        }
      }
    }

    const rowDataMap = {
      "Timestamp": new Date(),
      "USN": usn,
      "Submitted Name": submittedName,
      "Lookup Status": lookupStatus,
      "Lookup Reason": lookupReason,
      "Appeal Message": appealMessage,
      "Review Status": "PENDING"
    };

    const orderedRow = appealHeaders.map(function (col) {
      return rowDataMap.hasOwnProperty(col) ? rowDataMap[col] : "";
    });
    appealSheet.appendRow(orderedRow);
    SpreadsheetApp.flush();

    return createJsonResponse({
      status: "success",
      duplicate: false,
      message: "Appeal submitted for review. Updates will be sent to your college email-id if verified."
    });
  }, 25000);
}

function handleVerifyCertificate(data) {
  const token = String(data.token || "").trim().toUpperCase();
  if (!token) {
    return createJsonResponse({ status: "success", valid: false });
  }

  const cachedVerify = readScriptCacheJson("cert_tok_" + token);
  if (cachedVerify) {
    return createJsonResponse(cachedVerify);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const certSheet = ss.getSheetByName(CONFIG.CERTIFICATES_SHEET);
  if (!certSheet || certSheet.getLastRow() < 2) {
    return createJsonResponse({ status: "success", valid: false });
  }

  const rows = certSheet.getDataRange().getValues();
  const cols = buildCertHeaderIndexMap(rows[0]);
  if (cols.token === -1) {
    return createJsonResponse({ status: "success", valid: false });
  }

  for (let i = 1; i < rows.length; i++) {
    const rowToken = String(rows[i][cols.token] || "").trim().toUpperCase();
    if (rowToken !== token) continue;

    const rowStatus = cols.status !== -1 ? String(rows[i][cols.status] || "").trim() : "";
    if (!isApprovedCertificateStatus(rowStatus)) {
      return createJsonResponse({ status: "success", valid: false, reason: "revoked" });
    }

    const metrics = resolveRowCertMetrics(rows[i], cols);
    const issuedVal = cols.generatedAt !== -1 ? rows[i][cols.generatedAt] : null;

    // Return verification details using opaque token — never expose raw USN in public verification API
    const payload = {
      status: "success",
      valid: true,
      certificate: {
        fullName: cols.name !== -1 ? String(rows[i][cols.name] || "").trim() : "",
        branch: cols.branch !== -1 ? String(rows[i][cols.branch] || "").trim() : "",
        verifiedBags: metrics.verifiedBags,
        rank: metrics.rank,
        position: metrics.position,
        tier: metrics.tier,
        token: rowToken,
        issuedAt: issuedVal instanceof Date ? issuedVal.toISOString() : ""
      }
    };
    writeScriptCacheJson("cert_tok_" + token, payload, 120);
    return createJsonResponse(payload);
  }

  return createJsonResponse({ status: "success", valid: false });
}

function formatIstDateKey(dateObj) {
  return Utilities.formatDate(dateObj, "Asia/Kolkata", "yyyy-MM-dd");
}

function formatIstDateLabel(dateObj) {
  return Utilities.formatDate(dateObj, "Asia/Kolkata", "dd MMM yyyy");
}

function appendDateTaggedEntry(existingText, legacyDateLabel, currentDateLabel, newValue) {
  const cleanExisting = String(existingText || "").trim();
  const taggedNew = "[" + currentDateLabel + "] " + newValue;
  if (!cleanExisting) return taggedNew;
  const normalizedExisting = cleanExisting.indexOf("[") === 0
    ? cleanExisting
    : ("[" + legacyDateLabel + "] " + cleanExisting);
  return normalizedExisting + "\n" + taggedNew;
}

function applyClickableLinks(range, cellText) {
  const text = String(cellText || "");
  if (!text) return;

  const urlRegex = /https?:\/\/\S+/g;
  const builder = SpreadsheetApp.newRichTextValue().setText(text);
  let hasUrl = false;
  let match;

  while ((match = urlRegex.exec(text)) !== null) {
    hasUrl = true;
    builder.setLinkUrl(match.index, match.index + match[0].length, match[0]);
  }

  if (hasUrl) {
    range.setRichTextValue(builder.build());
  }
}

function getOrCreateUploadsFolder(folderName) {
  const folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(folderName);
}

function createJsonResponse(data) {
  const output = ContentService.createTextOutput(JSON.stringify(data));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
