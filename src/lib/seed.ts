import type { Client } from "@libsql/client";
import { addDays, addWorkingDays, todayIST } from "./dates.ts";
import { createTables, dropTables } from "./db.ts";
import { hashPassword } from "./password.ts";
import { addHistory, findUser, insertApplication, runCommand, type InsertRow } from "./store.ts";
import type { Role, Survey, User } from "./types.ts";
import type { Command } from "./workflow.ts";

/** डेमो खाते। सभी नाम, नंबर और प्रकरण काल्पनिक हैं। */
export const DEMO_PASSWORD = "rahat-2026";
export const DEMO_USERS: { username: string; name: string; role: Role; halka: string | null; about: string }[] = [
  { username: "patwari12", name: "सुनीता अहिरवार", role: "patwari", halka: "12", about: "पटवारी, हल्का 12: जाँच, सर्वे, सूची" },
  { username: "patwari13", name: "राकेश मीणा", role: "patwari", halka: "13", about: "पटवारी, हल्का 13" },
  { username: "tehsildar", name: "अनिल श्रीवास्तव", role: "tehsildar", halka: null, about: "तहसीलदार: ₹50,000 तक निर्णय, भुगतान" },
  { username: "sdo", name: "मीनाक्षी राठौर", role: "sdo", halka: null, about: "SDO: ₹50,000 से ऊपर के निर्णय" },
];

export const VILLAGES: Record<string, string[]> = {
  "12": ["पीपलखेड़ी", "बड़ा गाँव", "खेड़ी कलाँ"],
  "13": ["इमलिया", "सेमरी"],
};

type Step = [role: Role, workingDaysAgo: number, command: Command];
type Case = { receivedAgo: number; row: Omit<InsertRow, "receivedOn" | "halka" | "source" | "lossDate" | "description"> & { description?: string }; lossBefore?: number; steps?: Step[] };

