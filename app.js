(function () {
  const cfg = window.VARASTO_CONFIG;
  const $ = (id) => document.getElementById(id);

  const state = { products: [], loadError: "", editing: null, photoBlob: null, busy: false };

  // ---------- Näkymät ----------
  function show(view) {
    for (const v of ["login", "list", "form"]) $(`view-${v}`).hidden = v !== view;
    $("signout").hidden = view === "login";
    window.scrollTo(0, 0);
  }

  function route() {
    if (!Drive.isSignedIn()) return show("login");
    const h = location.hash;
    if (h === "#lisaa") return openForm(null);
    if (h.startsWith("#muokkaa/")) {
      const p = state.products.find((x) => x.id === decodeURIComponent(h.slice(9)));
      if (p) return openForm(p);
    }
    show("list");
    renderList();
  }

  function toast(msg, isError) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.toggle("error", !!isError);
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.hidden = true), 3000);
  }

  // ---------- Kirjautuminen ----------
  window.onGisLoaded = () => {
    if (!cfg.GOOGLE_CLIENT_ID) { $("config-warning").hidden = false; return; }
    Drive.init();
  };

  $("signin").addEventListener("click", async () => {
    if (!cfg.GOOGLE_CLIENT_ID) { $("config-warning").hidden = false; return; }
    try {
      await Drive.signIn("consent");
      await refresh();
      route();
    } catch (e) {
      toast("Kirjautuminen epäonnistui: " + e.message, true);
    }
  });

  $("signout").addEventListener("click", () => {
    Drive.signOut();
    state.products = [];
    location.hash = "";
    show("login");
  });

  // ---------- Lista ----------
  async function refresh() {
    $("list-status").textContent = "Ladataan…";
    state.loadError = "";
    try {
      state.products = await Drive.loadProducts();
    } catch (e) {
      state.loadError = "Lataus epäonnistui: " + e.message;
    }
    updateShelfSuggestions();
  }

  function norm(s) { return String(s ?? "").toLocaleLowerCase("fi"); }

  function sortKey(p) {
    return [norm(p.shelf), norm(p.slot), norm(p.name)].join("\u0000");
  }

  function renderList() {
    const term = norm($("search").value.trim());
    const items = state.products
      .filter((p) => !term || [p.name, p.shelf, p.slot, p.color].some((v) => norm(v).includes(term)))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b), "fi", { numeric: true }));

    const ul = $("product-list");
    ul.replaceChildren();
    $("list-status").textContent =
      state.loadError ||
      (!state.products.length ? "Varasto on tyhjä. Lisää ensimmäinen tuote +-painikkeella." :
       !items.length ? "Ei hakutuloksia." : "");

    for (const p of items) {
      const li = document.createElement("li");
      li.className = "product";
      li.innerHTML = `
        <button class="open" aria-label="Muokkaa">
          ${p.thumb ? `<img src="${p.thumb}" alt="">` : `<span class="noimg">📦</span>`}
          <span class="info">
            <span class="name"></span>
            <span class="loc"></span>
            <span class="color"></span>
          </span>
        </button>
        <span class="qty">
          <button class="dec" aria-label="Vähennä">−</button>
          <span class="n"></span>
          <button class="inc" aria-label="Lisää">+</button>
        </span>`;
      li.querySelector(".name").textContent = p.name;
      li.querySelector(".loc").textContent =
        `Hylly ${p.shelf}` + (p.slot ? ` · paikka ${p.slot}` : "");
      li.querySelector(".color").textContent = p.color || "";
      li.querySelector(".n").textContent = p.qty;
      li.querySelector(".open").onclick = () => (location.hash = "#muokkaa/" + encodeURIComponent(p.id));
      li.querySelector(".dec").onclick = () => changeQty(p.id, -1);
      li.querySelector(".inc").onclick = () => changeQty(p.id, +1);
      ul.appendChild(li);
    }
  }

  async function changeQty(id, delta) {
    const local = state.products.find((p) => p.id === id);
    if (!local || (local.qty <= 0 && delta < 0)) return;
    local.qty = Math.max(0, local.qty + delta);
    renderList();
    try {
      state.products = await Drive.updateProducts((list) => {
        const p = list.find((x) => x.id === id);
        if (p) { p.qty = Math.max(0, (Number(p.qty) || 0) + delta); p.updatedAt = new Date().toISOString(); }
        return list;
      });
      renderList();
    } catch (e) {
      toast("Määrän tallennus epäonnistui: " + e.message, true);
      await refresh(); renderList();
    }
  }

  $("search").addEventListener("input", renderList);
  $("open-add").addEventListener("click", () => (location.hash = "#lisaa"));

  function updateShelfSuggestions() {
    const shelves = [...new Set(state.products.map((p) => p.shelf).filter(Boolean))].sort();
    $("shelves").replaceChildren(...shelves.map((s) => Object.assign(document.createElement("option"), { value: s })));
  }

  // ---------- Lomake ----------
  function openForm(p) {
    state.editing = p;
    state.photoBlob = null;
    $("product-form").reset();
    $("form-error").hidden = true;
    $("form-title").textContent = p ? "Muokkaa tuotetta" : "Lisää tuote";
    $("delete").hidden = !p;
    $("f-name").value = p?.name ?? "";
    $("f-shelf").value = p?.shelf ?? "";
    $("f-slot").value = p?.slot ?? "";
    $("f-qty").value = p?.qty ?? 1;
    $("f-color").value = p?.color ?? "";
    setPreview(p?.thumb || null);
    if (p?.photoId) {
      Drive.photoUrl(p.photoId).then((url) => {
        if (state.editing === p && !state.photoBlob) setPreview(url);
      }).catch(() => {});
    }
    show("form");
  }

  function setPreview(src) {
    $("photo-preview").hidden = !src;
    $("photo-placeholder").hidden = !!src;
    if (src) $("photo-preview").src = src;
  }

  $("f-photo").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.photoBlob = await resizeImage(file, 1600, 0.85);
      setPreview(URL.createObjectURL(state.photoBlob));
    } catch (_) {
      toast("Kuvaa ei voitu lukea", true);
    }
  });

  $("cancel").addEventListener("click", () => history.length > 1 ? history.back() : (location.hash = ""));

  $("product-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.busy) return;
    const name = $("f-name").value.trim();
    const shelf = $("f-shelf").value.trim();
    const qty = parseInt($("f-qty").value, 10);
    const err = !name ? "Anna tuotteelle nimi." :
                !shelf ? "Anna hylly." :
                !(qty >= 0) ? "Määrän pitää olla 0 tai enemmän." : "";
    if (err) { $("form-error").textContent = err; $("form-error").hidden = false; return; }

    const data = {
      name, shelf, qty,
      slot: $("f-slot").value.trim(),
      color: $("f-color").value.trim(),
    };
    setBusy(true);
    try {
      const editing = state.editing;
      const id = editing?.id || (crypto.randomUUID?.() || String(Date.now()) + Math.random().toString(16).slice(2));
      let photo = {};
      if (state.photoBlob) {
        const fname = `${safeName(name)}_${id.slice(0, 8)}.jpg`;
        photo.photoId = await Drive.uploadPhoto(state.photoBlob, fname);
        photo.thumb = await blobToDataUrl(await resizeImage(state.photoBlob, 200, 0.7));
      }
      const now = new Date().toISOString();
      let oldPhotoId = null;
      state.products = await Drive.updateProducts((list) => {
        const existing = list.find((x) => x.id === id);
        if (existing) {
          if (photo.photoId) oldPhotoId = existing.photoId;
          Object.assign(existing, data, photo, { updatedAt: now });
        } else {
          list.push({ id, ...data, ...photo, createdAt: now, updatedAt: now });
        }
        return list;
      });
      if (oldPhotoId) Drive.deleteFile(oldPhotoId).catch(() => {});
      updateShelfSuggestions();
      toast(editing ? "Muutokset tallennettu" : "Tuote lisätty");
      location.hash = "";
    } catch (e2) {
      $("form-error").textContent = "Tallennus epäonnistui: " + e2.message;
      $("form-error").hidden = false;
    } finally {
      setBusy(false);
    }
  });

  $("delete").addEventListener("click", async () => {
    const p = state.editing;
    if (!p || !confirm(`Poistetaanko "${p.name}"?`)) return;
    setBusy(true);
    try {
      state.products = await Drive.updateProducts((list) => list.filter((x) => x.id !== p.id));
      if (p.photoId) Drive.deleteFile(p.photoId).catch(() => {});
      toast("Tuote poistettu");
      location.hash = "";
    } catch (e) {
      toast("Poisto epäonnistui: " + e.message, true);
    } finally {
      setBusy(false);
    }
  });

  function setBusy(b) {
    state.busy = b;
    $("save").disabled = b;
    $("delete").disabled = b;
    $("save").textContent = b ? "Tallennetaan…" : "Tallenna";
  }

  // ---------- Kuva-apurit ----------
  function safeName(s) {
    return s.normalize("NFKD").replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "tuote";
  }

  async function resizeImage(fileOrBlob, maxSide, quality) {
    const bmp = await loadBitmap(fileOrBlob);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", quality));
  }

  async function loadBitmap(blob) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch (_) {}
    }
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = URL.createObjectURL(blob);
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.readAsDataURL(blob);
    });
  }

  // ---------- Käynnistys ----------
  window.addEventListener("hashchange", route);
  (async () => {
    if (Drive.isSignedIn()) await refresh();
    route();
  })();
})();
