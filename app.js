const app = document.getElementById("app");
const sideSubsList = document.getElementById("side-subs-list");

const YT_WEB = "https://" + "www." + "youtube.com";
const YT_IMG = "https://" + "i.ytimg." + "com/vi/";

const API_HOSTS = [
  { type: "piped", url: "https://" + "pipedapi.kavin.rocks" },
  { type: "piped", url: "https://" + "api.piped.private.coffee" },
  { type: "inv", url: "https://" + "inv.nadeko.net" },
  { type: "inv", url: "https://" + "invidious.nerdvpn.de" }
];

const DISCOVERY_POOL = [
  { id: "UCHnyfMqiRRG1u-2MsSQLbXA", name: "Veritasium", tags: ["science", "physics", "math"] },
  { id: "UCBJycsmduvYEL83R_U4JriQ", name: "MKBHD", tags: ["tech", "phone", "review"] },
  { id: "UCXuqSBlHAE6Xw-yeJA0Tunw", name: "Linus Tech Tips", tags: ["tech", "pc", "gaming"] },
  { id: "UCsooa4yRKGN_zEE8iknghZA", name: "TED-Ed", tags: ["education", "history", "science"] },
  { id: "UCJ0-OtVpF0wOKEqT2Z1HEtA", name: "ElectroBOOM", tags: ["science", "engineering", "tech"] },
  { id: "UC2C_jShtL725hvbm1arSV9w", name: "CGP Grey", tags: ["education", "history", "maps"] },
  { id: "UC6nSFpj9HTCZ5t-N3Rm3-HA", name: "Vsauce", tags: ["science", "math", "philosophy"] },
  { id: "UCBa659QWEk1AI4Tg--mrJ2A", name: "Tom Scott", tags: ["tech", "travel", "history"] }
];

const DEFAULT_CFG = {
  bgMain: "#0f0f0f", bgSurface: "#1f1f1f", bgElevated: "#272727",
  textPrimary: "#f1f1f1", textSecondary: "#aaaaaa", accent: "#ff0000",
  radiusCard: 12, radiusPill: 20, gridMin: 300, gridGap: 20,
  sidebarWidth: 220, fontScale: 1, fontMain: "Roboto, system-ui, sans-serif",
  hideSidebar: false, hideTopics: false, hideBadges: false, hideMeta: false,
  cardHover: true, autoplay: true, noCookie: true, includeShortsInHome: false,
  likeWeight: 3, dislikeWeight: -5, recCount: 4
};

const getStore = (k, fallback) => JSON.parse(localStorage.getItem(k)) ?? fallback;
const setStore = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const getCfg = () => ({ ...DEFAULT_CFG, ...getStore("mytube_cfg", {}) });

function applySettings() {
  const c = getCfg();
  const r = document.documentElement.style;
  r.setProperty("--bg-main", c.bgMain);
  r.setProperty("--bg-surface", c.bgSurface);
  r.setProperty("--bg-elevated", c.bgElevated);
  r.setProperty("--text-primary", c.textPrimary);
  r.setProperty("--text-secondary", c.textSecondary);
  r.setProperty("--accent", c.accent);
  r.setProperty("--radius-card", c.radiusCard + "px");
  r.setProperty("--radius-pill", c.radiusPill + "px");
  r.setProperty("--grid-min", c.gridMin + "px");
  r.setProperty("--grid-gap", c.gridGap + "px");
  r.setProperty("--sidebar-width", c.sidebarWidth + "px");
  r.setProperty("--font-scale", c.fontScale);
  r.setProperty("--font-main", c.fontMain);

  document.body.classList.toggle("hide-sidebar", !!c.hideSidebar);
  document.body.classList.toggle("hide-topics", !!c.hideTopics);
  document.body.classList.toggle("hide-badges", !!c.hideBadges);
  document.body.classList.toggle("hide-meta", !!c.hideMeta);
  document.body.classList.toggle("card-hover", !!c.cardHover);
}