export async function seed(db: Client, today = todayIST()): Promise<void> {
  const day = (ago: number) => addWorkingDays(today, -ago);
  const at = (ago: number, minute: number) => `${day(ago)}T0${5 + (minute % 4)}:${String((minute * 7) % 60).padStart(2, "0")}:00.000Z`;

  const survey = (ago: number, s: Partial<Survey>): Command => ({
    type: "survey",
    aiNote: null,
    survey: {
      visitedOn: day(ago),
      team: ["krishi", "sachiv"],
      crop: "चना",
      cropType: "varsha",
      affectedHa: 1,
      damagePercent: 60,
      cause: "ola",
      cropValue: null,
      witnesses: "रामदीन, गोपाल (पंच)",
      notes: "",
      gps: { lat: 24.1043, lng: 77.6891, accuracy: 9 },
      ...s,
    },
  });
  const publish = (ago: number, objection = "", resolution = ""): Command => ({
    type: "publish",
    publication: { publishedOn: day(ago), place: "ग्राम पंचायत भवन का सूचना पटल", readAloud: true, panchayatVerified: true, objection, resolution },
  });
  const accept: Command = { type: "accept" };
  const approve: Command = { type: "approve", reason: "संयुक्त सर्वे, खसरा और पंचायत के सत्यापन से दावा सही पाया गया।" };
  const p = "patwari", t = "tehsildar", s = "sdo";

  const cases: Case[] = [
    // पूरे हो चुके
    { receivedAgo: 48, row: person("कमलेश लोधी", "भगवान सिंह", 1, "बड़ा गाँव", "88/1", 1.4, "चना", 1.1, "ola"), steps: [[p, 47, accept], [p, 42, survey(42, { affectedHa: 1.1, damagePercent: 65 })], [p, 38, publish(38)], [t, 33, approve], [t, 29, { type: "pay", reference: "DEMO-24-0417" }]] },
    { receivedAgo: 46, row: person("शांति बाई", "स्व. देवीलाल", 2, "खेड़ी कलाँ", "19", 0.8, "मसूर", 0.8, "ola"), steps: [[p, 45, accept], [p, 36, survey(36, { crop: "मसूर", affectedHa: 0.8, damagePercent: 40 })], [p, 31, publish(31)], [t, 27, approve], [t, 22, { type: "pay", reference: "DEMO-24-0431" }]] },
    { receivedAgo: 45, row: person("इरफ़ान ख़ान", "सलीम ख़ान", 3, "इमलिया", "204/3", 3.1, "गेहूँ", 2.2, "ola"), steps: [[p, 44, accept], [p, 30, survey(30, { crop: "गेहूँ", cropType: "sinchit", affectedHa: 1.5, damagePercent: 55 })], [p, 20, publish(20)], [t, 10, approve], [t, 6, { type: "pay", reference: "DEMO-24-0466" }]] },
    { receivedAgo: 40, row: person("बलराम यादव", "हरनाम यादव", 4, "सेमरी", "61", 1.9, "चना", 1.0, "ola"), steps: [[p, 39, accept], [p, 34, survey(34, { damagePercent: 15 })], [p, 30, publish(30)], [t, 26, { type: "reject", reason: "संयुक्त सर्वे में क्षति 15% मिली। 25% से कम क्षति पर राहत देने का नियम नहीं है।" }]] },
    // पटवारी 12 के पास
    { receivedAgo: 33, row: person("हरिओम कुशवाह", "मोहनलाल कुशवाह", 5, "पीपलखेड़ी", "112/2", 1.5, "चना", 1.2, "ola", "ओले गिरने से चने की पूरी फसल झड़ गई। अभी तक कोई देखने नहीं आया।"), steps: [[p, 31, accept]] },
    { receivedAgo: 25, row: person("फूलवती अहिरवार", "रमेश अहिरवार", 6, "पीपलखेड़ी", "47", 0.9, "मसूर", 0.9, "ola", "खेत में पानी और ओले से मसूर गिर गई है।"), steps: [[p, 23, accept]] },
    { receivedAgo: 19, row: person("देवेंद्र रघुवंशी", "शिवराज रघुवंशी", 7, "बड़ा गाँव", "130/1, 131", 5.2, "गेहूँ", 3.0, "ola"), steps: [[p, 18, accept], [p, 13, survey(13, { crop: "गेहूँ", cropType: "sinchit", affectedHa: 3, damagePercent: 34 })], [p, 10, publish(10)], [t, 5, { type: "return", reason: "क्षति 34% लिखी है, जो 33% की सीमा से ठीक ऊपर है। खसरा 131 का अलग आकलन कर फोटो सहित दोबारा सर्वे करें।" }]] },
    { receivedAgo: 4, row: { ...person("नर्मदा प्रसाद", "छोटेलाल", 8, "पीपलखेड़ी", "112/2, 113", 1.1, "चना", 1.6, "ola", "ओलावृष्टि से चना खराब हो गया।"), ifsc: "" } },
    { receivedAgo: 3, row: person("गीता बाई", "अशोक साहू", 9, "खेड़ी कलाँ", "72/4", 1.2, "धनिया", 0.7, "pala", "पाले से धनिया काला पड़ गया है। ज़मीन घर वालों की है, खेती मैं करती हूँ।") },
    { receivedAgo: 12, row: person("राजू सेन", "किशोरी सेन", 10, "बड़ा गाँव", "9/2", 0.6, "चना", 0.6, "ola"), steps: [[p, 11, accept], [p, 6, survey(6, { affectedHa: 0.6, damagePercent: 45 })]] },
    // तहसीलदार के पास
    { receivedAgo: 24, row: person("सरोज दांगी", "महेश दांगी", 11, "खेड़ी कलाँ", "33/1", 1.8, "गेहूँ", 1.5, "ola"), steps: [[p, 23, accept], [p, 16, survey(16, { crop: "गेहूँ", cropType: "sinchit", affectedHa: 1.5, damagePercent: 70 })], [p, 11, publish(11)]] },
    { receivedAgo: 21, row: person("मुकेश पाल", "बाबूलाल पाल", 12, "सेमरी", "140", 1.7, "मसूर", 1.3, "ola"), steps: [[p, 20, accept], [p, 14, survey(14, { crop: "मसूर", affectedHa: 1.3, damagePercent: 51, gps: null, team: ["sachiv"] })], [p, 9, publish(9, "गोविंद पाल का कहना है कि खेत का आधा हिस्सा बोया ही नहीं गया था।", "मौके पर दोबारा देखा। 1.3 हेक्टेयर में मसूर के ठूँठ मिले, शेष 0.4 हेक्टेयर खाली था और दावे में शामिल नहीं है।")]] },
    { receivedAgo: 16, row: person("लखन बंजारा", "नाथू बंजारा", 13, "इमलिया", "57", 1.0, "चना", 1.0, "pala"), steps: [[p, 15, accept], [p, 9, survey(9, { damagePercent: 20, cause: "pala" })], [p, 5, publish(5)]] },
    // SDO के पास और भुगतान बाकी
    { receivedAgo: 28, row: person("विजय सिंह दांगी", "रणधीर सिंह", 14, "इमलिया", "301/2", 6.4, "गेहूँ", 3.4, "ola"), steps: [[p, 27, accept], [p, 20, survey(20, { crop: "गेहूँ", cropType: "sinchit", affectedHa: 3.2, damagePercent: 75 })], [p, 15, publish(15)], [t, 8, { type: "forward", reason: "सर्वे, खसरा और पंचायत सत्यापन देखा। राशि मेरी स्वीकृति सीमा से अधिक है।" }]] },
    { receivedAgo: 26, row: person("रेखा विश्वकर्मा", "संतोष विश्वकर्मा", 15, "बड़ा गाँव", "15/3", 0.5, "मेथी", 0.4, "pala"), steps: [[p, 25, accept], [p, 19, survey(19, { crop: "मेथी", cropType: "sabji", affectedHa: 0.4, damagePercent: 80, cause: "pala" })], [p, 14, publish(14)], [t, 7, approve]] },
  ];

  await dropTables(db);
  await createTables(db);
  const passHash = hashPassword(DEMO_PASSWORD);
  await db.batch(
    DEMO_USERS.map((u) => ({ sql: "INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)", args: [`u-${u.username}`, u.username, u.name, u.role, u.halka, passHash] })),
    "write",
  );
  const users: Record<string, User> = {};
  for (const u of DEMO_USERS) users[u.username] = (await findUser(db, `u-${u.username}`))!;

  cases.sort((a, b) => b.receivedAgo - a.receivedAgo);
  for (const [i, c] of cases.entries()) {
    const halka = VILLAGES["12"]!.includes(c.row.village) ? "12" : "13";
    const receivedOn = day(c.receivedAgo);
    const id = await insertApplication(db, { description: "", ...c.row, halka, source: "lsk", receivedOn, lossDate: addDays(receivedOn, -2) });
    await addHistory(db, { applicationId: id, at: at(c.receivedAgo, i), actor: null, action: "आवेदन मिला", from: null, to: "janch", note: "" });
    let version = 1;
    for (const [role, ago, command] of c.steps ?? []) {
      const actor = users[role === "patwari" ? `patwari${halka}` : role]!;
      await runCommand(db, actor, id, version++, command, { now: at(ago, i + version), today: day(ago) });
    }
  }
}

function person(farmerName: string, fatherName: string, n: number, village: string, khasra: string, holdingHa: number, claimedCrop: string, claimedHa: number, cause: InsertRow["cause"], description = "") {
  const nn = String(n).padStart(2, "0");
  return { farmerName, fatherName, mobile: `90000000${nn}`, bankAccount: `1002003004${nn}`, ifsc: "DEMO0000012", village, khasra, holdingHa, claimedCrop, claimedHa, cause, description };
}
