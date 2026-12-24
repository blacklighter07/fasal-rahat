/**
 * फसल हानि राहत के नियम: एक ही जगह, स्रोत के साथ।
 *
 * दरें:      म.प्र. शासन, राजस्व विभाग, आदेश क्रमांक 407/सात/शा-8/2023, दिनांक 31-03-2023
 *            (01-03-2023 से प्रभावशील), RBC 6-4 परिशिष्ट-1 एक (क) की तालिका।
 * बाकी नियम: राजस्व पुस्तक परिपत्र खण्ड छः क्रमांक 4 (01-03-2018 से प्रभावशील), कण्डिका 9
 *            और परिशिष्ट-1 एक (ख) के नोट 1 से 4.
 *
 * असली उपयोग से पहले ज़िला राहत शाखा से मिलान ज़रूरी है: बाद का कोई संशोधन यहाँ शामिल नहीं है।
 */

export const CROP_TYPES = {
  varsha: "वर्षा आधारित",
  sinchit: "सिंचित",
  barahmasi_kam: "बारहमासी (बोवाई से 6 माह के भीतर क्षति)",
  barahmasi_adhik: "बारहमासी (बोवाई से 6 माह के बाद क्षति)",
  sabji: "सब्जी, मसाले या ईसबगोल",
} as const;
export type CropType = keyof typeof CROP_TYPES;

export type Band = "none" | "b25" | "b33" | "b50";
export const BAND_LABEL: Record<Band, string> = {
  none: "25% से कम",
  b25: "25 से 33%",
  b33: "33 से 50%",
  b50: "50% से अधिक",
};

type Category = "laghu" | "anya";
export const CATEGORY_LABEL: Record<Category, string> = {
  laghu: "लघु/सीमांत (2 हेक्टेयर तक)",
  anya: "अन्य (2 हेक्टेयर से अधिक)",
};

/** रुपये प्रति हेक्टेयर: [25-33%, 33-50%, 50% से अधिक] */
const RATES: Record<Category, Record<CropType, readonly [number, number, number]>> = {
  laghu: {
    varsha: [5500, 8500, 17000],
    sinchit: [9500, 16000, 32000],
    barahmasi_kam: [9500, 19000, 32000],
    barahmasi_adhik: [16000, 21000, 32000],
    sabji: [19000, 27000, 32000],
  },
  anya: {
    varsha: [5000, 7300, 14600],
    sinchit: [7000, 14500, 29000],
    barahmasi_kam: [7000, 19000, 32000],
    barahmasi_adhik: [13000, 19000, 32000],
    sabji: [15000, 19000, 32000],
  },
};

export const MIN_RELIEF = 5000;
export const MAX_RELIEF = 120000;

export const LIMITS = { tehsildar: 50000, sdo: 400000 } as const;

export function category(holdingHa: number): Category {
  return holdingHa <= 2 ? "laghu" : "anya";
}

/** आदेश में 33 और 50 दोनों खानों में आते हैं। यहाँ 33 को ऊपर वाले और 50 को बीच वाले खाने में रखा है। */
export function band(damagePercent: number): Band {
  if (damagePercent < 25) return "none";
  if (damagePercent < 33) return "b25";
  if (damagePercent <= 50) return "b33";
  return "b50";
}

export type ReliefInput = {
  holdingHa: number;
  cropType: CropType;
  affectedHa: number;
  damagePercent: number;
  /** प्रभावित फसल का अनुमानित मूल्य, यदि दर्ज हो */
  cropValue?: number | null;
};

export type Relief = {
  amount: number;
  rate: number;
  band: Band;
  category: Category;
  /** गणना के कदम, जैसे अधिकारी को समझाए जाएँ */
  steps: string[];
};

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function computeRelief(input: ReliefInput): Relief {
  const cat = category(input.holdingHa);
  const b = band(input.damagePercent);
  if (b === "none") {
    return {
      amount: 0,
      rate: 0,
      band: b,
      category: cat,
      steps: [`क्षति ${input.damagePercent}% है। 25% से कम क्षति पर राहत देय नहीं है।`],
    };
  }

  const rate = RATES[cat][input.cropType][b === "b25" ? 0 : b === "b33" ? 1 : 2];
  let amount = Math.round(rate * input.affectedHa);
  const steps = [
    `श्रेणी: ${CATEGORY_LABEL[cat]}`,
    `दर: ${CROP_TYPES[input.cropType]}, ${BAND_LABEL[b]} क्षति = ${rupees(rate)} प्रति हेक्टेयर`,
    `${rupees(rate)} × ${input.affectedHa} हेक्टेयर = ${rupees(amount)}`,
  ];
  if (input.cropValue && input.cropValue < amount) {
    amount = Math.round(input.cropValue);
    steps.push(`फसल का मूल्य इससे कम है, इसलिए राशि = ${rupees(amount)}`);
  }
  if (amount < MIN_RELIEF) {
    amount = MIN_RELIEF;
    steps.push(`न्यूनतम देय राशि ${rupees(MIN_RELIEF)} लागू`);
  }
  if (amount > MAX_RELIEF) {
    amount = MAX_RELIEF;
    steps.push(`अधिकतम सीमा ${rupees(MAX_RELIEF)} लागू`);
  }
  return { amount, rate, band: b, category: cat, steps };
}
