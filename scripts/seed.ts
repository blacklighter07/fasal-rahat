import { openDb } from "../src/lib/db.ts";
import { seed } from "../src/lib/seed.ts";

// सावधान: यह सभी टेबल हटाकर डेमो डेटा दोबारा भरता है।
if (process.env.DEMO_MODE !== "1") {
  console.error("DEMO_MODE=1 is not set. Refusing to replace the data in this database.");
  process.exit(1);
}
await seed(openDb());
console.log("Demo data is ready.");
