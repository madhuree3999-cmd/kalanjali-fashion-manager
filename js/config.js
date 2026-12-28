// ============================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP — CONFIGURATION v8.0
// ============================================================
window.KALANJALI_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwU8OQTRFENMoaa8Ma_WcOv1JE_ccEZZQKLGt6h4I_xOiz5XL99YW1RsNkT-oyO_bLnBA/exec", // Paste deployed Google Apps Script Web App URL (ends in /exec)
  BOUTIQUE_NAME: "Kalanjali Fashion Designer",
  BOUTIQUE_SUBTITLE: "Bespoke Boutique & Tailoring Studio",
  BOUTIQUE_PHONE: "", // Optional: 10-digit Owner WhatsApp number
  BOUTIQUE_ADDRESS: "",
  WHATSAPP_COUNTRY_CODE: "91",
  CURRENCY: "₹",
  DAILY_CAPACITY_LIMIT: 8,
  DEFAULT_LUNCH_BREAK_MINS: 60,
  DEFAULT_CUTTING_HOURLY_RATE: 100,
  DEFAULT_MONTHLY_SALARY: 12000,
  AUTO_REFRESH_MS: 30000,

  // Master Production Board Stages (customizable inside Products & Add-ons)
  DEFAULT_WORKFLOW_STAGES: [
    { id: "Placed", label: "Placed", locked: true, role_hint: "" },
    { id: "Cutting", label: "Cutting", locked: false, role_hint: "Cutting" },
    { id: "Maggam / Work", label: "Maggam / Work", locked: false, role_hint: "Maggam" },
    { id: "Stitching", label: "Stitching", locked: false, role_hint: "Stitch" },
    { id: "Ironing & Finishing", label: "Ironing & Finishing", locked: false, role_hint: "Ironing" },
    { id: "Ready", label: "Ready", locked: true, role_hint: "" },
    { id: "Delivered", label: "Delivered", locked: true, role_hint: "" }
  ],

  DEFAULT_EMPLOYEE_ROLES: [
    "Owner",
    "Front Desk",
    "Receptionist",
    "Helper",
    "Cutting Master",
    "Stitching Master",
    "Tailor",
    "Maggam / Karigar",
    "Ironing & Finishing"
  ],

  DELIVERY_SCHEDULES: [
    { id: "custom", label: "Custom Date", days: null, charge: 0 },
    { id: "standard", label: "Standard (5 Days)", days: 5, charge: 0 },
    { id: "express", label: "Express / Urgent (2 Days)", days: 2, charge: 150 },
    { id: "sameday", label: "Same Day Urgent", days: 0, charge: 300 }
  ],

  DEFAULT_CATEGORIES: ["Blouse", "Kurti", "Salwar", "Lehenga", "Saree Services", "Dress"],

  DEFAULT_PRODUCTS: [
    { id: "PRD-1", category: "Blouse", name: "4 Dot Blouse", rate: 600, cutting_wage: 80, stitching_wage: 180, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-2", category: "Blouse", name: "Lining Blouse", rate: 750, cutting_wage: 100, stitching_wage: 220, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-3", category: "Blouse", name: "Princess Cut Blouse", rate: 900, cutting_wage: 120, stitching_wage: 260, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-4", category: "Blouse", name: "Boat Neck / Designer Blouse", rate: 1100, cutting_wage: 130, stitching_wage: 320, workflow_stages: ["Placed", "Cutting", "Stitching", "Ironing & Finishing", "Ready", "Delivered"] },
    { id: "PRD-5", category: "Blouse", name: "Maggam / Bridal Blouse", rate: 2500, cutting_wage: 200, stitching_wage: 600, workflow_stages: ["Placed", "Cutting", "Maggam / Work", "Stitching", "Ironing & Finishing", "Ready", "Delivered"] },
    { id: "PRD-6", category: "Kurti", name: "Simple Kurti", rate: 550, cutting_wage: 80, stitching_wage: 170, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-7", category: "Kurti", name: "Lining Kurti", rate: 750, cutting_wage: 100, stitching_wage: 230, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-8", category: "Kurti", name: "Anarkali Suit", rate: 1600, cutting_wage: 180, stitching_wage: 450, workflow_stages: ["Placed", "Cutting", "Stitching", "Ironing & Finishing", "Ready", "Delivered"] },
    { id: "PRD-9", category: "Salwar", name: "Salwar Kameez (Normal)", rate: 850, cutting_wage: 110, stitching_wage: 260, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-10", category: "Salwar", name: "Kurti with Palazzo", rate: 1100, cutting_wage: 130, stitching_wage: 320, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-11", category: "Lehenga", name: "Lehenga Choli (Standard)", rate: 2500, cutting_wage: 250, stitching_wage: 650, workflow_stages: ["Placed", "Cutting", "Stitching", "Ironing & Finishing", "Ready", "Delivered"] },
    { id: "PRD-12", category: "Lehenga", name: "Bridal Lehenga Set", rate: 4500, cutting_wage: 400, stitching_wage: 1100, workflow_stages: ["Placed", "Cutting", "Maggam / Work", "Stitching", "Ironing & Finishing", "Ready", "Delivered"] },
    { id: "PRD-13", category: "Saree Services", name: "Saree Fall & Pico Only", rate: 150, cutting_wage: 0, stitching_wage: 50, workflow_stages: ["Placed", "Stitching", "Ready", "Delivered"] },
    { id: "PRD-14", category: "Dress", name: "Long Gown / Frock", rate: 1500, cutting_wage: 160, stitching_wage: 420, workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"] }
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
      { key: "sleeve_round", label: "Sleeve Round (Loose)" },
      { key: "mid_sleeve_loose", label: "Mid Sleeve Loose" },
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
      { key: "sleeve_round", label: "Sleeve Round (Loose)" },
      { key: "mid_sleeve_loose", label: "Mid Sleeve Loose" },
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
      { key: "sleeve_round", label: "Sleeve Round (Loose)" },
      { key: "mid_sleeve_loose", label: "Mid Sleeve Loose" },
      { key: "arm_round", label: "Arm Round" },
      { key: "chudi_length", label: "Chudi Length" },
      { key: "chudi_loose", label: "Chudi Loose" },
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
      { key: "sleeve_round", label: "Sleeve Round (Loose)" },
      { key: "mid_sleeve_loose", label: "Mid Sleeve Loose" },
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
      { key: "sleeve_round", label: "Sleeve Round (Loose)" },
      { key: "mid_sleeve_loose", label: "Mid Sleeve Loose" },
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
