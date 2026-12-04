// Google Drive -apuri: kirjautuminen, kansio, kuvat ja tuotelista.
// Käyttää vain drive.file-oikeutta: sovellus näkee ainoastaan itse luomansa tiedostot.
(function () {
  const API = "https://www.googleapis.com/drive/v3";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
  const SCOPE = "https://www.googleapis.com/auth/drive.file";
  const TOKEN_KEY = "varasto.token";
  const cfg = window.VARASTO_CONFIG;

  let tokenClient = null;
  let token = loadToken();
  let pending = null; // odottava kirjautumislupaus
  let folderId = null;
  let dataFileId = null;

  function loadToken() {
    try {
      const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY));
      if (t && t.expiresAt > Date.now() + 60_000) return t;
    } catch (_) {}
    return null;
  }

  function init() {
    if (!window.google?.accounts?.oauth2) return false;
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: cfg.GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (resp) => {
        const p = pending; pending = null;
        if (resp.error) { p?.reject(new Error(resp.error)); return; }
        token = { value: resp.access_token, expiresAt: Date.now() + resp.expires_in * 1000 };
        sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
        p?.resolve(token);
      },
      error_callback: (err) => {
        const p = pending; pending = null;
        p?.reject(new Error(err.type || "Kirjautuminen keskeytyi"));
      },
    });
    return true;
  }

  function signIn(prompt = "") {
    if (!tokenClient) return Promise.reject(new Error("Google-kirjautuminen ei ole latautunut"));
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      tokenClient.requestAccessToken({ prompt });
    });
  }

  function signOut() {
    if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token.value, () => {});
    token = null; folderId = null; dataFileId = null;
    sessionStorage.removeItem(TOKEN_KEY);
  }

  const isSignedIn = () => !!token && token.expiresAt > Date.now() + 60_000;

  async function authFetch(url, opts = {}, retry = true) {
    if (!isSignedIn()) await signIn("");
    const res = await fetch(url, {
      ...opts,
      headers: { ...(opts.headers || {}), Authorization: `Bearer ${token.value}` },
    });
    if (res.status === 401 && retry) {
      token = null;
      return authFetch(url, opts, false);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Drive-virhe ${res.status}: ${text.slice(0, 200)}`);
    }
    return res;
  }

  const q = (s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

  async function findOne(query) {
    const url = `${API}/files?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive&pageSize=1`;
    const data = await (await authFetch(url)).json();
    return data.files?.[0]?.id || null;
  }

  async function createMeta(meta, body, mime) {
    if (body === undefined) {
      const res = await authFetch(`${API}/files?fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(meta),
      });
      return (await res.json()).id;
    }
    const boundary = "varasto" + Math.random().toString(36).slice(2);
    const blob = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(meta),
      `\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`,
      body,
      `\r\n--${boundary}--`,
    ]);
    const res = await authFetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: blob,
    });
    return (await res.json()).id;
  }

  // Etsii varasto-kansion tai luo sen, jos sitä ei ole.
  async function ensureFolder() {
    if (folderId) return folderId;
    folderId = await findOne(
      `name='${q(cfg.DRIVE_FOLDER_NAME)}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    if (!folderId) {
      folderId = await createMeta({ name: cfg.DRIVE_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" });
    }
    return folderId;
  }

  async function ensureDataFile() {
    if (dataFileId) return dataFileId;
    const parent = await ensureFolder();
    dataFileId = await findOne(`name='${q(cfg.DATA_FILE_NAME)}' and '${parent}' in parents and trashed=false`);
    if (!dataFileId) {
      dataFileId = await createMeta(
        { name: cfg.DATA_FILE_NAME, parents: [parent], mimeType: "application/json" },
        JSON.stringify({ version: 1, products: [] }, null, 2),
        "application/json"
      );
    }
    return dataFileId;
  }

  async function loadProducts() {
    const id = await ensureDataFile();
    const res = await authFetch(`${API}/files/${id}?alt=media`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    return Array.isArray(data.products) ? data.products : [];
  }

  async function saveProducts(products) {
    const id = await ensureDataFile();
    await authFetch(`${UPLOAD}/files/${id}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: 1, products }, null, 2),
    });
  }

  // Lukee tuoreen listan, muuttaa sitä ja tallentaa (vähentää päällekirjoitusta usealta laitteelta).
  async function updateProducts(mutator) {
    const products = await loadProducts();
    const next = mutator(products) || products;
    await saveProducts(next);
    return next;
  }

  async function uploadPhoto(blob, name) {
    const parent = await ensureFolder();
    return createMeta({ name, parents: [parent] }, blob, blob.type || "image/jpeg");
  }

  async function deleteFile(id) {
    // Siirretään roskakoriin, jotta vahingossa poistetun voi palauttaa Drivesta.
    await authFetch(`${API}/files/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    });
  }

  async function photoUrl(id) {
    const res = await authFetch(`${API}/files/${id}?alt=media`);
    return URL.createObjectURL(await res.blob());
  }

  window.Drive = { init, signIn, signOut, isSignedIn, loadProducts, updateProducts, uploadPhoto, deleteFile, photoUrl };
})();
