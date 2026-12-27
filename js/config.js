// ============================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP - CONFIGURATION
// ============================================================
// After deploying backend/Code.gs in Google Apps Script,
// paste your Web App URL below (inside the quotes), OR enter
// it directly in the website under Settings -> Google Sheets Sync.

window.KALANJALI_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwU8OQTRFENMoaa8Ma_WcOv1JE_ccEZZQKLGt6h4I_xOiz5XL99YW1RsNkT-oyO_bLnBA/exec", // Example: "https://script.google.com/macros/s/AKfycb.../exec"
  BOUTIQUE_NAME: "Kalanjali Fashion Designer",
  BOUTIQUE_SUBTITLE: "Boutique Tailoring Management",
  BOUTIQUE_PHONE: "",
  WHATSAPP_COUNTRY_CODE: "91",
  CURRENCY: "₹",
  AUTO_REFRESH_MS: 45000, // Auto-sync every 45 seconds when connected

  STAGES: ["Placed", "Cutting", "Stitching", "Trial", "Ready", "Delivered"],

  STYLE_TAGS: [
    "Boat Neck",
    "Back Hook",
    "Front Hook",
    "Gold Piping",
    "Padded",
    "Tassels",
    "Maggam Work",
    "Elbow Sleeve",
    "Puff Sleeve",
    "Dori Back",
    "Princess Cut",
    "Lining"
  ],

  GARMENT_TEMPLATES: {
    "Saree Blouse": [
      { key: "length", label: "Length" },
      { key: "chest", label: "Chest" },
      { key: "waist", label: "Waist" },
      { key: "shoulder", label: "Shoulder" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "armhole", label: "Armhole" },
      { key: "front_neck", label: "Front Neck" },
      { key: "back_neck", label: "Back Neck" },
      { key: "apex", label: "Apex / Dot Point" }
    ],
    "Kurti": [
      { key: "length", label: "Full Length" },
      { key: "chest", label: "Chest" },
      { key: "waist", label: "Waist" },
      { key: "hip", label: "Hip" },
      { key: "shoulder", label: "Shoulder" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "armhole", label: "Armhole" },
      { key: "front_neck", label: "Front Neck" },
      { key: "back_neck", label: "Back Neck" }
    ],
    "Salwar": [
      { key: "top_length", label: "Top Length" },
      { key: "chest", label: "Chest" },
      { key: "waist", label: "Waist" },
      { key: "hip", label: "Hip" },
      { key: "bottom_length", label: "Bottom Length" },
      { key: "thigh", label: "Thigh" },
      { key: "knee", label: "Knee" },
      { key: "mohri", label: "Ankle / Mohri" },
      { key: "sleeve_length", label: "Sleeve Length" }
    ],
    "Lehenga": [
      { key: "skirt_length", label: "Skirt Length" },
      { key: "waist", label: "Skirt Waist" },
      { key: "hip", label: "Hip" },
      { key: "blouse_length", label: "Choli Length" },
      { key: "chest", label: "Chest" },
      { key: "shoulder", label: "Shoulder" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "front_neck", label: "Front Neck" },
      { key: "back_neck", label: "Back Neck" }
    ],
    "Dress": [
      { key: "full_length", label: "Full Length" },
      { key: "bodice_length", label: "Bodice Length" },
      { key: "chest", label: "Chest" },
      { key: "waist", label: "Waist" },
      { key: "hip", label: "Hip" },
      { key: "shoulder", label: "Shoulder" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "armhole", label: "Armhole" },
      { key: "neck_depth", label: "Neck Depth" }
    ]
  }
};
