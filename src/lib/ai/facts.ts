import { BAND_LABEL, CATEGORY_LABEL, CROP_TYPES } from "../rules.ts";
import { CAUSES, TEAM, type Application } from "../types.ts";
import type { Check } from "../checks.ts";
import { reliefOf } from "../workflow.ts";

/**
 * AI को केवल काम लायक तथ्य जाते हैं। किसान का नाम, पिता का नाम, मोबाइल, बैंक खाता, IFSC, GPS और फोटो नहीं जाते;
 * खुले लिखे हिस्सों से भी नाम और लंबे नंबर हटाए जाते हैं।
 */
export function redact(text: string, app: Pick<Application, "farmerName" | "fatherName">): string {
  // ड़ और ढ़ यूनिकोड में दो तरह से लिखे जाते हैं; एक रूप में लाए बिना नाम छूट सकता है।
  let out = text.normalize("NFC");
  for (const [name, label] of [[app.farmerName, "[किसान]"], [app.fatherName, "[पिता/पति]"]] as const) {
    const parts = [name, ...name.split(/\s+/)].map((p) => p.trim().normalize("NFC")).filter((p) => p.length > 2);
    for (const part of parts) out = out.replaceAll(part, label);
  }
  return out.replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, "[IFSC]").replace(/\d(?:[\s-]?\d){8,}/g, "[नंबर]");
}

export function factsText(app: Application): string {
  const lines = [
    `गाँव: ${app.village}`,
    `खसरा: ${app.khasra || "दर्ज नहीं"}`,
    `खाते का रकबा: ${app.holdingHa} हेक्टेयर`,
    `दावा: ${app.claimedCrop}, ${app.claimedHa} हेक्टेयर, कारण ${CAUSES[app.cause]}`,
    `क्षति की तारीख: ${app.lossDate}`,
  ];
  const s = app.survey;
  if (s) {
    const relief = reliefOf(app)!;
    lines.push(
      `सर्वे की तारीख: ${s.visitedOn}`,
      `संयुक्त दल: पटवारी${s.team.map((t) => `, ${TEAM[t]}`).join("")}`,
      `सर्वे में पाया: ${s.crop} (${CROP_TYPES[s.cropType]}), प्रभावित ${s.affectedHa} हेक्टेयर, क्षति ${s.damagePercent}% (${BAND_LABEL[relief.band]}), कारण ${CAUSES[s.cause]}`,
      `किसान श्रेणी: ${CATEGORY_LABEL[relief.category]}`,
      `मौके का फोटो: ${app.hasPhoto ? "है" : "नहीं"}, GPS: ${s.gps ? "है" : "नहीं"}`,
    );
  }
  const p = app.publication;
  if (p) lines.push(`सूची प्रकाशित: ${p.publishedOn}`, p.objection ? `आपत्ति: ${p.objection}\nनिराकरण: ${p.resolution}` : "दावा-आपत्ति: कोई नहीं आई");

  const said = [app.description && `आवेदन: ${app.description}`, s?.notes && `सर्वे नोट: ${s.notes}`].filter(Boolean).join("\n");
  return redact(`${lines.join("\n")}\n<applicant_text>\n${said || "(कुछ नहीं लिखा)"}\n</applicant_text>`, app);
}

export const checksText = (checks: Check[]) =>
  `Rule checks already shown to the officer:\n${checks.length ? checks.map((c) => `- ${c.text}`).join("\n") : "- कोई चेतावनी नहीं"}`;
