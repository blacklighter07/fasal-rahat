import { z } from "zod";
import { computeRelief, CROP_TYPES, LIMITS, rupees, type CropType, type Relief } from "./rules.ts";
import { CAUSES, TEAM, type Application, type Cause, type Role, type Stage, type Survey, type TeamMember, type User } from "./types.ts";

/**
 * पूरा कार्यप्रवाह एक शुद्ध फ़ंक्शन में: प्रकरण + कर्मचारी + आदेश → नया चरण या साफ़ हिंदी में मनाही।
 * डेटाबेस और स्क्रीन दोनों इसी पर चलते हैं, इसलिए नियम एक ही जगह बदलता है।
 */

export class WorkflowError extends Error {}

const isoDate = z.iso.date("तारीख सही भरें");
const reason = z.string().trim().min(10, "कारण कम से कम 10 अक्षर में लिखें").max(1500);
const keys = <T extends string>(o: Record<T, string>) => Object.keys(o) as [T, ...T[]];

export const surveySchema = z.object({
  visitedOn: isoDate,
  team: z.array(z.enum(keys<TeamMember>(TEAM))),
  crop: z.string().trim().min(2, "फसल का नाम भरें").max(60),
  cropType: z.enum(keys<CropType>(CROP_TYPES), "फसल का प्रकार चुनें"),
  affectedHa: z.number("प्रभावित रकबा भरें").positive("प्रभावित रकबा 0 से अधिक हो").max(100, "रकबा हेक्टेयर में भरें"),
  damagePercent: z.number("क्षति का प्रतिशत भरें").min(0).max(100, "क्षति 100% से अधिक नहीं हो सकती"),
  cause: z.enum(keys<Cause>(CAUSES), "क्षति का कारण चुनें"),
  cropValue: z.number().positive().max(10_000_000).nullable(),
  witnesses: z.string().trim().min(3, "मौके पर मौजूद गवाह का नाम भरें").max(300),
  notes: z.string().trim().max(3000),
  gps: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0) }).nullable(),
});

/** कर्मचारी ने AI का मसौदा लिया हो तो नोटशीट में दर्ज होने वाली एक पंक्ति */
const aiNote = z.string().trim().max(400).nullish();
const decision = { reason, aiNote };

export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("accept") }),
  z.object({ type: z.literal("ask_farmer"), reason }),
  z.object({
    type: z.literal("corrected"),
    khasra: z.string().trim().min(1, "खसरा नंबर भरें").max(60),
    mobile: z.string().trim().regex(/^[6-9]\d{9}$/, "मोबाइल नंबर 10 अंक का हो"),
    bankAccount: z.string().trim().regex(/^\d{9,18}$/, "खाता नंबर 9 से 18 अंक का हो"),
    ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "IFSC 11 अक्षर का हो, जैसे SBIN0001234"),
  }),
  z.object({ type: z.literal("survey"), survey: surveySchema, aiNote }),
  z.object({
    type: z.literal("publish"),
    publication: z
      .object({
        publishedOn: isoDate,
        place: z.string().trim().min(3, "सूची कहाँ चिपकाई, यह भरें").max(120),
        readAloud: z.literal(true, "सूची गाँव में पढ़कर सुनाना ज़रूरी है"),
        panchayatVerified: z.literal(true, "ग्राम पंचायत का सत्यापन ज़रूरी है"),
        objection: z.string().trim().max(1500),
        resolution: z.string().trim().max(1500),
      })
      .refine((p) => !p.objection || p.resolution.length >= 10, "आपत्ति का निराकरण लिखें (कम से कम 10 अक्षर)"),
  }),
  z.object({ type: z.literal("resurvey"), reason }),
  z.object({ type: z.literal("approve"), ...decision }),
  z.object({ type: z.literal("forward"), ...decision }),
  z.object({ type: z.literal("reject"), ...decision }),
  z.object({ type: z.literal("return"), ...decision }),
  z.object({ type: z.literal("pay"), reference: z.string().trim().min(6, "भुगतान संदर्भ क्रमांक भरें").max(40) }),
]);
export type Command = z.infer<typeof commandSchema>;

type Rule = { from: Stage[]; roles: Role[]; to: Stage; label: string };

const RULES: Record<Command["type"], Rule> = {
  accept: { from: ["janch"], roles: ["patwari"], to: "survey", label: "आवेदन सही पाया, सर्वे के लिए लिया" },
  ask_farmer: { from: ["janch"], roles: ["patwari"], to: "sudhar", label: "किसान से सुधार माँगा" },
  corrected: { from: ["sudhar"], roles: ["patwari"], to: "janch", label: "सुधार दर्ज किया" },
  survey: { from: ["survey"], roles: ["patwari"], to: "prakashan", label: "संयुक्त सर्वे दर्ज किया" },
  publish: { from: ["prakashan"], roles: ["patwari"], to: "nirnay", label: "सूची प्रकाशित कर तहसीलदार को भेजा" },
  resurvey: { from: ["prakashan"], roles: ["patwari"], to: "survey", label: "आपत्ति पर दोबारा सर्वे तय किया" },
  approve: { from: ["nirnay", "sdo"], roles: ["tehsildar", "sdo"], to: "bhugtan", label: "राहत राशि स्वीकृत की" },
  forward: { from: ["nirnay"], roles: ["tehsildar"], to: "sdo", label: "SDO को स्वीकृति के लिए भेजा" },
  reject: { from: ["nirnay", "sdo"], roles: ["tehsildar", "sdo"], to: "nirast", label: "आवेदन अस्वीकृत किया" },
  return: { from: ["nirnay", "sdo"], roles: ["tehsildar", "sdo"], to: "survey", label: "दोबारा सर्वे के लिए लौटाया" },
  pay: { from: ["bhugtan"], roles: ["tehsildar"], to: "poorn", label: "भुगतान दर्ज किया" },
};

