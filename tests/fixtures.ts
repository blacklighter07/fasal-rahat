import type { Application, Role, Survey, User } from "../src/lib/types.ts";

export const user = (role: Role, halka: string | null = role === "patwari" ? "12" : null): User => ({ id: `u-${role}`, username: role, name: role, role, halka });

export const survey: Survey = {
  visitedOn: "2026-11-10",
  team: ["krishi", "sachiv"],
  crop: "सोयाबीन",
  cropType: "varsha",
  affectedHa: 1,
  damagePercent: 60,
  cause: "ativrishti",
  cropValue: null,
  witnesses: "रामदीन",
  notes: "",
  gps: { lat: 24.1, lng: 77.7, accuracy: 10 },
};

export const app = (over: Partial<Application> = {}): Application => ({
  id: "FR-2026-0001",
  version: 1,
  stage: "janch",
  halka: "12",
  village: "पीपलखेड़ी",
  farmerName: "हरिओम कुशवाह",
  fatherName: "मोहनलाल",
  mobile: "9000000001",
  bankAccount: "100200300401",
  ifsc: "SBIN0001234",
  khasra: "112/2",
  holdingHa: 1.5,
  claimedCrop: "सोयाबीन",
  claimedHa: 1.2,
  cause: "ativrishti",
  lossDate: "2026-11-01",
  description: "",
  source: "lsk",
  receivedOn: "2026-11-02",
  survey: null,
  publication: null,
  sanctioned: null,
  paymentRef: null,
  decidedOn: null,
  returned: false,
  hasPhoto: false,
  ...over,
});
