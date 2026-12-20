import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const controller = await readFile(new URL("../onboarding.js", import.meta.url), "utf8");
const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");

test("Terms and Privacy are visible as a dedicated accessible screen", () => {
  assert.match(html, /<main id="terms" class="screen onboard" hidden>/);
  assert.match(html, /id="termsScroll"[^>]*role="region"/);
  assert.match(html, /aria-label="Terms and Privacy Policy"/);
  assert.match(html, /id="termsVersionLabel"/);
});

test("agreement remains disabled until the legal text has been scrolled to the bottom", () => {
  assert.match(html, /id="termsAgree" type="checkbox" disabled/);
  assert.match(html, /id="termsContinue" class="pri" type="button" disabled/);
  assert.match(controller, /scroller\.scrollTop \+ scroller\.clientHeight >= scroller\.scrollHeight - 10/);
  assert.match(controller, /el\("termsAgree"\)\.disabled = !termsBottomReached/);
  assert.match(controller, /if \(busy \|\| !termsBottomReached \|\| !el\("termsAgree"\)\.checked\) return/);
});

test("legal version changes force a fresh acceptance", () => {
  assert.match(controller, /DEFAULT_TERMS_VERSION = "1\.0\.0"/);
  assert.match(controller, /DEFAULT_PRIVACY_VERSION = "1\.0\.0"/);
  assert.match(controller, /doc\(db, "app_config", "legal"\)/);
  assert.match(controller, /data\.terms_version === termsVersion/);
  assert.match(controller, /data\.privacy_version === privacyVersion/);
  assert.match(controller, /currentUser\.uid \+ "_" \+ encodeURIComponent\(termsVersion\)/);
});

test("acceptance is stored with user, versions, server time, app version and installation hash", () => {
  assert.match(controller, /user_id: currentUser\.uid/);
  assert.match(controller, /terms_version: termsVersion/);
  assert.match(controller, /privacy_version: privacyVersion/);
  assert.match(controller, /accepted_at: serverTimestamp\(\)/);
  assert.match(controller, /app_version: APP_VERSION/);
  assert.match(controller, /device_id_hash: hash/);
  assert.match(controller, /await setDoc\(doc\(db, "terms_acceptance", legalAcceptanceId\(\)\), acceptance\)/);
});

test("failed acceptance save does not advance onboarding", () => {
  assert.match(controller, /Your agreement could not be saved/);
  assert.match(controller, /await routeAfterLegal\(\)/);
  assert.match(controller, /catch \(error\)[\s\S]*?Your agreement could not be saved/);
});

test("Firestore restricts legal acceptance to the signed-in owner and expected fields", () => {
  assert.match(rules, /match \/terms_acceptance\/\{acceptanceId\}/);
  assert.match(rules, /acceptanceId\.matches\('\^' \+ request\.auth\.uid \+ '_'/);
  assert.match(rules, /request\.resource\.data\.user_id == request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.accepted_at == request\.time/);
  assert.match(rules, /hasOnly\(/);
});

test("legal screen includes core use, privacy, safety, deletion and third-party service notices", () => {
  assert.match(html, /Acceptable use/);
  assert.match(html, /Information and data/);
  assert.match(html, /Age and safety/);
  assert.match(html, /Account deletion/);
  assert.match(html, /Google and Firebase services/);
});
