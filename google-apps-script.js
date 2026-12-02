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
  DRIVE_FOLDER_NAME: "Kadalekayi_Parishe_2026_Uploads"
};

/**
 * Health check & status endpoint (GET)
 */
function doGet(e) {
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
    } else {
      return createJsonResponse({
        status: "error",
        message: "Invalid action specified. Supported: register, submit_bags, check_registration"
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
 * 1. REGISTRATION HANDLER
 */
function handleRegistration(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.REGISTRATION_SHEET);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.REGISTRATION_SHEET);
    sheet.appendRow([
      "Timestamp",
      "Full Name",
      "USN",
      "Department",
      "Semester",
      "Email",
      "Phone Number",
      "Status"
    ]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 8).setFontWeight("bold").setBackground("#F4EFE6");
  }

  // Sanitize & Validate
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

  // Check duplicate USN (works even if column position shifts)
  const existingRecord = findRegistrationByUsn(sheet, usn);
  if (existingRecord) {
    return createJsonResponse({
      status: "error",
      code: "DUPLICATE_USN",
      message: "USN " + usn + " is already registered for this event.",
      data: existingRecord
    });
  }

  // Append new registration
  const timestamp = new Date();
  sheet.appendRow([
    timestamp,
    fullName,
    usn,
    department,
    semester,
    email,
    phone,
    "Registered"
  ]);

  return createJsonResponse({
    status: "success",
    message: "Registration successful! Welcome to the initiative.",
    data: { usn: usn, fullName: fullName, semester: semester }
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
 * 2. BAG & PHOTO SUBMISSION HANDLER (FOR PHOTO BOOTH QR CODE)
 */
function handleBagSubmission(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SUBMISSIONS_SHEET);

  const canonicalHeaders = [
    "Timestamp",
    "Full Name",
    "USN",
    "Branch",
    "Semester",
    "Email",
    "Bags Made",
    "Photo Drive Link",
    "Geotag",
    "Heard From",
    "Status"
  ];

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SUBMISSIONS_SHEET);
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, canonicalHeaders.length).setFontWeight("bold").setBackground("#F4EFE6");
  }

  // Ensure existing sheets cleanly support Branch, Semester, Email, Geotag & Heard From without shifting existing rows
  let lastCol = sheet.getLastColumn();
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
    ["Branch", "Semester", "Email", "Geotag", "Heard From"].forEach(function (colName) {
      if (headers.indexOf(colName) === -1) {
        headers.push(colName);
        sheet.getRange(1, headers.length).setValue(colName).setFontWeight("bold").setBackground("#F4EFE6");
      }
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

  // Prevent duplicate submission for the same USN
  const usnColIdx = headers.indexOf("USN");
  if (usnColIdx !== -1 && sheet.getLastRow() > 1) {
    const existingRows = sheet.getDataRange().getValues();
    for (let i = 1; i < existingRows.length; i++) {
      if (String(existingRows[i][usnColIdx]).trim().toUpperCase() === usn) {
        return createJsonResponse({
          status: "error",
          code: "DUPLICATE_SUBMISSION",
          message: "Submission for USN " + usn + " has already been recorded."
        });
      }
    }
  }

  // Upload image to Google Drive
  let fileUrl = "";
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
    const sanitizedFileName = (usn + "_" + new Date().getTime() + "_" + fileName).replace(/[^a-zA-Z0-9_.-]/g, "_");
    const blob = Utilities.newBlob(decodedBytes, mimeType, sanitizedFileName);
    const uploadedFile = driveFolder.createFile(blob);

    try {
      uploadedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {}

    fileUrl = uploadedFile.getUrl();
  } catch (driveErr) {
    return createJsonResponse({
      status: "error",
      message: "Failed to upload photo to Google Drive: " + driveErr.toString()
    });
  }

  const rowMap = {
    "Timestamp": new Date(),
    "Full Name": fullName,
    "USN": usn,
    "Branch": department,
    "Semester": semester,
    "Email": email,
    "Bags Made": bagCount,
    "Photo Drive Link": fileUrl,
    "Geotag": geotagLocation,
    "Heard From": heardFrom,
    "Status": "Pending Manual Verification"
  };

  const orderedRow = headers.map(function (col) {
    return rowMap.hasOwnProperty(col) ? rowMap[col] : "";
  });

  sheet.appendRow(orderedRow);

  // Ensure numeric columns never inherit Date/Time formatting (e.g. 3 -> 02/01/1900)
  const lastRow = sheet.getLastRow();
  ["Bags Made", "Semester"].forEach(function (numCol) {
    const colIdx = headers.indexOf(numCol);
    if (colIdx !== -1 && lastRow > 1) {
      sheet.getRange(2, colIdx + 1, lastRow - 1, 1).setNumberFormat("0");
    }
  });

  return createJsonResponse({
    status: "success",
    message: "Submission saved for manual verification!",
    data: {
      usn: usn,
      fullName: fullName,
      department: department,
      semester: semester,
      email: email,
      bagCount: bagCount,
      fileUrl: fileUrl
    }
  });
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