/** इस चरण पर काम किसके पास है */
const OWNER: Record<Stage, Role | null> = {
  janch: "patwari",
  sudhar: "patwari",
  survey: "patwari",
  prakashan: "patwari",
  nirnay: "tehsildar",
  sdo: "sdo",
  bhugtan: "tehsildar",
  poorn: null,
  nirast: null,
};

export const ownerOf = (stage: Stage) => OWNER[stage];

export function canView(user: Pick<User, "role" | "halka">, app: Pick<Application, "halka">): boolean {
  return user.role !== "patwari" || user.halka === app.halka;
}

export function canAct(user: Pick<User, "role" | "halka">, app: Pick<Application, "halka" | "stage">): boolean {
  return OWNER[app.stage] === user.role && canView(user, app);
}

export function reliefOf(app: Pick<Application, "holdingHa" | "survey">, survey: Survey | null = app.survey): Relief | null {
  return survey ? computeRelief({ holdingHa: app.holdingHa, ...survey }) : null;
}

export type Outcome = {
  to: Stage;
  label: string;
  note: string;
  ai: string | null;
  patch: Partial<Application>;
};

export function decide(app: Application, user: User, command: Command, today: string): Outcome {
  const rule = RULES[command.type];
  if (!canAct(user, app) || !rule.roles.includes(user.role)) throw new WorkflowError("यह काम आपके अधिकार में नहीं है।");
  if (!rule.from.includes(app.stage)) throw new WorkflowError("यह प्रकरण अब इस चरण में नहीं है। सूची दोबारा खोलें।");

  const out: Outcome = { to: rule.to, label: rule.label, note: "", ai: ("aiNote" in command && command.aiNote) || null, patch: { returned: false } };

  switch (command.type) {
    case "accept":
      return out;
    case "ask_farmer":
      return { ...out, note: command.reason };
    case "corrected": {
      const { khasra, mobile, bankAccount, ifsc } = command;
      const changed = (
        [
          ["खसरा", app.khasra, khasra],
          ["मोबाइल", app.mobile, mobile],
          ["बैंक खाता", app.bankAccount, bankAccount],
          ["IFSC", app.ifsc, ifsc],
        ] as const
      ).filter(([, before, after]) => before !== after);
      if (changed.length === 0) throw new WorkflowError("कोई सुधार नहीं किया गया है।");
      return { ...out, note: `बदला गया: ${changed.map(([name]) => name).join(", ")}`, patch: { ...out.patch, khasra, mobile, bankAccount, ifsc } };
    }
    case "survey": {
      const { survey } = command;
      if (survey.visitedOn > today) throw new WorkflowError("सर्वे की तारीख आज के बाद की नहीं हो सकती।");
      if (survey.visitedOn < app.lossDate) throw new WorkflowError("सर्वे की तारीख क्षति की तारीख से पहले की है।");
      const relief = reliefOf(app, survey)!;
      return {
        ...out,
        note: `${survey.crop}, ${survey.affectedHa} हेक्टेयर, क्षति ${survey.damagePercent}%। गणना से राशि ${rupees(relief.amount)}।`,
        patch: { ...out.patch, survey, publication: null },
      };
    }
    case "publish": {
      const { publication } = command;
      if (publication.publishedOn > today) throw new WorkflowError("प्रकाशन की तारीख आज के बाद की नहीं हो सकती।");
      if (app.survey && publication.publishedOn < app.survey.visitedOn) throw new WorkflowError("प्रकाशन की तारीख सर्वे से पहले की है।");
      const note = publication.objection ? `आपत्ति आई: ${publication.objection}\nनिराकरण: ${publication.resolution}` : "कोई दावा-आपत्ति नहीं आई।";
      return { ...out, note, patch: { ...out.patch, publication } };
    }
    case "resurvey":
      return { ...out, note: command.reason, patch: { returned: true } };
    case "approve": {
      const relief = reliefOf(app);
      if (!relief || relief.amount === 0) throw new WorkflowError("25% से कम क्षति पर राशि स्वीकृत नहीं हो सकती।");
      const limit = LIMITS[user.role as "tehsildar" | "sdo"];
      if (relief.amount > limit) throw new WorkflowError(`${rupees(relief.amount)} आपकी ${rupees(limit)} की सीमा से अधिक है। इसे SDO को भेजें।`);
      return {
        ...out,
        note: `${rupees(relief.amount)} स्वीकृत। ${command.reason}`,
        patch: { ...out.patch, sanctioned: relief.amount, decidedOn: today },
      };
    }
    case "forward": {
      const relief = reliefOf(app);
      if (!relief || relief.amount <= LIMITS.tehsildar) throw new WorkflowError("यह राशि आपकी सीमा में है। निर्णय यहीं लें।");
      return { ...out, note: command.reason };
    }
    case "reject":
      return { ...out, note: command.reason, patch: { ...out.patch, decidedOn: today } };
    case "return":
      return { ...out, note: command.reason, patch: { returned: true, publication: null } };
    case "pay":
      return { ...out, note: `संदर्भ क्रमांक ${command.reference}`, patch: { ...out.patch, paymentRef: command.reference } };
  }
}
