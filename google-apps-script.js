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
  DRIVE_FOLDER_NAME: "Kadalekayi_Parishe_2026_Uploads",
  LEADERBOARD_MIN_BAGS: 30,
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
    } else {
      return createJsonResponse({
        status: "error",
        message: "Invalid action specified. Supported: register, submit_bags, check_registration, get_leaderboard"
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
function withScriptLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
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

/**
 * 1. REGISTRATION HANDLER
 */
function handleRegistration(data) {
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
