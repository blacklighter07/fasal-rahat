import { describe, expect, it } from "vitest";
import { band, computeRelief } from "../src/lib/rules.ts";

describe("राहत राशि", () => {
  it("परिपत्र का उदाहरण (क): 1 हेक्टेयर में 60% क्षति", () => {
    expect(computeRelief({ holdingHa: 1, cropType: "sinchit", affectedHa: 1, damagePercent: 60 }).amount).toBe(32000);
  });

  it("परिपत्र का उदाहरण (ख): 4 में से 2 हेक्टेयर प्रभावित, राशि केवल 2 हेक्टेयर की", () => {
    const r = computeRelief({ holdingHa: 4, cropType: "varsha", affectedHa: 2, damagePercent: 60 });
    expect(r.category).toBe("anya");
    expect(r.amount).toBe(29200);
  });

  it("25% से कम पर कुछ देय नहीं, न्यूनतम राशि भी नहीं", () => {
    expect(computeRelief({ holdingHa: 1, cropType: "sabji", affectedHa: 1, damagePercent: 24.9 }).amount).toBe(0);
  });

  it("सीमा के प्रतिशत सही खाने में जाते हैं", () => {
    expect([24.9, 25, 32.9, 33, 50, 50.1].map(band)).toEqual(["none", "b25", "b25", "b33", "b33", "b50"]);
  });

  it("2 हेक्टेयर तक लघु, उससे ऊपर अन्य", () => {
    const at = (holdingHa: number) => computeRelief({ holdingHa, cropType: "varsha", affectedHa: 1, damagePercent: 40 }).rate;
    expect(at(2)).toBe(8500);
    expect(at(2.01)).toBe(7300);
  });

  it("न्यूनतम 5,000 और अधिकतम 1,20,000", () => {
    expect(computeRelief({ holdingHa: 1, cropType: "varsha", affectedHa: 0.2, damagePercent: 30 }).amount).toBe(5000);
    expect(computeRelief({ holdingHa: 9, cropType: "sinchit", affectedHa: 9, damagePercent: 90 }).amount).toBe(120000);
  });

  it("फसल का मूल्य कम हो तो राशि मूल्य के बराबर, पर 5,000 से कम नहीं", () => {
    const base = { holdingHa: 1, cropType: "sinchit", affectedHa: 1, damagePercent: 60 } as const;
    expect(computeRelief({ ...base, cropValue: 20000 }).amount).toBe(20000);
    expect(computeRelief({ ...base, cropValue: 3000 }).amount).toBe(5000);
  });
});
