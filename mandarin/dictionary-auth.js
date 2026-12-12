(function (root) {
  "use strict";

  const build = "auth-recovery.2";
  const signedOut = "Sign in again to synchronize vocabulary.";
  const freshLink = "This reset link is expired, already used, or invalid. Request a new reset email.";
  const recoveryCodes = new Set(["bad_code_verifier", "flow_state_not_found", "flow_state_expired", "otp_expired",
    "validation_failed", "invalid_grant", "invalid_credentials", "email_not_confirmed", "weak_password", "same_password",
    "session_expired", "session_not_found", "user_not_found", "bad_jwt"]);
  const safeCode = data => {
    const code = data?.code || data?.error_code;
    return recoveryCodes.has(code) ? code : undefined;
  };
  const accountChanged = () => Object.assign(Error("The dictionary account changed. Try again."), { paused: true });

  function create({ projectUrl, publicKey, storage, request = fetch, changed = () => {},
    enrollmentRedirect, durableStorage, withLock, recoveryStorage = storage, withRecoveryLock = fn => fn() }) {
    const storageKey = "myCelloVocabularyAuthV1";
    const durableKey = "myCelloRememberedSessionV1";
    const flowKey = "myCelloEmailFlowV1";
    const recoveryKey = "myCelloRecoveryVerifierV1";
    const canRemember = Boolean(durableStorage && withLock);
    let session, refreshing, recovery, recoveryExchange, passwordUpdate, revision = 0, notice = "", storageWarning = false;
    const recoveringLink = value => value?.purpose === "recover" && /^[a-f0-9]{64}$/.test(value.verifier) &&
      value.expiresAt > Date.now();
    const readFlow = (target, key) => JSON.parse(target.getItem(key) || "null");
    const validSession = value => value?.id && value.access && value.refresh && Number.isFinite(value.expiresAt);
    const readDurable = () => JSON.parse(durableStorage.getItem(durableKey) || "null");
    try {
      const saved = JSON.parse(storage.getItem(storageKey) || "null");
      if (validSession(saved)) session = saved;
      else if (canRemember) {
        const remembered = readDurable();
        if (remembered?.device && validSession(remembered)) session = remembered;
      }
    } catch { storageWarning = true; }
    try {
      const pending = readFlow(recoveryStorage, recoveryKey);
      if (pending && !recoveringLink(pending)) void Promise.resolve().then(() => withRecoveryLock(() => {
        if (!recoveringLink(readFlow(recoveryStorage, recoveryKey))) recoveryStorage.removeItem(recoveryKey);
      })).catch(() => {});
    } catch {}

    function save(next, message = "") {
      const previousId = session?.id;
      const previousDevice = session?.device;
      const previousWarning = storageWarning;
      session = next;
      notice = message;
      try {
        if (next?.device) {
          storage.removeItem(storageKey);
          durableStorage.setItem(durableKey, JSON.stringify(next));
        } else {
          if (previousDevice && readDurable()?.device === previousDevice) durableStorage.removeItem(durableKey);
          if (next) storage.setItem(storageKey, JSON.stringify(next));
          else storage.removeItem(storageKey);
        }
        storageWarning = false;
      } catch {
        storageWarning = true;
        if (next?.device) session = undefined;
        try { storage.removeItem(storageKey); } catch {}
      }
      if (previousId !== session?.id || previousDevice !== session?.device ||
          previousWarning !== storageWarning || message) changed();
    }

    async function authRequest(path, body, access, method = "POST") {
      return request(projectUrl + "/auth/v1/" + path, {
        method, headers: { apikey: publicKey, "Content-Type": "application/json",
          ...(access ? { Authorization: "Bearer " + access } : {}) }, body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000), cache: "no-store", redirect: "error",
      });
    }

    async function token(grant, body) {
      const response = await authRequest("token?grant_type=" + grant, body);
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const rejected = grant === "refresh_token" && [400, 401, 403].includes(response.status);
        const code = safeCode(data);
        const needsConfirmation = grant === "password" && code === "email_not_confirmed";
        throw Object.assign(Error(rejected ? signedOut : needsConfirmation ? "Confirm your email before signing in." :
          response.status >= 500 || response.status === 429 ? "Sign-in is temporarily unavailable. Try again." :
          "Could not sign in. Check your email address and password, or request a reset email."), { rejected, code, status: response.status });
      }
      if (!data?.user?.id || typeof data.access_token !== "string" || !data.access_token ||
          typeof data.refresh_token !== "string" || !data.refresh_token ||
          !Number.isFinite(data.expires_in) || data.expires_in <= 0) throw Error("The sign-in response was incomplete.");
      return { id: data.user.id, email: data.user.email || "", access: data.access_token,
        refresh: data.refresh_token, expiresAt: Date.now() + data.expires_in * 1000 };
    }

    function checkPersistence() {
      if (!session?.device) return;
      let current;
      try { current = readDurable(); } catch { storageWarning = true; }
      if (validSession(current) && current.device === session.device && current.id === session.id) {
        session = current;
        return;
      }
      revision++;
      session = undefined;
      notice = signedOut;
      changed();
    }

    async function storeSession(next, remember, started, message = "") {
      const finish = () => {
        if (revision !== started) throw accountChanged();
        if (remember && canRemember) next.device = crypto.randomUUID();
        save(next, message);
      };
      if (canRemember) await withLock(finish);
      else finish();
    }

    async function signIn(email, password, remember = false) {
      try { storage.removeItem(flowKey); } catch {}
      const started = ++revision;
      const next = await token("password", { email, password });
      await storeSession(next, remember, started);
    }

    async function refresh() {
      if (!session) throw accountChanged();
      const started = revision;
      if (refreshing?.revision === started) return refreshing.promise;
      const update = async () => {
        const previousAccess = session?.access;
        checkPersistence();
        if (started !== revision || !session) throw accountChanged();
        if (session.access !== previousAccess && session.expiresAt - Date.now() >= 60000) return;
        const { id, device, refresh: refreshToken } = session;
        const next = await token("refresh_token", { refresh_token: refreshToken });
        if (started !== revision) throw accountChanged();
        if (next.id !== id) throw Object.assign(Error(signedOut), { rejected: true });
        if (device) next.device = device;
        save(next);
      };
      const promise = (session.device ? withLock(update) : update()).catch(error => {
        if (error.rejected && started === revision) {
          revision++;
          save(undefined, signedOut);
          throw Object.assign(Error(signedOut), { paused: true });
        }
        throw error;
      }).finally(() => { if (refreshing?.promise === promise) refreshing = undefined; });
      refreshing = { revision: started, promise };
      return promise;
    }

    async function send(body, maySend = () => true) {
      checkPersistence();
      if (!session) throw accountChanged();
      const started = revision;
      if (session.expiresAt - Date.now() < 60000) await refresh();
      const authorize = () => {
        checkPersistence();
        if (started !== revision || !session || !maySend()) throw accountChanged();
        return request(projectUrl + "/functions/v1/vocabulary-intake", {
          ...body, headers: { ...body.headers, apikey: publicKey, Authorization: "Bearer " + session.access },
          redirect: "error",
        });
      };
      let response = await authorize();
      if (response.status === 401 && started === revision) { await refresh(); response = await authorize(); }
      if (started !== revision) throw accountChanged();
      if (response.status === 401) {
        revision++;
        save(undefined, signedOut);
        throw Object.assign(Error(signedOut), { paused: true });
      }
      return response;
    }

    async function signOut() {
      checkPersistence();
      const access = session?.access;
      const signingOut = ++revision;
      recovery = undefined;
      try { storage.removeItem(flowKey); } catch {}
      const finish = () => { if (signingOut === revision) save(undefined); };
      if (canRemember) await withLock(finish);
      else finish();
      if (access) await endSession(access);
    }

    function endSession(access) {
      return request(projectUrl + "/auth/v1/logout?scope=local", {
        method: "POST", headers: { apikey: publicKey, Authorization: "Bearer " + access },
        signal: AbortSignal.timeout(6000), redirect: "error",
      }).catch(() => {});
    }

    async function forgetDevice() {
      if (!canRemember) return;
      await withLock(() => {
        checkPersistence();
        if (!session?.device) return;
        const { device, ...tabSession } = session;
        revision++;
        save(tabSession, "This session now stays in this tab.");
      });
    }

    async function pkceChallenge(verifier) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    }

    async function beginFlow(purpose, remember = false, email) {
      if (!enrollmentRedirect) throw Error("Account access is unavailable.");
      const verifier = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
      const challenge = await pkceChallenge(verifier);
      const callback = new URL(enrollmentRedirect);
      callback.searchParams.set("mycello_auth", purpose);
      const target = purpose === "recover" ? recoveryStorage : storage;
      const key = purpose === "recover" ? recoveryKey : flowKey;
      target.setItem(key, JSON.stringify({ purpose, verifier, remember, email, expiresAt: Date.now() + 3600000 }));
      return { callback: callback.href, challenge };
    }

    async function googleSignIn(remember = false) {
      const { callback, challenge } = await beginFlow("google", remember);
      const authorize = new URL(projectUrl + "/auth/v1/authorize");
      authorize.search = new URLSearchParams({ provider: "google", redirect_to: callback,
        code_challenge: challenge, code_challenge_method: "s256" });
      return authorize.href;
    }

    async function startEmailFlow(purpose, email, password, remember = false) {
      if (!["confirm", "recover"].includes(purpose)) throw Error("Account access is unavailable.");
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email) || /[:/]/.test(email)) throw Error("Enter a valid email address.");
      if (purpose === "recover") return withRecoveryLock(async () => {
        let callback, challenge;
        try { ({ callback, challenge } = await beginFlow(purpose)); }
        catch { throw Error("Could not start password recovery. Check that this browser allows site storage and try again."); }
        try {
          const response = await authRequest("recover?redirect_to=" + encodeURIComponent(callback), {
            email, code_challenge: challenge, code_challenge_method: "s256",
          }).catch(() => { throw Error("Could not reach the account service. Check your connection and try again."); });
          if (response.ok) return;
          if (safeCode(await response.json().catch(() => null)) === "user_not_found") return;
          if (response.status === 429) throw Error("Wait a minute before requesting another reset email.");
          throw Error("Could not send a reset email. Try again later.");
        } catch (error) {
          try { recoveryStorage.removeItem(recoveryKey); } catch {}
          throw error;
        }
      });
      const { callback, challenge } = await beginFlow(purpose, remember, email.toLowerCase());
      const body = { email, password, code_challenge: challenge, code_challenge_method: "s256" };
      const response = await authRequest("signup?redirect_to=" + encodeURIComponent(callback), body);
      if (response.status === 422) return;
      if (!response.ok) throw Error("Could not send an email. Check the address and try again later.");
      const result = await response.json().catch(() => null);
      if (result?.access_token) throw Error("Email confirmation is unavailable. Contact the app owner.");
    }

    async function resendConfirmation(email) {
      const pending = JSON.parse(storage.getItem(flowKey) || "null");
      if (!enrollmentRedirect || pending?.purpose !== "confirm" || pending.expiresAt <= Date.now() ||
          pending.email !== email.toLowerCase())
        throw Error("Request a confirmation in this tab before resending it.");
      const callback = new URL(enrollmentRedirect);
      callback.searchParams.set("mycello_auth", "confirm");
      const response = await authRequest("resend?redirect_to=" + encodeURIComponent(callback.href), {
        type: "signup", email, code_challenge: await pkceChallenge(pending.verifier), code_challenge_method: "s256",
      });
      if (!response.ok && response.status !== 422) throw Error("Could not resend the confirmation. Try again later.");
    }

    async function completeEmailFlow(purpose, code) {
      if (purpose === "recover") {
        if (!enrollmentRedirect || typeof code !== "string" || !/^[\w.-]{1,512}$/.test(code) || recovery) throw Error(freshLink);
        if (recoveryExchange) return recoveryExchange;
        recoveryExchange = Promise.resolve().then(() => withRecoveryLock(async () => {
          let shared, legacy;
          try {
            shared = readFlow(recoveryStorage, recoveryKey);
            legacy = readFlow(storage, flowKey);
          } catch { throw Error("Password recovery could not read this browser’s site storage. Request a new reset email."); }
          const pending = recoveringLink(shared) ? shared : recoveringLink(legacy) ? legacy : null;
          if (!pending) {
            try { if (shared) recoveryStorage.removeItem(recoveryKey); } catch {}
            if (shared || legacy?.purpose === "recover") throw Error(freshLink);
            throw Error("This browser cannot verify the reset link. Return to the browser that requested it or request a new reset email here.");
          }
          const started = ++revision;
          let next;
          try { next = await token("pkce", { auth_code: code, code_verifier: pending.verifier }); }
          catch (error) {
            throw Object.assign(Error(error.status && error.status < 500 && error.status !== 429 ? freshLink :
              "Could not verify the reset link. Check your connection and request a new reset email."), { code: error.code });
          }
          // Only a successful exchange consumes the verifier. A mismatched older link must leave the current request available.
          try {
            if (pending === shared) recoveryStorage.removeItem(recoveryKey);
            else storage.removeItem(flowKey);
          } catch {}
          if (started !== revision) throw accountChanged();
          recovery = next;
          notice = "";
          changed();
        })).finally(() => { recoveryExchange = undefined; });
        return recoveryExchange;
      }
      const pending = JSON.parse(storage.getItem(flowKey) || "null");
      if (!enrollmentRedirect || !pending || !["confirm", "google"].includes(purpose) ||
          pending.purpose !== purpose || pending.expiresAt <= Date.now() ||
          !/^[a-f0-9]{64}$/.test(pending.verifier))
        throw Error("Continue sign-in in the same tab that requested it, or start again.");
      storage.removeItem(flowKey);
      if (!code) throw Error("Sign-in was canceled or the link expired. Start again.");
      const started = ++revision;
      const next = await token("pkce", { auth_code: code, code_verifier: pending.verifier });
      if (started !== revision) throw accountChanged();
      await storeSession(next, pending.remember, started, purpose === "confirm" ? "Email confirmed." : "");
    }

    async function finishRecovery(password) {
      if (passwordUpdate) throw Error("A password update is already in progress.");
      if (!recovery || recovery.expiresAt <= Date.now()) throw Object.assign(Error(freshLink), { recoveryExpired: true });
      const active = recovery;
      passwordUpdate = true;
      try {
        const response = await authRequest("user", { password }, active.access, "PUT")
          .catch(() => { throw Error("Could not reach the account service. Check your connection and try again."); });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          const code = safeCode(body);
          if (code === "weak_password") {
            const reasons = Array.isArray(body?.weak_password?.reasons) ? body.weak_password.reasons : [];
            const guidance = [reasons.includes("length") && "Use a longer password.",
              reasons.includes("characters") && "Use a wider mix of characters.",
              reasons.includes("pwned") && "Choose a password you haven’t used elsewhere."].filter(Boolean).join(" ");
            throw Object.assign(Error(guidance || "Choose a stronger password and try again."), { code });
          }
          if (code === "same_password") throw Object.assign(Error("Choose a password different from your current password."), { code });
          if (response.status === 401 || ["session_expired", "session_not_found", "bad_jwt"].includes(code))
            throw Object.assign(Error(freshLink), { code, recoveryExpired: true });
          throw Object.assign(Error("Could not update the password. Try again."), { code });
        }
      } finally { passwordUpdate = false; }
      recovery = undefined;
      if (session?.id === active.id) await signOut();
      notice = session ? "Password updated. Sign out of this account to sign in with the new password." :
        "Password updated. Sign in with the new password.";
      changed();
      void endSession(active.access);
    }

    function cancelRecovery() {
      const access = recovery?.access;
      recovery = undefined;
      if (access) void endSession(access);
      changed();
    }

    async function enroll() {
      if (!enrollmentRedirect) throw Error("Account enrollment is unavailable.");
      const response = await send({ method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "enroll", confirm: true }), signal: AbortSignal.timeout(12000) });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.enrolled !== true)
        throw Error(response.status === 403 ? "This account cannot join myCello at this time." : "Could not join myCello. Try again later.");
    }

    async function membership() {
      const response = await send({ method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "account" }), signal: AbortSignal.timeout(12000) });
      const result = await response.json().catch(() => null);
      if (response.status === 403 && result?.error === "This account does not have access to the dictionary pilot.")
        throw Object.assign(Error("This sign-in is outside the Mandarin pilot. Sign in with the approved Mandarin account."),
          { code: "pilot-account-required", status: response.status });
      if (response.status === 403)
        throw Object.assign(Error("This sign-in cannot check Mandarin membership here."),
          { code: "membership-access-denied", status: response.status });
      if (!response.ok || !["confirmation-required", "not-enrolled", "invited", "enrolled", "revoked"].includes(result?.membership))
        throw Object.assign(Error("Membership could not be checked. Try again."),
          { code: "membership-check-failed", status: response.status });
      return result;
    }

    return { account: () => session && ({ id: session.id, email: session.email }),
      state: () => ({ notice, storageWarning, recovering: Boolean(recovery), remembered: Boolean(session?.device), canRemember }),
      cancelRecovery, checkPersistence, completeEmailFlow, enroll, finishRecovery, forgetDevice, googleSignIn, membership, resendConfirmation, signIn, signOut, send, startEmailFlow };
  }

  if (typeof module !== "undefined") module.exports = { build, create };
  else root.DictionaryAuth = { build, create };
})(typeof globalThis === "undefined" ? this : globalThis);
