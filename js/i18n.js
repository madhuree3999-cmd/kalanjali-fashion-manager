window.KALANJALI_I18N = {
  en: {
    height: "Height", full_shoulder: "Full Shoulder", back_neck_height: "Back Neck Height",
    front_neck_height: "Front Neck Height", bust_point_center: "Bust Point Center",
    upper_chest: "Upper Chest", center_chest: "Center Chest", waist: "Waist", hip: "Hip",
    sleeve_length: "Sleeve Length", sleeve_round: "Sleeve Loose", mid_sleeve_loose: "Mid Sleeve Loose", chudi_length: "Chudi Length", chudi_loose: "Chudi Loose", arm_round: "Arm Round",
    shoulder_finishing: "Shoulder Finishing", armhole: "Armhole", cloth_normal: "Cloth Normal",
    cloth_model: "Cloth Model", measurement_ref: "Measurement Reference", slit_open: "Side Slit",
    bottom_length: "Bottom Length", thigh: "Thigh Round", knee: "Knee Round", mohri: "Ankle / Mohri",
    skirt_length: "Skirt Length", skirt_waist: "Skirt Waist", bodice_length: "Bodice Length",
    Placed: "Placed", Cutting: "Cutting", "Maggam / Work": "Maggam / Work",
    Stitching: "Stitching", "Ironing & Finishing": "Ironing & Finishing", Ready: "Ready", Delivered: "Delivered"
  },
  te: {
    height: "పొడవు (Height)", full_shoulder: "పూర్తి భుజం (Full Shoulder)",
    back_neck_height: "వెనుక మెడ లోతు (Back Neck)", front_neck_height: "ముందు మెడ లోతు (Front Neck)",
    bust_point_center: "డాట్ పాయింట్ (Bust Point)", upper_chest: "పై ఛాతీ (Upper Chest)",
    center_chest: "మధ్య ఛాతీ (Center Chest)", waist: "నడుము (Waist)", hip: "హిప్ (Hip)",
    sleeve_length: "చేతుల పొడవు (Sleeve Len)", sleeve_round: "చేతుల లూజ్", mid_sleeve_loose: "మధ్య చేతుల లూజ్", chudi_length: "చుడీ పొడవు", chudi_loose: "చుడీ లూజ్",
    arm_round: "చంక రౌండ్ (Arm Round)", shoulder_finishing: "భుజం ఫినిషింగ్ (Shoulder)",
    armhole: "ఆర్మ్ హోల్ (Armhole)", cloth_normal: "సాధారణ క్లాత్", cloth_model: "మోడల్ క్లాత్",
    measurement_ref: "కొలత రిఫరెన్స్", bottom_length: "ప్యాంట్ పొడవు", thigh: "తొడ రౌండ్",
    knee: "మోకాలు", mohri: "కింది భాగం", skirt_length: "లెహంగా పొడవు", skirt_waist: "లెహంగా నడుము",
    Placed: "ఆర్డర్ నమోదు", Cutting: "కటింగ్", "Maggam / Work": "మగ్గం / వర్క్",
    Stitching: "కుట్టుపని", "Ironing & Finishing": "ఐరనింగ్ & ఫినిషింగ్", Ready: "సిద్ధంగా ఉంది", Delivered: "డెలివరీ అయింది"
  },
  hi: {
    height: "लंबाई (Height)", full_shoulder: "पूरा कंधा (Full Shoulder)",
    back_neck_height: "पीछे का गला (Back Neck)", front_neck_height: "आगे का गला (Front Neck)",
    bust_point_center: "डॉट पॉइंट (Bust Point)", upper_chest: "अपर चेस्ट (Upper Chest)",
    center_chest: "सेंटर चेस्ट (Center Chest)", waist: "कमर (Waist)", hip: "हिप (Hip)",
    sleeve_length: "आस्तीन लंबाई (Sleeve)", sleeve_round: "आस्तीन लूज", mid_sleeve_loose: "मिड स्लीव लूज", chudi_length: "चूड़ी लंबाई", chudi_loose: "चूड़ी लूज",
    arm_round: "बांह गोलाई (Arm Round)", shoulder_finishing: "कंधा फिनिशिंग",
    armhole: "आर्महोल (Armhole)", cloth_normal: "नॉर्मल कपड़ा", cloth_model: "मॉडल कपड़ा",
    measurement_ref: "माप संदर्भ", bottom_length: "सलवार लंबाई", thigh: "जांघ गोलाई",
    knee: "घुटना", mohri: "मोहरी", skirt_length: "लहंगा लंबाई", skirt_waist: "लहंगा कमर",
    Placed: "ऑर्डर दर्ज", Cutting: "कटिंग", "Maggam / Work": "मग्गम / वर्क",
    Stitching: "सिलाई", "Ironing & Finishing": "आयरनिंग & फिनिशिंग", Ready: "तैयार है", Delivered: "डिलीवर हो गया"
  }
};
window.tLabel = function(key, fallback) {
  const lang = localStorage.getItem("kalanjali_lang") || "en";
  return (window.KALANJALI_I18N[lang] && window.KALANJALI_I18N[lang][key]) || fallback || key;
};