function updateCfg(patch) {
  setStore("mytube_cfg", { ...getCfg(), ...patch });
  applySettings();
}
function formatViews(n) {
  if (!n || isNaN(n)) return "";
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M views";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K views";
  return n + " views";
}

function formatDuration(sec) {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function renderSidebarSubs() {
  const subs = getStore("yt_subs", []);
  sideSubsList.innerHTML = subs.length
    ? subs.map((s) => `<a href="#/channel?id=${s.id}&n=${encodeURIComponent(s.name)}" class="nav-item">👤 ${s.name}</a>`).join("")
    : `<p class="video-meta" style="padding:4px 12px;">No subscriptions yet</p>`;
}

function toggleSubscribe(id, name) {
  if (!id) return false;
  const subs = getStore("yt_subs", []);
  const exists = subs.some((s) => s.id === id);
  setStore("yt_subs", exists ? subs.filter((s) => s.id !== id) : [{ id, name }, ...subs]);
  renderSidebarSubs();
  return !exists;
}

function normalizeVideos(rawList, type, fallbackCid = "", fallbackAuthor = "", isRec = false) {
  return rawList.map((v, idx) => {
    const vid = type === "piped" ? (v.url || "").split("v=")[1] : v.videoId;
    const cid = fallbackCid || (type === "piped" ? (v.uploaderUrl || "").split("/channel/")[1] : v.authorId) || "";
    const author = fallbackAuthor || (type === "piped" ? v.uploaderName : v.author) || "Channel";
    const views = type === "piped" ? v.views : v.viewCount;
    const dur = type === "piped" ? v.duration : v.lengthSeconds;
    const isShort = Boolean(v.isShort) || (dur > 0 && dur <= 61) || (v.title || "").toLowerCase().includes("#shorts");
    return {
      id: vid || "",
      title: v.title || "Untitled",
      channelTitle: author,
      channelId: cid,
      views: formatViews(views),
      duration: isShort ? "SHORT" : formatDuration(dur),
      isShort,
      uploadedText: type === "piped" ? (v.uploadedDate || "") : (v.publishedText || ""),
      pubDate: v.uploaded || (v.published ? v.published * 1000 : Date.now() - idx * 3600000),
      thumbnail: YT_IMG + vid + "/hqdefault.jpg",
      isRec
    };
  }).filter((x) => x.id);
}

async function fetchSearchItems(query) {
  for (const host of API_HOSTS) {
    try {
      const endpoint = host.type === "piped"
        ? `${host.url}/search?q=${encodeURIComponent(query)}&filter=videos`
        : `${host.url}/api/v1/search?q=${encodeURIComponent(query)}&type=video`;
      const res = await fetch(endpoint);
      if (!res.ok) continue;
      const data = await res.json();
      const raw = host.type === "piped" ? (data.items || []) : (Array.isArray(data) ? data : []);
      const items = normalizeVideos(raw, host.type);
      if (items.length) return items;
    } catch (_) {}
  }
  return [];
}

async function fetchChannelVideos(channelId, isRec = false, channelName = "") {
  const lookup = channelName || (DISCOVERY_POOL.find((c) => c.id === channelId)?.name) || "";
  if (!lookup && !channelId) return [];
  const key = "ch_v5_" + (channelId || lookup);
  const cached = getStore(key, null);
  if (cached && Date.now() < cached.expiry) return cached.items.map((v) => ({ ...v, isRec }));

  const results = await fetchSearchItems(lookup);
  const filtered = results.filter(
    (v) => (channelId && v.channelId === channelId) || v.channelTitle.toLowerCase().includes(lookup.toLowerCase())
  );
  const finalItems = (filtered.length ? filtered : results).slice(0, 10).map((v) => ({ ...v, isRec }));
  if (finalItems.length) setStore(key, { items: finalItems, expiry: Date.now() + 30 * 60 * 1000 });
  return finalItems;
}
function updateAffinity(video, weight = 1) {
  const kw = getStore("yt_keywords", {});
  (video.title + " " + video.channelTitle).toLowerCase().split(/\W+/)
    .filter((w) => w.length > 3).forEach((w) => (kw[w] = (kw[w] || 0) + weight));
  setStore("yt_keywords", kw);
  if (video.channelId) {
    const chScore = getStore("yt_ch_scores", {});
    chScore[video.channelId] = (chScore[video.channelId] || 0) + weight * 2;
    setStore("yt_ch_scores", chScore);
  }
}

function toggleReaction(video, type) {
  const cfg = getCfg();
  const liked = getStore("yt_liked", []);
  const disliked = getStore("yt_disliked", []);
  if (type === "like") {
    const exists = liked.some((v) => v.id === video.id);
    setStore("yt_liked", exists ? liked.filter((v) => v.id !== video.id) : [video, ...liked]);
    setStore("yt_disliked", disliked.filter((id) => id !== video.id));
    updateAffinity(video, exists ? -cfg.likeWeight : cfg.likeWeight);
    return exists ? "none" : "like";
  }
  const exists = disliked.includes(video.id);
  setStore("yt_disliked", exists ? disliked.filter((id) => id !== video.id) : [video.id, ...disliked]);
  setStore("yt_liked", liked.filter((v) => v.id !== video.id));
  updateAffinity(video, exists ? -cfg.dislikeWeight : cfg.dislikeWeight);
  return exists ? "none" : "dislike";
}

async function renderForYou(topic = "All") {
  const cfg = getCfg();
  if (topic !== "All") {
    app.innerHTML = `<p class="status-msg">Loading ${topic} videos...</p>`;
    return renderGrid(await fetchSearchItems(topic));
  }
  app.innerHTML = `<p class="status-msg">Building your MyTube feed...</p>`;
  const subs = getStore("yt_subs", []);
  const subIds = new Set(subs.map((s) => s.id));
  const kw = getStore("yt_keywords", {});
  const chScores = getStore("yt_ch_scores", {});
  const disliked = new Set(getStore("yt_disliked", []));
  const hIds = new Set(getStore("yt_history", []).map((h) => h.id));

  const recChannels = DISCOVERY_POOL.filter((c) => !subIds.has(c.id))
    .map((c) => ({ ...c, s: c.tags.reduce((a, t) => a + (kw[t] || 0), 0) + (chScores[c.id] || 0) + Math.random() }))
    .sort((a, b) => b.s - a.s).slice(0, cfg.recCount);

  const tasks = [...subs.slice(0, 8).map((s) => fetchChannelVideos(s.id, false, s.name)), ...recChannels.map((c) => fetchChannelVideos(c.id, true, c.name))];
  let all = (await Promise.all(tasks)).flat().filter((v) => !disliked.has(v.id));
  if (!cfg.includeShortsInHome) all = all.filter((v) => !v.isShort);

  const now = Date.now();
  all.sort((a, b) => ((chScores[b.channelId] || 0) + (hIds.has(b.id) ? -200 : 0) - (now - b.pubDate) / 3600000) - ((chScores[a.channelId] || 0) + (hIds.has(a.id) ? -200 : 0) - (now - a.pubDate) / 3600000));
  renderGrid(all.slice(0, 30));
}

async function renderShorts(idx = 0) {
  app.innerHTML = `<p class="status-msg">Loading Shorts...</p>`;
  const subs = getStore("yt_subs", []);
  const query = subs.length ? subs[Math.floor(Math.random() * subs.length)].name + " #shorts" : "trending #shorts";
  const list = getStore("yt_shorts_cache", []).length ? getStore("yt_shorts_cache", []) : await fetchSearchItems(query);
  if (!list.length) { app.innerHTML = `<p class="status-msg">No Shorts found right now.</p>`; return; }
  setStore("yt_shorts_cache", list);

  const cur = list[((idx % list.length) + list.length) % list.length];
  const cfg = getCfg();
  const embedHost = cfg.noCookie ? "https://" + "www.youtube-nocookie." + "com/embed/" : YT_WEB + "/embed/";
  const isLiked = getStore("yt_liked", []).some((v) => v.id === cur.id);

  app.innerHTML = `
    <div class="shorts-stage">
      <div class="short-frame"><iframe src="${embedHost}${cur.id}?autoplay=${cfg.autoplay ? 1 : 0}&loop=1&playlist=${cur.id}" allowfullscreen></iframe></div>
      <div style="text-align:center;max-width:390px;">
        <strong>${cur.title}</strong>
        <p class="video-meta">${cur.channelTitle}</p>
      </div>
      <div class="action-pills" style="display:flex;gap:10px;">
        <button id="sh-prev" class="chip">⬆ Prev</button>
        <button id="sh-like" class="pill-btn ${isLiked ? "active" : ""}" style="background:var(--bg-elevated);border-radius:20px;">👍 Like</button>
        <button id="sh-next" class="chip">⬇ Next</button>
      </div>
    </div>
  `;
  document.getElementById("sh-prev").onclick = () => renderShorts(idx - 1);
  document.getElementById("sh-next").onclick = () => renderShorts(idx + 1);
  document.getElementById("sh-like").onclick = (e) => { const st = toggleReaction(cur, "like"); e.target.classList.toggle("active", st === "like"); };
}
function cardHtml(v) {
  const href = v.isShort
    ? `#/shorts`
    : `#/watch?v=${v.id}&c=${v.channelId}&t=${encodeURIComponent(v.title)}&a=${encodeURIComponent(v.channelTitle)}&vw=${encodeURIComponent(v.views || "")}&dt=${encodeURIComponent(v.uploadedText || "")}`;
  const stats = [v.views, v.uploadedText].filter(Boolean).join(" • ");
  return `
    <div class="video-card">
      <a href="${href}" style="text-decoration:none;color:inherit;">
        <div class="thumb-box">
          ${v.isRec ? `<span class="badge-rec">Recommended</span>` : ""}
          ${v.duration ? `<span class="duration-badge">${v.duration}</span>` : ""}
          <img src="${v.thumbnail}" alt="" loading="lazy" />
        </div>
        <div class="video-title">${v.title}</div>
      </a>
      <a href="#/channel?id=${v.channelId}&n=${encodeURIComponent(v.channelTitle)}" class="video-meta" style="text-decoration:none;">${v.channelTitle}</a>
      ${stats ? `<span class="video-meta" style="margin-top:0;">${stats}</span>` : ""}
    </div>
  `;
}

function renderGrid(videos, topHtml = "") {
  app.innerHTML = topHtml + `<div class="video-grid">${videos.map(cardHtml).join("")}</div>`;
}

async function renderSubscriptionsFeed() {
  const subs = getStore("yt_subs", []);
  if (!subs.length) { app.innerHTML = `<p class="status-msg">No subscriptions yet! Search or click a channel to subscribe.</p>`; return; }
  app.innerHTML = `<p class="status-msg">Loading your subscriptions...</p>`;
  const results = await Promise.all(subs.slice(0, 12).map((s) => fetchChannelVideos(s.id, false, s.name)));
  renderGrid(results.flat().slice(0, 36));
}

async function renderChannel(channelId, channelName) {
  app.innerHTML = `<p class="status-msg">Loading ${channelName}...</p>`;
  const videos = await fetchChannelVideos(channelId, false, channelName);
  const isSubbed = getStore("yt_subs", []).some((s) => s.id === channelId);
  renderGrid(videos, `<div class="watch-bar" style="margin-bottom:20px;"><h1>${channelName}</h1><button id="ch-sub-btn" class="btn-sub ${isSubbed ? "subscribed" : ""}">${isSubbed ? "Subscribed ✓" : "Subscribe"}</button></div>`);
  document.getElementById("ch-sub-btn").onclick = (e) => { const s = toggleSubscribe(channelId, channelName); e.target.textContent = s ? "Subscribed ✓" : "Subscribe"; e.target.classList.toggle("subscribed", s); };
}

async function renderWatch(params) {
  const vid = params.get("v");
  const cid = params.get("c") || "";
  const title = params.get("t") || "YouTube Video";
  const author = params.get("a") || "Channel";
  const views = params.get("vw") || "";
  const uploadedText = params.get("dt") || "";

  const videoObj = { id: vid, channelId: cid, title, channelTitle: author, views, uploadedText, thumbnail: YT_IMG + vid + "/hqdefault.jpg" };
  setStore("yt_history", [videoObj, ...getStore("yt_history", []).filter((h) => h.id !== vid)].slice(0, 100));
  updateAffinity(videoObj, 1);

  const cfg = getCfg();
  const embedHost = cfg.noCookie ? "https://" + "www.youtube-nocookie." + "com/embed/" : YT_WEB + "/embed/";
  const isSubbed = getStore("yt_subs", []).some((s) => s.id === cid);
  const isLiked = getStore("yt_liked", []).some((v) => v.id === vid);
  const isDisliked = getStore("yt_disliked", []).includes(vid);

  app.innerHTML = `
    <div class="watch-layout">
      <div>
        <div class="player-box"><iframe src="${embedHost}${vid}?autoplay=${cfg.autoplay ? 1 : 0}" allowfullscreen></iframe></div>
        <h1 style="font-size:1.25rem;margin-top:12px;">${title}</h1>
        <div class="watch-bar">
          <div style="display:flex;align-items:center;gap:14px;">
            <a href="#/channel?id=${cid}&n=${encodeURIComponent(author)}" style="color:var(--text-primary);font-weight:700;text-decoration:none;">${author}</a>
            ${cid ? `<button id="watch-sub-btn" class="btn-sub ${isSubbed ? "subscribed" : ""}">${isSubbed ? "Subscribed ✓" : "Subscribe"}</button>` : ""}
          </div>
          <div style="display:flex;gap:8px;">
            <div class="pill-group">
              <button id="like-btn" class="pill-btn ${isLiked ? "active" : ""}">👍 Like</button>
              <button id="dislike-btn" class="pill-btn ${isDisliked ? "active" : ""}">👎</button>
            </div>
            <a href="${YT_WEB}/watch?v=${vid}" target="_blank" rel="noopener" class="pill-btn" style="background:var(--bg-elevated);border-radius:var(--radius-pill);text-decoration:none;">↗ YouTube</a>
          </div>
        </div>
        <div class="stats-box"><strong>${[views, uploadedText].filter(Boolean).join(" • ") || "YouTube Video"}</strong></div>
      </div>
      <aside id="related-sidebar" style="display:flex;flex-direction:column;gap:14px;"><p class="video-meta">Loading related...</p></aside>
    </div>
  `;

  const subBtn = document.getElementById("watch-sub-btn");
  if (subBtn) subBtn.onclick = () => { const s = toggleSubscribe(cid, author); subBtn.textContent = s ? "Subscribed ✓" : "Subscribe"; subBtn.classList.toggle("subscribed", s); };
  document.getElementById("like-btn").onclick = (e) => { const st = toggleReaction(videoObj, "like"); e.target.classList.toggle("active", st === "like"); document.getElementById("dislike-btn").classList.remove("active"); };
  document.getElementById("dislike-btn").onclick = (e) => { const st = toggleReaction(videoObj, "dislike"); e.target.classList.toggle("active", st === "dislike"); document.getElementById("like-btn").classList.remove("active"); };

  const related = await fetchSearchItems(title.split(" ").slice(0, 4).join(" "));
  const sidebar = document.getElementById("related-sidebar");
  if (sidebar) sidebar.innerHTML = related.filter((v) => v.id !== vid).slice(0, 8).map(cardHtml).join("");
}
function renderSettings() {
  const c = getCfg();
  const presets = {
    dark: { bgMain: "#0f0f0f", bgSurface: "#1f1f1f", bgElevated: "#272727", textPrimary: "#f1f1f1", accent: "#ff0000" },
    amoled: { bgMain: "#000000", bgSurface: "#0d0d0d", bgElevated: "#1a1a1a", textPrimary: "#ffffff", accent: "#ff0000" },
    light: { bgMain: "#ffffff", bgSurface: "#f2f2f2", bgElevated: "#e5e5e5", textPrimary: "#0f0f0f", accent: "#cc0000" },
    midnight: { bgMain: "#0b1120", bgSurface: "#1e293b", bgElevated: "#334155", textPrimary: "#f8fafc", accent: "#38bdf8" },
    forest: { bgMain: "#0c1810", bgSurface: "#162b1e", bgElevated: "#22422e", textPrimary: "#ecfdf5", accent: "#22c55e" }
  };

  app.innerHTML = `
    <h1 style="margin-bottom:16px;">⚙️ MyTube Studio Settings</h1>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
      ${Object.keys(presets).map((p) => `<button class="chip" data-preset="${p}">Theme: ${p.toUpperCase()}</button>`).join("")}
      <button id="reset-cfg" class="chip" style="background:var(--accent);color:#fff;">Reset All</button>
    </div>
    <div class="settings-grid">
      <div class="settings-card">
        <h3>🎨 Colors & Surfaces</h3>
        <div class="setting-row"><span>Accent Color</span><input type="color" data-k="accent" value="${c.accent}"></div>
        <div class="setting-row"><span>Background</span><input type="color" data-k="bgMain" value="${c.bgMain}"></div>
        <div class="setting-row"><span>Card Surface</span><input type="color" data-k="bgSurface" value="${c.bgSurface}"></div>
        <div class="setting-row"><span>Elevated Pills</span><input type="color" data-k="bgElevated" value="${c.bgElevated}"></div>
        <div class="setting-row"><span>Primary Text</span><input type="color" data-k="textPrimary" value="${c.textPrimary}"></div>
      </div>
      <div class="settings-card">
        <h3>📐 Geometry, Grid & Typography</h3>
        <div class="setting-row"><span>Card Radius (${c.radiusCard}px)</span><input type="range" min="0" max="32" data-k="radiusCard" value="${c.radiusCard}"></div>
        <div class="setting-row"><span>Pill Radius (${c.radiusPill}px)</span><input type="range" min="0" max="32" data-k="radiusPill" value="${c.radiusPill}"></div>
        <div class="setting-row"><span>Min Card Width (${c.gridMin}px)</span><input type="range" min="200" max="460" data-k="gridMin" value="${c.gridMin}"></div>
        <div class="setting-row"><span>Grid Gap (${c.gridGap}px)</span><input type="range" min="6" max="40" data-k="gridGap" value="${c.gridGap}"></div>
        <div class="setting-row"><span>Sidebar Width (${c.sidebarWidth}px)</span><input type="range" min="160" max="320" data-k="sidebarWidth" value="${c.sidebarWidth}"></div>
        <div class="setting-row"><span>Font Scale (${c.fontScale}x)</span><input type="range" min="0.8" max="1.3" step="0.05" data-k="fontScale" value="${c.fontScale}"></div>
        <div class="setting-row"><span>Font Family</span><select data-k="fontMain"><option value="Roboto, system-ui, sans-serif">Default Sans</option><option value="Georgia, serif">Editorial Serif</option><option value="monospace">Developer Mono</option></select></div>
      </div>
      <div class="settings-card">
        <h3>👁️ Layout Toggles & Playback</h3>
        <div class="setting-row"><span>Hide Left Sidebar</span><input type="checkbox" data-k="hideSidebar" ${c.hideSidebar ? "checked" : ""}></div>
        <div class="setting-row"><span>Hide Top Category Bar</span><input type="checkbox" data-k="hideTopics" ${c.hideTopics ? "checked" : ""}></div>
        <div class="setting-row"><span>Hide Thumbnail Badges</span><input type="checkbox" data-k="hideBadges" ${c.hideBadges ? "checked" : ""}></div>
        <div class="setting-row"><span>Hide Card Views/Dates</span><input type="checkbox" data-k="hideMeta" ${c.hideMeta ? "checked" : ""}></div>
        <div class="setting-row"><span>Thumbnail Hover Zoom</span><input type="checkbox" data-k="cardHover" ${c.cardHover ? "checked" : ""}></div>
        <div class="setting-row"><span>Autoplay Videos</span><input type="checkbox" data-k="autoplay" ${c.autoplay ? "checked" : ""}></div>
        <div class="setting-row"><span>Privacy No-Cookie Player</span><input type="checkbox" data-k="noCookie" ${c.noCookie ? "checked" : ""}></div>
        <div class="setting-row"><span>Show Shorts in Home Feed</span><input type="checkbox" data-k="includeShortsInHome" ${c.includeShortsInHome ? "checked" : ""}></div>
      </div>
      <div class="settings-card">
        <h3>🧠 Algorithm & Data</h3>
        <div class="setting-row"><span>Like Boost (+${c.likeWeight})</span><input type="range" min="1" max="10" data-k="likeWeight" value="${c.likeWeight}"></div>
        <div class="setting-row"><span>Dislike Penalty (${c.dislikeWeight})</span><input type="range" min="-15" max="-1" data-k="dislikeWeight" value="${c.dislikeWeight}"></div>
        <div class="setting-row"><span>Discovery Channels (${c.recCount})</span><input type="range" min="0" max="8" data-k="recCount" value="${c.recCount}"></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button id="export-btn" class="chip">Export Backup</button>
          <button id="clear-cache-btn" class="chip">Clear Cache</button>
        </div>
      </div>
    </div>
  `;

  app.querySelectorAll("[data-preset]").forEach((b) => (b.onclick = () => { updateCfg(presets[b.dataset.preset]); renderSettings(); }));
  app.querySelectorAll("[data-k]").forEach((el) => {
    el.oninput = () => updateCfg({ [el.dataset.k]: el.type === "checkbox" ? el.checked : (el.type === "range" ? Number(el.value) : el.value) });
  });
  document.getElementById("reset-cfg").onclick = () => { localStorage.removeItem("mytube_cfg"); applySettings(); renderSettings(); };
  document.getElementById("clear-cache-btn").onclick = () => { Object.keys(localStorage).filter((k) => k.startsWith("ch_v") || k === "yt_shorts_cache").forEach((k) => localStorage.removeItem(k)); alert("Feed cache cleared!"); };
  document.getElementById("export-btn").onclick = () => { navigator.clipboard.writeText(JSON.stringify(localStorage)); alert("All MyTube settings & subscriptions copied to clipboard!"); };
}

document.getElementById("menu-toggle").onclick = () => document.getElementById("sidebar").classList.toggle("collapsed");
document.getElementById("search-form").onsubmit = (e) => { e.preventDefault(); const q = document.getElementById("search-input").value.trim(); if (q) { localStorage.removeItem("yt_shorts_cache"); window.location.hash = "#/search?q=" + encodeURIComponent(q); } };
document.querySelectorAll(".chip[data-topic]").forEach((btn) => { btn.onclick = () => { document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active")); btn.classList.add("active"); window.location.hash = "#/"; renderForYou(btn.dataset.topic); }; });

function router() {
  applySettings();
  renderSidebarSubs();
  const hash = window.location.hash || "#/";
  const params = new URLSearchParams(hash.split("?")[1] || "");
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.nav === hash.split("?")[0]));
  if (hash.startsWith("#/watch")) renderWatch(params);
  else if (hash.startsWith("#/shorts")) renderShorts(0);
  else if (hash.startsWith("#/settings")) renderSettings();
  else if (hash.startsWith("#/search")) fetchSearchItems(params.get("q") || "").then(renderGrid);
  else if (hash.startsWith("#/channel")) renderChannel(params.get("id"), params.get("n") || "Channel");
  else if (hash.startsWith("#/subs")) renderSubscriptionsFeed();
  else if (hash.startsWith("#/history")) { const h = getStore("yt_history", []); renderGrid(h, `<h2 style="margin-bottom:16px;">Watch History</h2>`); }
  else if (hash.startsWith("#/liked")) { const l = getStore("yt_liked", []); renderGrid(l, `<h2 style="margin-bottom:16px;">Liked Videos</h2>`); }
  else renderForYou("All");
}

window.addEventListener("hashchange", router);
window.addEventListener("load", router);
