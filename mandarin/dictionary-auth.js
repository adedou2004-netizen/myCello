(function (root) {
  "use strict";

  const build = "auth-invitations.1";
  const signedOut = "Sign in again to synchronize vocabulary.";
  const accountChanged = () => Object.assign(Error("The dictionary account changed. Try again."), { paused: true });

  function create({ projectUrl, publicKey, storage, request = fetch, changed = () => {},
    enrollmentRedirect, durableStorage, withLock }) {
    const storageKey = "myCelloVocabularyAuthV1";
    const durableKey = "myCelloRememberedSessionV1";
    const flowKey = "myCelloEmailFlowV1";
    const canRemember = Boolean(durableStorage && withLock);
    let session, refreshing, recovery, revision = 0, notice = "", storageWarning = false;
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
        const needsConfirmation = grant === "password" && (data?.code || data?.error_code) === "email_not_confirmed";
        throw Object.assign(Error(rejected ? signedOut : needsConfirmation ? "Confirm your email before signing in." :
          response.status >= 500 || response.status === 429 ? "Sign-in is temporarily unavailable. Try again." : "Could not sign in. Check your account details."), { rejected });
      }
      if (!data?.user?.id || typeof data.access_token !== "string" || typeof data.refresh_token !== "string" ||
          !Number.isFinite(data.expires_in)) throw Error("The sign-in response was incomplete.");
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
      if (access) await request(projectUrl + "/auth/v1/logout?scope=local", {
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
      storage.setItem(flowKey, JSON.stringify({ purpose, verifier, remember, email, expiresAt: Date.now() + 3600000 }));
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
      const { callback, challenge } = await beginFlow(purpose, remember && purpose === "confirm",
        purpose === "confirm" ? email.toLowerCase() : undefined);
      const body = { email, code_challenge: challenge, code_challenge_method: "s256" };
      if (purpose === "confirm") body.password = password;
      const endpoint = purpose === "confirm" ? "signup" : "recover";
      const response = await authRequest(endpoint + "?redirect_to=" + encodeURIComponent(callback), body);
      if (purpose === "confirm" && response.status === 422) return;
      if (!response.ok) throw Error("Could not send an email. Check the address and try again later.");
      if (purpose === "confirm") {
        const result = await response.json().catch(() => null);
        if (result?.access_token) throw Error("Email confirmation is unavailable. Contact the app owner.");
      }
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
      const pending = JSON.parse(storage.getItem(flowKey) || "null");
      if (!enrollmentRedirect || !pending || !["confirm", "recover", "google"].includes(purpose) ||
          pending.purpose !== purpose || pending.expiresAt <= Date.now() ||
          !/^[a-f0-9]{64}$/.test(pending.verifier))
        throw Error("Continue sign-in in the same tab that requested it, or start again.");
      storage.removeItem(flowKey);
      if (!code) throw Error("Sign-in was canceled or the link expired. Start again.");
      const started = ++revision;
      const next = await token("pkce", { auth_code: code, code_verifier: pending.verifier });
      if (started !== revision) throw accountChanged();
      if (purpose === "recover") {
        recovery = next;
        notice = "";
        changed();
      } else {
        await storeSession(next, pending.remember, started, purpose === "confirm" ? "Email confirmed." : "");
      }
    }

    async function finishRecovery(password) {
      if (!recovery || recovery.expiresAt <= Date.now()) throw Error("Request a new password reset link.");
      const active = recovery;
      const response = await authRequest("user", { password }, active.access, "PUT");
      if (!response.ok) throw Error("Could not update the password. Check the password and try again.");
      recovery = undefined;
      if (session?.id === active.id) await signOut();
      notice = "Password updated. Sign in with the new password.";
      changed();
      void request(projectUrl + "/auth/v1/logout?scope=local", {
        method: "POST", headers: { apikey: publicKey, Authorization: "Bearer " + active.access },
        signal: AbortSignal.timeout(6000), redirect: "error",
      }).catch(() => {});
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
      if (!response.ok || !["confirmation-required", "not-enrolled", "invited", "enrolled", "revoked"].includes(result?.membership))
        throw Error("Membership could not be checked. Try again.");
      return result;
    }

    return { account: () => session && ({ id: session.id, email: session.email }),
      state: () => ({ notice, storageWarning, recovering: Boolean(recovery), remembered: Boolean(session?.device), canRemember }),
      checkPersistence, completeEmailFlow, enroll, finishRecovery, forgetDevice, googleSignIn, membership, resendConfirmation, signIn, signOut, send, startEmailFlow };
  }

  if (typeof module !== "undefined") module.exports = { build, create };
  else root.DictionaryAuth = { build, create };
})(typeof globalThis === "undefined" ? this : globalThis);
