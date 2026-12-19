import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {
  normalizeUsername,
  validateUsername,
  usernameSuggestions
} from "./onboarding-validation.mjs";

const APP_VERSION = "1.0.0";
const DEFAULT_TERMS_VERSION = "1.0.0";
const DEFAULT_PRIVACY_VERSION = "1.0.0";

const WELCOME_SLIDES = [
  {
    icon: "🔥",
    title: "Welcome to Kakarot Chat",
    body: "Chat privately with people you know, find conversations easily and keep your profile under your control."
  },
  {
    icon: "💬",
    title: "Chats and communities",
    body: "Find people by username, send messages and share supported attachments. Use block and report tools when needed."
  },
  {
    icon: "🎮",
    title: "More ways to connect",
    body: "Rooms, calls and games are being added in stages. Permissions will be requested only when a feature needs them."
  }
];

export function createOnboardingController({
  db,
  $,
  show,
  toast,
  getMe,
  setUsername,
  enterHome
}) {
  let currentUser = null;
  let userData = {};
  let termsVersion = DEFAULT_TERMS_VERSION;
  let privacyVersion = DEFAULT_PRIVACY_VERSION;
  let slideIndex = 0;
  let usernameTimer = null;
  let usernameStatus = "idle";
  let checkedUsername = "";
  let profileEditMode = false;
  let termsBottomReached = false;
  let busy = false;

  const el = (id) => document.getElementById(id);
  const setText = (id, value) => { const node = el(id); if (node) node.textContent = value; };
  const legalAcceptanceId = () =>
    currentUser.uid + "_" + encodeURIComponent(termsVersion) + "_" + encodeURIComponent(privacyVersion);

  async function loadLegalVersions() {
    const snap = await getDoc(doc(db, "app_config", "legal"));
    if (!snap.exists()) return;
    const data = snap.data() || {};
    if (typeof data.terms_version === "string" && data.terms_version.trim()) {
      termsVersion = data.terms_version.trim();
    }
    if (typeof data.privacy_version === "string" && data.privacy_version.trim()) {
      privacyVersion = data.privacy_version.trim();
    }
  }

  async function acceptedCurrentVersions() {
    const snap = await getDoc(doc(db, "terms_acceptance", legalAcceptanceId()));
    if (!snap.exists()) return false;
    const data = snap.data() || {};
    return data.user_id === currentUser.uid &&
      data.terms_version === termsVersion &&
      data.privacy_version === privacyVersion;
  }

  async function routeAfterWelcome() {
    if (await acceptedCurrentVersions()) {
      await routeAfterLegal();
    } else {
      showTerms();
    }
  }

  async function routeAfterLegal() {
    if (userData.onboarding_completed === true) {
      enterHome();
      return;
    }
    showUsername();
  }

  function showWelcome() {
    slideIndex = 0;
    renderWelcome();
    show("welcome");
  }

  function renderWelcome() {
    const slide = WELCOME_SLIDES[slideIndex];
    setText("welcomeIcon", slide.icon);
    setText("welcomeTitle", slide.title);
    setText("welcomeBody", slide.body);
    setText("welcomeStep", (slideIndex + 1) + " / " + WELCOME_SLIDES.length);
    setText("welcomeNext", slideIndex === WELCOME_SLIDES.length - 1 ? "Continue" : "Next");
    const dots = el("welcomeDots");
    dots.replaceChildren();
    WELCOME_SLIDES.forEach((_, index) => {
      const dot = document.createElement("span");
      dot.className = index === slideIndex ? "welcome-dot active" : "welcome-dot";
      dot.setAttribute("aria-label", "Slide " + (index + 1));
      dots.append(dot);
    });
  }

  async function nextWelcome() {
    if (busy) return;
    if (slideIndex < WELCOME_SLIDES.length - 1) {
      slideIndex += 1;
      renderWelcome();
      return;
    }
    busy = true;
    el("welcomeNext").disabled = true;
    try {
      await updateDoc(doc(db, "users", currentUser.uid), {
        welcome_seen: true,
        welcome_seen_at: serverTimestamp()
      });
      userData.welcome_seen = true;
      await routeAfterWelcome();
    } catch (error) {
      console.error("Could not save welcome completion:", error);
      toast("Could not save your setup. Check your connection and try again.");
    } finally {
      busy = false;
      el("welcomeNext").disabled = false;
    }
  }

  function showTerms() {
    termsBottomReached = false;
    el("termsAgree").checked = false;
    el("termsAgree").disabled = true;
    el("termsContinue").disabled = true;
    setText("termsVersionLabel", "Terms " + termsVersion + " · Privacy " + privacyVersion);
    const scroller = el("termsScroll");
    scroller.scrollTop = 0;
    show("terms");
    updateTermsScrollGate();
  }

  function updateTermsScrollGate() {
    const scroller = el("termsScroll");
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 10;
    if (atBottom) termsBottomReached = true;
    el("termsAgree").disabled = !termsBottomReached;
    if (!termsBottomReached) el("termsAgree").checked = false;
    el("termsContinue").disabled = !(termsBottomReached && el("termsAgree").checked);
  }

  function termsCheckboxChanged() {
    el("termsContinue").disabled = !(termsBottomReached && el("termsAgree").checked);
  }

  function deviceIdHash() {
    let deviceId = "";
    try {
      deviceId = localStorage.getItem("kc_installation_id_v1") || "";
      if (!deviceId) {
        deviceId = (crypto.randomUUID && crypto.randomUUID()) ||
          ("kc-" + Date.now() + "-" + Math.random().toString(36).slice(2));
        localStorage.setItem("kc_installation_id_v1", deviceId);
      }
    } catch {
      deviceId = "ephemeral-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    }
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(deviceId)).then((buffer) =>
      Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("")
    );
  }

  async function acceptTerms() {
    if (busy || !termsBottomReached || !el("termsAgree").checked) return;
    busy = true;
    el("termsContinue").disabled = true;
    try {
      const hash = await deviceIdHash();
      const acceptance = {
        user_id: currentUser.uid,
        terms_version: termsVersion,
        privacy_version: privacyVersion,
        accepted_at: serverTimestamp(),
        app_version: APP_VERSION,
        device_id_hash: hash
      };
      const { setDoc } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js");
      await setDoc(doc(db, "terms_acceptance", legalAcceptanceId()), acceptance);
      await updateDoc(doc(db, "users", currentUser.uid), {
        terms_version: termsVersion,
        privacy_version: privacyVersion
      });
      userData.terms_version = termsVersion;
      userData.privacy_version = privacyVersion;
      await routeAfterLegal();
    } catch (error) {
      console.error("Terms acceptance could not be saved:", error);
      toast("Your agreement could not be saved. Please check your connection and try again.");
      el("termsContinue").disabled = !(termsBottomReached && el("termsAgree").checked);
    } finally {
      busy = false;
    }
  }

  function exitFromTerms() {
    const appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (appPlugin && typeof appPlugin.exitApp === "function") {
      appPlugin.exitApp();
      return;
    }
    window.close();
    toast("Use your device's Back button to exit Kakarot Chat.");
  }

  function showUsername() {
    const input = el("usernameInput");
    input.value = userData.username || "";
    el("usernameContinue").disabled = true;
    el("usernameSuggestions").replaceChildren();
    setText("usernameTitle", profileEditMode ? "Change your username" : "Choose your username");
    setText("usernameExplanation", profileEditMode
      ? "Your username is visible to other users. You can change it once every 7 days."
      : "Your username is separate from your Google name and is visible to other Kakarot Chat users.");
    setText("usernameContinue", profileEditMode ? "Update username" : "Save username");
    el("usernameBack").hidden = !profileEditMode;
    setUsernameStatus("idle", "Choose a username to continue.");
    show("username");
    if (input.value) checkUsernameNow();
  }

  function backFromUsername() {
    if (!profileEditMode) return;
    profileEditMode = false;
    show("profile");
  }

  async function openProfileEditor() {
    if (!currentUser || userData.onboarding_completed !== true) return;
    try {
      const snap = await getDoc(doc(db, "users", currentUser.uid));
      const data = snap.exists() ? snap.data() : {};
      const changedAt = data.username_changed_at;
      const changedMs = changedAt && typeof changedAt.toMillis === "function"
        ? changedAt.toMillis()
        : (typeof changedAt === "number" ? changedAt : 0);
      const nextAllowed = changedMs ? changedMs + 7 * 24 * 60 * 60 * 1000 : 0;
      if (nextAllowed && Date.now() < nextAllowed) {
        toast("You can change your username again after " + new Date(nextAllowed).toLocaleString() + ".");
        return;
      }
      userData = { ...userData, ...data };
      profileEditMode = true;
      showUsername();
    } catch (error) {
      console.error("Could not open username editor:", error);
      toast("Could not load your username settings. Please try again.");
    }
  }

  function setUsernameStatus(status, message, suggestions = []) {
    usernameStatus = status;
    const node = el("usernameStatus");
    node.className = "username-status state-" + status;
    node.textContent = message;
    const box = el("usernameSuggestions");
    box.replaceChildren();
    suggestions.forEach((suggestion) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "suggestion";
      button.textContent = suggestion;
      button.addEventListener("click", () => {
        el("usernameInput").value = suggestion;
        checkUsernameNow();
      });
      box.append(button);
    });
    el("usernameContinue").disabled = status !== "available";
  }

  async function checkUsernameNow() {
    const raw = el("usernameInput").value;
    const result = validateUsername(raw);
    checkedUsername = "";
    if (!result.valid) {
      setUsernameStatus("invalid", result.reason);
      return;
    }

    const normalized = normalizeUsername(result.username);
    setUsernameStatus("checking", "Checking availability…");
    try {
      const snap = await getDoc(doc(db, "usernames", normalized));
      if (!el("usernameInput") || normalizeUsername(el("usernameInput").value) !== normalized) return;
      if (!snap.exists() || (snap.data() || {}).uid === currentUser.uid) {
        checkedUsername = normalized;
        setUsernameStatus("available", "✓ @" + result.username + " is available.");
        return;
      }

      const suggestions = [];
      for (const candidate of usernameSuggestions(result.username)) {
        if (suggestions.length === 3) break;
        const candidateSnap = await getDoc(doc(db, "usernames", candidate));
        if (!candidateSnap.exists() || (candidateSnap.data() || {}).uid === currentUser.uid) {
          suggestions.push(candidate);
        }
      }
      setUsernameStatus("taken", "✕ That username is taken. Try one of these:", suggestions);
    } catch (error) {
      console.error("Username availability check failed:", error);
      setUsernameStatus("invalid", "Could not check availability. Check your connection and try again.");
    }
  }

  function scheduleUsernameCheck() {
    clearTimeout(usernameTimer);
    checkedUsername = "";
    el("usernameContinue").disabled = true;
    setUsernameStatus("idle", "Enter a username to check availability.");
    usernameTimer = setTimeout(checkUsernameNow, 400);
  }

  async function claimUsername() {
    if (busy) return;
    const result = validateUsername(el("usernameInput").value);
    if (!result.valid || usernameStatus !== "available" || checkedUsername !== result.normalized) {
      await checkUsernameNow();
      return;
    }

    busy = true;
    el("usernameContinue").disabled = true;
    const me = getMe();
    const normalized = result.normalized;
    const usernameRef = doc(db, "usernames", normalized);
    const userRef = doc(db, "users", currentUser.uid);
    const profileRef = doc(db, "profiles", currentUser.uid);
    const previousName = normalizeUsername(userData.username_lower || userData.username || "");

    try {
      await runTransaction(db, async (transaction) => {
        const usernameSnap = await transaction.get(usernameRef);
        let oldNameSnap = null;
        let oldNameRef = null;
        if (previousName && previousName !== normalized) {
          oldNameRef = doc(db, "usernames", previousName);
          oldNameSnap = await transaction.get(oldNameRef);
        }
        if (usernameSnap.exists() && (usernameSnap.data() || {}).uid !== currentUser.uid) {
          throw new Error("USERNAME_TAKEN");
        }

        transaction.set(usernameRef, {
          uid: currentUser.uid,
          username: result.username,
          username_lower: normalized,
          created_at: serverTimestamp()
        }, { merge: true });

        if (oldNameSnap && oldNameSnap.exists() && (oldNameSnap.data() || {}).uid === currentUser.uid) {
          transaction.delete(oldNameRef);
        }

        transaction.update(userRef, {
          username: result.username,
          username_lower: normalized,
          username_changed_at: serverTimestamp()
        });

        transaction.set(profileRef, {
          user_id: currentUser.uid,
          username: result.username,
          username_lower: normalized,
          profile_photo: userData.profile_photo || me.profile_photo || ""
        }, { merge: true });
      });

      userData.username = result.username;
      userData.username_lower = normalized;
      setUsername(result.username);
      if (profileEditMode) {
        profileEditMode = false;
        show("profile");
        toast("Username updated.");
      } else {
        show("permissionsPrimer");
      }
    } catch (error) {
      console.error("Username claim failed:", error);
      if (String(error && error.message).includes("USERNAME_TAKEN")) {
        setUsernameStatus("taken", "That username was just claimed. Choose another one.");
      } else {
        toast("Could not save your username. Please try again.");
      }
    } finally {
      busy = false;
      if (usernameStatus === "available") el("usernameContinue").disabled = false;
    }
  }

  async function finishOnboarding() {
    if (busy) return;
    busy = true;
    el("primerContinue").disabled = true;
    try {
      await updateDoc(doc(db, "users", currentUser.uid), {
        onboarding_completed: true,
        onboarding_completed_at: serverTimestamp()
      });
      userData.onboarding_completed = true;
      enterHome();
    } catch (error) {
      console.error("Could not finish onboarding:", error);
      toast("Could not finish setup. Please try again.");
    } finally {
      busy = false;
      el("primerContinue").disabled = false;
    }
  }

  function attachListeners() {
    el("welcomeNext").addEventListener("click", nextWelcome);
    el("termsExit").addEventListener("click", exitFromTerms);
    el("termsScroll").addEventListener("scroll", updateTermsScrollGate, { passive: true });
    el("termsAgree").addEventListener("change", termsCheckboxChanged);
    el("termsContinue").addEventListener("click", acceptTerms);
    el("usernameInput").addEventListener("input", scheduleUsernameCheck);
    el("usernameContinue").addEventListener("click", claimUsername);
    el("usernameBack").addEventListener("click", backFromUsername);
    el("primerContinue").addEventListener("click", finishOnboarding);
  }

  async function start(user, profileData) {
    currentUser = user;
    userData = profileData || {};
    profileEditMode = false;
    await loadLegalVersions();
    if (userData.welcome_seen !== true) {
      showWelcome();
      return;
    }
    if (!(await acceptedCurrentVersions())) {
      showTerms();
      return;
    }
    await routeAfterLegal();
  }

  function reset() {
    clearTimeout(usernameTimer);
    busy = false;
    currentUser = null;
    userData = {};
    profileEditMode = false;
    usernameStatus = "idle";
    checkedUsername = "";
  }

  attachListeners();

  return { start, reset, openProfileEditor };
}
