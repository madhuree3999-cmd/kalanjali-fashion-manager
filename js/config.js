// ============================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP — CONFIGURATION
// ============================================================
// Paste your deployed Google Apps Script Web App URL below,
// OR configure it inside the app under the top-right Sync badge.

window.KALANJALI_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwU8OQTRFENMoaa8Ma_WcOv1JE_ccEZZQKLGt6h4I_xOiz5XL99YW1RsNkT-oyO_bLnBA/exec", // Example: "https://script.google.com/macros/s/AKfycb.../exec"
  BOUTIQUE_NAME: "Kalanjali Fashion Designer",
  BOUTIQUE_SUBTITLE: "Boutique & Tailoring Workspace",
  BOUTIQUE_PHONE: "", // Optional: 10-digit shop WhatsApp number shown on customer tracking page
  BOUTIQUE_ADDRESS: "", // Optional: Shop address shown on customer tracking page & print slips
  WHATSAPP_COUNTRY_CODE: "91",
  CURRENCY: "₹",
  DAILY_CAPACITY_LIMIT: 8, // Shows a smart warning if more than 8 orders are due on the same day
  AUTO_REFRESH_MS: 60000, // Silent background sync every 60 seconds

  STAGES: ["Placed", "Cutting", "Stitching", "Trial", "Ready", "Delivered"],

  DELIVERY_SCHEDULES: [
    { id: "custom", label: "Custom Date", days: null, charge: 0 },
    { id: "standard", label: "Standard (5 Days)", days: 5, charge: 0 },
    { id: "express", label: "Express / Urgent (2 Days)", days: 2, charge: 150 },
    { id: "sameday", label: "Same Day Urgent", days: 0, charge: 300 }
  ],

  DEFAULT_CATEGORIES: [
    "Blouse",
    "Kurti",
    "Salwar",
    "Lehenga",
    "Saree Services",
    "Dress"
  ],

  DEFAULT_PRODUCTS: [
    { id: "PRD-1", category: "Blouse", name: "4 Dot Blouse", rate: 600 },
    { id: "PRD-2", category: "Blouse", name: "Lining Blouse", rate: 750 },
    { id: "PRD-3", category: "Blouse", name: "Princess Cut Blouse", rate: 900 },
    { id: "PRD-4", category: "Blouse", name: "Boat Neck / Designer Blouse", rate: 1100 },
    { id: "PRD-5", category: "Blouse", name: "Maggam / Bridal Blouse", rate: 2500 },
    { id: "PRD-6", category: "Kurti", name: "Simple Kurti", rate: 550 },
    { id: "PRD-7", category: "Kurti", name: "Lining Kurti", rate: 750 },
    { id: "PRD-8", category: "Kurti", name: "Anarkali Suit", rate: 1600 },
    { id: "PRD-9", category: "Salwar", name: "Salwar Kameez (Normal)", rate: 850 },
    { id: "PRD-10", category: "Salwar", name: "Kurti with Palazzo", rate: 1100 },
    { id: "PRD-11", category: "Lehenga", name: "Lehenga Choli (Standard)", rate: 2500 },
    { id: "PRD-12", category: "Lehenga", name: "Bridal Lehenga Set", rate: 4500 },
    { id: "PRD-13", category: "Saree Services", name: "Saree Fall & Pico Only", rate: 150 },
    { id: "PRD-14", category: "Dress", name: "Long Gown / Frock", rate: 1500 }
  ],

  DEFAULT_ADDONS: [
    { id: "ADN-1", name: "Pico", rate: 50 },
    { id: "ADN-2", name: "Fall", rate: 100 },
    { id: "ADN-3", name: "Fall & Pico Combo", rate: 140 },
    { id: "ADN-4", name: "Cotton Lining", rate: 70 },
    { id: "ADN-5", name: "Crepe / Silk Lining", rate: 120 },
    { id: "ADN-6", name: "Padded Cups", rate: 150 },
    { id: "ADN-7", name: "Gold Piping", rate: 80 },
    { id: "ADN-8", name: "Tassels / Latkans", rate: 150 },
    { id: "ADN-9", name: "Dori Back", rate: 50 },
    { id: "ADN-10", name: "Concealed Side Zip", rate: 70 },
    { id: "ADN-11", name: "Boat Neck Finish", rate: 100 },
    { id: "ADN-12", name: "Maggam Border / Finishing", rate: 250 }
  ],

  // Exact Juvee-style body measurement templates
  MEASUREMENT_TEMPLATES: {
    "Blouse": [
      { key: "height", label: "Height" },
      { key: "full_shoulder", label: "Full Shoulder" },
      { key: "back_neck_height", label: "Back Neck Height" },
      { key: "front_neck_height", label: "Front Neck Height" },
      { key: "bust_point_center", label: "Bust Point Center" },
      { key: "upper_chest", label: "Upper Chest" },
      { key: "center_chest", label: "Center Chest" },
      { key: "waist", label: "Waist" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "sleeve_round", label: "Sleeve Round" },
      { key: "arm_round", label: "Arm Round" },
      { key: "shoulder_finishing", label: "Shoulder Finishing" },
      { key: "armhole", label: "Armhole / Deep Arm Round" },
      { key: "cloth_normal", label: "Cloth Normal" },
      { key: "cloth_model", label: "Cloth Model" },
      { key: "measurement_ref", label: "Measurement Reference", placeholder: "e.g. 4 Dot Blouse" }
    ],
    "Kurti": [
      { key: "height", label: "Full Length" },
      { key: "full_shoulder", label: "Full Shoulder" },
      { key: "upper_chest", label: "Upper Chest" },
      { key: "center_chest", label: "Center Chest" },
      { key: "waist", label: "Waist" },
      { key: "hip", label: "Hip" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "sleeve_round", label: "Sleeve Round" },
      { key: "arm_round", label: "Arm Round" },
      { key: "front_neck_height", label: "Front Neck Height" },
      { key: "back_neck_height", label: "Back Neck Height" },
      { key: "slit_open", label: "Side Slit / Cut" }
    ],
    "Salwar": [
      { key: "height", label: "Top Length" },
      { key: "full_shoulder", label: "Full Shoulder" },
      { key: "center_chest", label: "Chest" },
      { key: "waist", label: "Waist" },
      { key: "hip", label: "Hip" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "sleeve_round", label: "Sleeve Round" },
      { key: "arm_round", label: "Arm Round" },
      { key: "bottom_length", label: "Bottom Length" },
      { key: "thigh", label: "Thigh Round" },
      { key: "knee", label: "Knee Round" },
      { key: "mohri", label: "Ankle / Mohri" }
    ],
    "Lehenga": [
      { key: "skirt_length", label: "Skirt Length" },
      { key: "skirt_waist", label: "Skirt Waist" },
      { key: "hip", label: "Hip" },
      { key: "height", label: "Choli Height" },
      { key: "full_shoulder", label: "Full Shoulder" },
      { key: "upper_chest", label: "Upper Chest" },
      { key: "center_chest", label: "Center Chest" },
      { key: "waist", label: "Choli Waist" },
      { key: "bust_point_center", label: "Bust Point Center" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "sleeve_round", label: "Sleeve Round" },
      { key: "arm_round", label: "Arm Round" },
      { key: "front_neck_height", label: "Front Neck Height" },
      { key: "back_neck_height", label: "Back Neck Height" }
    ],
    "Dress": [
      { key: "height", label: "Full Gown Length" },
      { key: "bodice_length", label: "Bodice / Yoke Length" },
      { key: "full_shoulder", label: "Full Shoulder" },
      { key: "upper_chest", label: "Upper Chest" },
      { key: "center_chest", label: "Center Chest" },
      { key: "waist", label: "Waist" },
      { key: "hip", label: "Hip" },
      { key: "sleeve_length", label: "Sleeve Length" },
      { key: "sleeve_round", label: "Sleeve Round" },
      { key: "arm_round", label: "Arm Round" },
      { key: "front_neck_height", label: "Front Neck" },
      { key: "back_neck_height", label: "Back Neck" }
    ],
    "Saree Services": [
      { key: "saree_count", label: "Number of Sarees" },
      { key: "fall_color", label: "Fall Shade / Color" },
      { key: "measurement_ref", label: "Reference Note" }
    ]
  }
};
