# Plastic-Free Kadalekayi Parishe 2026
**Organized by RNSIT MUNSoc • Bengaluru**

> *“Turning old newspapers into eco-friendly carry bags for Bengaluru’s beloved 500-year-old groundnut fair.”*

[![Website Status](https://img.shields.io/badge/Status-Active-274733?style=flat-square)](#)
[![Brand](https://img.shields.io/badge/Brand-RNSIT%20MUNSoc-724424?style=flat-square)](#)
[![Theme](https://img.shields.io/badge/Theme-Sustainable%20Heritage-A0522D?style=flat-square)](#)

---

##  Overview

**Plastic-Free Kadalekayi Parishe 2026** is a responsive, art-directed single-page cultural campaign website built for **RNSIT MUNSoc**. The campaign mobilizes campus students to replace single-use plastic carry bags at Bengaluru's historic Basavanagudi Kadalekayi Parishe with durable, handmade newspaper bags distributed directly to groundnut farmers and street vendors.

- **Date & Time:** December 2, 2026 • 4:30 PM onwards
- **Venue:** Mechanical Block Quadrangle, RNSIT, Channasandra, Bengaluru
- **Host Society:** RNSIT MUNSoc (Model United Nations Society)
- **UN SDGs:** Aligned with SDG 11 (Sustainable Cities), SDG 12 (Responsible Consumption & Production), and SDG 17 (Partnerships for the Goals)
- **Official Recognition:** All registered student participants who successfully complete the bag-making activity receive official **RNSIT MUNSoc Certificates of Participation**.

---

##  Cultural Art Direction & Design

Unlike generic tech-event landing pages, the design is inspired by vintage Bengaluru cultural handbills, Kannada newspaper gazettes, and natural materials:

- **Earthy Color Palette:** Warm cream (`#FAF6EE`), deep ink-black (`#1C1713`), roasted peanut-shell brown (`#54250C`), subtle terracotta (`#B24323`), and botanical leaf-green (`#1A472A`).
- **Interactive Rolling Peanut Hero Title:**
  - An illustrated groundnut smoothly rolls from left to right across the title, dynamically wiping the English title (**`Kadalekayi Parishe`** in deep black ink) into the authentic Kannada script (**`ಕಡಲೆಕಾಯಿ ಪರಿಷೆ`** in rich roasted groundnut brown).
  - After pausing for reading, the peanut rolls smoothly back from right to left, restoring the English title.
  - Zero layout shift (0 CLS) using synchronized CSS `clip-path` masks and GPU-accelerated motion.
- **Integrated Background Artwork:**
  - Faint, respectful illustration of the historic **Sri Big Bull Temple (Nandi)** blended softly behind *The Initiative* section (`0.09` opacity, `mix-blend-mode: multiply`), maintaining 100% text readability.
  - Traditional **Bengaluru groundnut vendor** sitting cross-legged on a banana leaf with brass scale and roasted peanuts, pinned with a tactile interactive peanut paperpin.
  - Continuous 4-step **bag folding illustration sequence** visualizing the student activity without boxed cards.
- **Handcrafted Newspaper Bag Registration Panel:**
  - Designed as an authentic handmade newspaper carry bag with golden roasted groundnuts overflowing from the top cuff.
  - Features vintage Kannada newsprint columns, folded creases, an interactive vibrating peanut paperpin, and a green letterpress stamp (`ಪರಿಷೆ • RNSIT MUNSoc • 2026`).
  - Mobile-optimized compact form layout (USN & Semester grouped side-by-side) for fast, seamless submission.

---

##  Repository Structure

```
.
├── index.html                  # Accessible, responsive semantic single-page layout
├── styles.css                  # Art-directed editorial styles, fluid type & keyframes
├── app.js                      # Client validation, touch interactions & sheet integration
├── google-apps-script.js       # Production backend script for Google Sheets & Drive
├── README.md                   # Project documentation
├── .gitignore                  # Git exclusions
└── assets/
    ├── munsoc-logo.jpg         # Official RNSIT MUNSoc circular emblem
    ├── hero-vendor.jpg         # Traditional Bengaluru groundnut vendor illustration
    ├── bull-temple-story.jpg   # Integrated background artwork of Basavanagudi Bull Temple
    ├── bull-temple.jpg         # Historic Bull Temple location photo
    ├── paper-folding-story-v2.jpg # Continuous 4-step bag-making visual sequence
    ├── newspaper-bag-bg.svg    # Handcrafted newsprint vector pattern for registration card
    ├── peanuts-top-transparent.png # Golden roasted peanuts crown for open paper bag
    ├── groundnuts-scatter.jpg  # Botanical peanut motifs
    └── paper-bag.jpg           # Event favicon & paper bag texture
```

---

##  Registration & Verification

### 1. Participant Registration (Public Form)
Students register directly via the handcrafted newspaper bag panel:
- **Full Name** (text)
- **USN** (formatted & validated, e.g. `1IB25CS205`)
- **Department** (text)
- **Semester** (dropdown: 1, 3, 5, 7)
- **Email Address** (email format)
- **Phone Number** (10-digit mobile number)

Records are validated in real-time, prevented from duplicate USN registrations, and synced securely to Google Sheets.

### 2. Event Photo Booth Verification (QR Code Workflow)
During the physical event at the quadrangle, volunteers access the photo booth verification view via QR code link (`?action=submit`):
- Verifies bag count (minimum 3 bags completed).
- Captures/uploads participant photo with stamped paper bags.
- Automatically records and qualifies participant for the official **RNSIT MUNSoc Certificate of Participation**.

---

##  Google Sheets Backend Setup

1. Open [Google Sheets](https://sheets.new) and create a sheet named `Plastic-Free Kadalekayi Parishe 2026 Data`.
2. Go to **Extensions > Apps Script**.
3. Paste the code from [`google-apps-script.js`](./google-apps-script.js).
4. Click **Deploy > New deployment**:
   - **Type:** Web app
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. Copy the deployed Web App URL (ending in `/exec`) and paste it into [`app.js`](./app.js) under `CONFIG.APPS_SCRIPT_URL`.

---

##  Running Locally

You can serve the static website with any local HTTP server:

```powershell
# Using Python
python -m http.server 8085

# Or using Node.js
npx serve -l 8085
```

Open **[http://localhost:8085](http://localhost:8085)** in any browser.

---

##  Credits & Host

Hosted with pride by **RNSIT MUNSoc** (Model United Nations Society, R.N.S. Institute of Technology, Bengaluru).

*Dedicated to keeping Bengaluru's oldest fair green, sustainable, and plastic-free.*
