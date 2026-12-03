(function (root) {
  "use strict";

  function create({ projectUrl, publicKey, storage, request = fetch }) {
    const storageKey = "myCelloVocabularyAuthV1";
    let session, refreshing, revision = 0;
    try {
      const saved = JSON.parse(storage.getItem(storageKey));
      if (saved?.id && saved.access && saved.refresh && Number.isFinite(saved.expiresAt)) session = saved;
    } catch {}

    function save(next) {
      session = next;
      try {
        if (next) storage.setItem(storageKey, JSON.stringify(next));
        else storage.removeItem(storageKey);
      } catch {}
    }

    async function token(grant, body) {
      const response = await request(projectUrl + "/auth/v1/token?grant_type=" + grant, {
        method: "POST", headers: { apikey: publicKey, "Content-Type": "application/json" }, body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000), cache: "no-store", redirect: "error",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const rejected = grant === "refresh_token" && [400, 401, 403].includes(response.status);
        throw Object.assign(Error(rejected ? "Sign in again to synchronize vocabulary." :
          response.status >= 500 || response.status === 429 ? "Sign-in is temporarily unavailable. Try again." : "Could not sign in. Check your account details."), { rejected });
      }
      if (!data?.user?.id || typeof data.access_token !== "string" || typeof data.refresh_token !== "string" ||
          !Number.isFinite(data.expires_in)) throw Error("The sign-in response was incomplete.");
      return { id: data.user.id, email: data.user.email || "", access: data.access_token,
        refresh: data.refresh_token, expiresAt: Date.now() + data.expires_in * 1000 };
    }

    async function signIn(email, password) {
      const started = ++revision;
      const next = await token("password", { email, password });
      if (revision === started) save(next);
    }

    async function refresh() {
      if (!session) throw Error("Sign in to synchronize vocabulary.");
      if (refreshing) return refreshing;
      const started = revision;
      refreshing = token("refresh_token", { refresh_token: session.refresh }).then(next => {
        if (started !== revision) throw Error("The dictionary account changed. Try again.");
        save(next);
      }).catch(error => {
        if (error.rejected && started === revision) save(undefined);
        throw error;
      }).finally(() => { refreshing = undefined; });
      return refreshing;
    }

    async function send(body) {
      if (!session) throw Error("Sign in to synchronize vocabulary.");
      const started = revision;
      if (session.expiresAt - Date.now() < 60000) await refresh();
      const authorize = () => request(projectUrl + "/functions/v1/vocabulary-intake", {
        ...body, headers: { ...body.headers, apikey: publicKey, Authorization: "Bearer " + session.access },
        redirect: "error",
      });
      let response = await authorize();
      if (response.status === 401 && started === revision) { await refresh(); response = await authorize(); }
      if (started !== revision) throw Error("The dictionary account changed. Try again.");
      if (response.status === 401) { save(undefined); throw Error("Sign in again to synchronize vocabulary."); }
      return response;
    }

    async function signOut() {
      const access = session?.access;
      revision++;
      save(undefined);
      if (access) await request(projectUrl + "/auth/v1/logout?scope=local", {
        method: "POST", headers: { apikey: publicKey, Authorization: "Bearer " + access },
        signal: AbortSignal.timeout(6000), redirect: "error",
      }).catch(() => {});
    }

    return { account: () => session && ({ id: session.id, email: session.email }), signIn, signOut, send };
  }

  if (typeof module !== "undefined") module.exports = { create };
  else root.DictionaryAuth = { create };
})(typeof globalThis === "undefined" ? this : globalThis);
