import type { CropType } from "./rules.ts";

export type Role = "patwari" | "tehsildar" | "sdo";
export const ROLE_LABEL: Record<Role, string> = {
  patwari: "पटवारी",
  tehsildar: "तहसीलदार",
  sdo: "अनुविभागीय अधिकारी (SDO)",
};

export type User = { id: string; username: string; name: string; role: Role; halka: string | null };

export type Stage =
  | "janch"
  | "sudhar"
  | "survey"
  | "prakashan"
  | "nirnay"
  | "sdo"
  | "bhugtan"
  | "poorn"
  | "nirast";

export const STAGE_LABEL: Record<Stage, string> = {
  janch: "आवेदन की जाँच",
  sudhar: "किसान से सुधार बाकी",
  survey: "खेत का सर्वे",
  prakashan: "सूची और दावा-आपत्ति",
  nirnay: "तहसीलदार का निर्णय",
  sdo: "SDO का निर्णय",
  bhugtan: "भुगतान बाकी",
  poorn: "राशि दी गई",
  nirast: "अस्वीकृत",
};

export const CAUSES = {
  ativrishti: "अतिवृष्टि",
  ola: "ओलावृष्टि",
  baadh: "बाढ़",
  pala: "पाला/शीतलहर",
  sookha: "सूखा",
  keet: "कीट प्रकोप",
  aag: "आग/बिजली की चिंगारी",
} as const;
export type Cause = keyof typeof CAUSES;

export const TEAM = {
  krishi: "ग्रामीण कृषि विस्तार अधिकारी",
  ri: "राजस्व निरीक्षक",
  sachiv: "पंचायत सचिव",
  udyaniki: "उद्यानिकी विभाग",
} as const;
export type TeamMember = keyof typeof TEAM;

export type Survey = {
  visitedOn: string;
  team: TeamMember[];
  crop: string;
  cropType: CropType;
  affectedHa: number;
  damagePercent: number;
  cause: Cause;
  cropValue: number | null;
  witnesses: string;
  notes: string;
  gps: { lat: number; lng: number; accuracy: number } | null;
};

export type Publication = {
  publishedOn: string;
  place: string;
  readAloud: boolean;
  panchayatVerified: boolean;
  objection: string;
  resolution: string;
};

export type Application = {
  id: string;
  version: number;
  stage: Stage;
  halka: string;
  village: string;
  farmerName: string;
  fatherName: string;
  mobile: string;
  bankAccount: string;
  ifsc: string;
  khasra: string;
  holdingHa: number;
  claimedCrop: string;
  claimedHa: number;
  cause: Cause;
  lossDate: string;
  description: string;
  source: "lsk" | "patwari";
  receivedOn: string;
  survey: Survey | null;
  publication: Publication | null;
  /** स्वीकृति के समय तय हुई राशि */
  sanctioned: number | null;
  paymentRef: string | null;
  decidedOn: string | null;
  returned: boolean;
  hasPhoto: boolean;
};

export type HistoryEntry = {
  id: number;
  at: string;
  actorName: string;
  actorRole: Role | "system";
  action: string;
  from: Stage | null;
  to: Stage;
  note: string;
  ai: string | null;
};
