// Idempotent first-boot seed: a fictional design partner ("Meridian Wealth
// Advisors", a fee-only RIA) with a small claim library that demonstrates
// every rule: approved claims, a required pairing, an in-review claim, and
// an expired claim. All names/claims are fictional.
import bcrypt from "bcryptjs";
import type { DatabaseSync } from "node:sqlite";

export function seedIfEmpty(db: DatabaseSync) {
  const n = (db.prepare("SELECT COUNT(*) as n FROM orgs").get() as { n: number }).n;
  if (n > 0) return;

  const ts = new Date().toISOString();
  const hash = bcrypt.hashSync("canonly-demo", 10);
  const ORG = "meridian";

  db.prepare("INSERT INTO orgs (id, name, slug, review_dimensions) VALUES (?,?,?,?)")
    .run(ORG, "Meridian Wealth Advisors (demo)", "meridian", JSON.stringify(["legal"]));

  const users: [string, string, string, string][] = [
    ["u-jason", "jason@leftcoastagency.com", "Jason (Admin)", "admin"],
    ["u-legal", "legal@meridian.demo", "Dana Reyes (Legal/Compliance)", "legal"],
    ["u-mktg", "marketing@meridian.demo", "Sam Okafor (Marketing)", "marketing"],
  ];
  for (const [id, email, name, role] of users) {
    db.prepare("INSERT INTO users (id, org_id, email, name, password_hash, role) VALUES (?,?,?,?,?,?)")
      .run(id, ORG, email, name, hash, role);
  }

  const claim = db.prepare(
    `INSERT INTO claims (id, org_id, title, text, variants, substantiation_url, substantiation_note,
     requires_pairing_claim_id, expires_at, required_approvals, status, owner_id, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  const grant = db.prepare(
    "INSERT INTO approvals (org_id, entity_id, dimension, approved_by, created_at) VALUES (?,?,?,?,?)"
  );

  // c-disclosure first (pairing target)
  claim.run(
    "c-disclosure", ORG,
    "Fee disclosure (required pairing)",
    "Advisory fees are described in Meridian's Form ADV Part 2A. Fees do not include underlying third-party fund expenses.",
    JSON.stringify(["Full fee details appear in our Form ADV Part 2A; third-party fund expenses are additional."]),
    "https://adviserinfo.sec.gov/", "Form ADV Part 2A, Item 5 (fees and compensation).",
    null, null, JSON.stringify(["legal"]), "approved", "u-legal", ts, ts
  );
  grant.run(ORG, "c-disclosure", "legal", "Dana Reyes (Legal/Compliance)", ts);
  claim.run(
    "c-fee", ORG,
    "Flat advisory fee — 0.75% AUM",
    "Meridian charges a flat annual advisory fee of 0.75% of assets under management.",
    JSON.stringify(["Our advisory fee is a flat 0.75% of AUM per year — no tiers, no hidden charges."]),
    "https://adviserinfo.sec.gov/", "Form ADV Part 2A, Item 5. Verified 2026-06-02.",
    "c-disclosure", null, JSON.stringify(["legal"]), "approved", "u-legal", ts, ts
  );
  grant.run(ORG, "c-fee", "legal", "Dana Reyes (Legal/Compliance)", ts);
  claim.run(
    "c-fiduciary", ORG,
    "Fee-only SEC-registered fiduciary",
    "Meridian Wealth Advisors is a fee-only fiduciary registered with the SEC.",
    JSON.stringify(["As a fee-only, SEC-registered fiduciary, Meridian is compensated only by clients — never by commissions."]),
    "https://adviserinfo.sec.gov/", "SEC IAPD registration record; fee-only status per Form ADV.",
    null, null, JSON.stringify(["legal"]), "approved", "u-legal", ts, ts
  );
  grant.run(ORG, "c-fiduciary", "legal", "Dana Reyes (Legal/Compliance)", ts);
  claim.run(
    "c-expense", ORG,
    "Client fund-expense reduction (UNSUBSTANTIATED — in review)",
    "Clients typically reduce their total underlying fund expenses within the first year.",
    JSON.stringify([]),
    null, "Needs a substantiation source before approval — internal study not yet on file.",
    null, null, JSON.stringify(["legal"]), "in_review", "u-mktg", ts, ts
  );
  claim.run(
    "c-award", ORG,
    "2024 'Top RIA' award (EXPIRED)",
    "Meridian was named a 2024 'Top RIA' by ExampleRating.",
    JSON.stringify([]),
    "https://example.com/top-ria-2024", "Award usage rights expired Jan 1, 2026 per ExampleRating terms.",
    null, "2026-01-01T00:00:00.000Z", JSON.stringify(["legal"]), "approved", "u-legal", ts, ts
  );

  // One pre-approved block so the library isn't empty.
  db.prepare(
    `INSERT INTO blocks (id, org_id, question, segments, status, review_reason, created_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    "b-fiduciary", ORG,
    "Is Meridian Wealth Advisors a fiduciary?",
    JSON.stringify([{ type: "claim", claimId: "c-fiduciary", variantIndex: 0 }]),
    "approved", null, "u-mktg", ts, ts
  );

  const prompt = db.prepare("INSERT INTO prompts (id, org_id, text, created_at) VALUES (?,?,?,?)");
  prompt.run("p-1", ORG, "What is a fee-only fiduciary financial advisor?", ts);
  prompt.run("p-2", ORG, "How much does a wealth advisor charge in fees?", ts);
  prompt.run("p-3", ORG, "Is Meridian Wealth Advisors a fiduciary?", ts);
  prompt.run("p-4", ORG, "Best fee-only financial advisor for retirement planning", ts);

  const ev = db.prepare(
    `INSERT INTO audit_events (org_id, actor_label, entity_type, entity_id, action, detail, created_at) VALUES (?,?,?,?,?,?,?)`
  );
  ev.run(ORG, "system", "org", ORG, "seeded", JSON.stringify({ note: "demo seed" }), ts);
  ev.run(ORG, "Dana Reyes (Legal/Compliance)", "claim", "c-fee", "claim.approved", JSON.stringify({ substantiation: "Form ADV Part 2A" }), ts);
  ev.run(ORG, "Dana Reyes (Legal/Compliance)", "claim", "c-fiduciary", "claim.approved", null, ts);
  ev.run(ORG, "Dana Reyes (Legal/Compliance)", "claim", "c-disclosure", "claim.approved", null, ts);
  ev.run(ORG, "system", "block", "b-fiduciary", "block.auto_approved", JSON.stringify({ reason: "composed entirely of approved claims" }), ts);

  // ---------------- Second demo org: Veralta Bio (pharma) ----------------
  // Demonstrates the approval matrix: claims can require BOTH medical and
  // legal/regulatory sign-off (MLR). All names, products, claims fictional.
  const PH = "veralta";
  db.prepare("INSERT INTO orgs (id, name, slug, review_dimensions) VALUES (?,?,?,?)")
    .run(PH, "Veralta Bio (demo)", "veralta", JSON.stringify(["medical", "legal"]));

  const pUsers: [string, string, string, string][] = [
    ["v-admin", "founder@veralta.demo", "Founder (Admin)", "admin"],
    ["v-med", "medical@veralta.demo", "Dr. Priya Shah (Medical Reviewer)", "medical"],
    ["v-legal", "legal@veralta.demo", "Marcus Webb (Regulatory/Legal)", "legal"],
    ["v-mktg", "marketing@veralta.demo", "Lena Ortiz (Marketing)", "marketing"],
  ];
  for (const [id, email, name, role] of pUsers) {
    db.prepare("INSERT INTO users (id, org_id, email, name, password_hash, role) VALUES (?,?,?,?,?,?)")
      .run(id, PH, email, name, hash, role);
  }

  claim.run(
    "v-isi", PH,
    "Important Safety Information (required pairing)",
    "VERAX (verafinib) may cause serious side effects. See full Prescribing Information, including Boxed Warning.",
    JSON.stringify([]),
    "https://example.com/verax-pi", "Full Prescribing Information v4.2, on file.",
    null, null, JSON.stringify(["medical", "legal"]), "approved", "v-legal", ts, ts
  );
  grant.run(PH, "v-isi", "medical", "Dr. Priya Shah (Medical Reviewer)", ts);
  grant.run(PH, "v-isi", "legal", "Marcus Webb (Regulatory/Legal)", ts);

  claim.run(
    "v-dosing", PH,
    "Once-daily oral dosing",
    "VERAX is taken orally once daily, with or without food.",
    JSON.stringify(["One pill, once a day — with or without food."]),
    "https://example.com/verax-pi", "PI Section 2 (Dosage and Administration).",
    "v-isi", null, JSON.stringify(["medical", "legal"]), "approved", "v-legal", ts, ts
  );
  grant.run(PH, "v-dosing", "medical", "Dr. Priya Shah (Medical Reviewer)", ts);
  grant.run(PH, "v-dosing", "legal", "Marcus Webb (Regulatory/Legal)", ts);

  // Mid-matrix demo: medical has signed off, legal is still pending.
  claim.run(
    "v-efficacy", PH,
    "VX-2 trial response rate (medical ✓ · legal pending)",
    "In the VX-2 trial, 68% of patients achieved the primary endpoint at 12 weeks versus 41% on placebo.",
    JSON.stringify([]),
    "https://example.com/vx2-study", "VX-2 pivotal trial, primary endpoint analysis (p<0.001).",
    "v-isi", null, JSON.stringify(["medical", "legal"]), "in_review", "v-mktg", ts, ts
  );
  grant.run(PH, "v-efficacy", "medical", "Dr. Priya Shah (Medical Reviewer)", ts);

  prompt.run("vp-1", PH, "How is VERAX taken?", ts);
  prompt.run("vp-2", PH, "What are the side effects of verafinib?", ts);

  ev.run(PH, "system", "org", PH, "seeded", JSON.stringify({ note: "pharma demo seed (MLR matrix)" }), ts);
  ev.run(PH, "Dr. Priya Shah (Medical Reviewer)", "claim", "v-efficacy", "claim.approved_medical", JSON.stringify({ substantiation: "VX-2 pivotal trial" }), ts);
}
