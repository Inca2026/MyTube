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

const getStore = (k, fallback) => JSON.parse(localStorage.getItem(k)) || fallback;
const setStore = (k, v) => localStorage.setItem(k, JSON.stringify(v));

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
  if (!subs.length) {
    sideSubsList.innerHTML = `<p class="video-meta" style="padding:4px 12px;">No subscriptions yet</p>`;
    return;
  }
  sideSubsList.innerHTML = subs
    .map((s) => `<a href="#/channel?id=${s.id}&n=${encodeURIComponent(s.name)}" class="nav-item">👤 ${s.name}</a>`)
    .join("");
}

function toggleSubscribe(id, name) {
  if (!id) return false;
  const subs = getStore("yt_subs", []);
  const exists = subs.some((s) => s.id === id);
  const updated = exists ? subs.filter((s) => s.id !== id) : [{ id, name }, ...subs];
  setStore("yt_subs", updated);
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
    const uploadedText = type === "piped" ? (v.uploadedDate || "") : (v.publishedText || "");
    const pub = v.uploaded || (v.published ? v.published * 1000 : Date.now() - idx * 3600000);
    return {
      id: vid || "",
      title: v.title || "Untitled",
      channelTitle: author,
      channelId: cid,
      views: formatViews(views),
      duration: formatDuration(dur),
      uploadedText,
      pubDate: pub,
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

  const key = "ch_v4_" + (channelId || lookup);
  const cached = getStore(key, null);
  if (cached && Date.now() < cached.expiry) {
    return cached.items.map((v) => ({ ...v, isRec }));
  }

  const results = await fetchSearchItems(lookup);
  const filtered = results.filter(
    (v) => (channelId && v.channelId === channelId) ||
           v.channelTitle.toLowerCase().includes(lookup.toLowerCase())
  );
  const finalItems = (filtered.length ? filtered : results).slice(0, 10).map((v) => ({ ...v, isRec }));
  if (finalItems.length) {
    setStore(key, { items: finalItems, expiry: Date.now() + 30 * 60 * 1000 });
  }
  return finalItems;
}

// Adjust recommendation weights when user watches, likes (+3), or dislikes (-5)
function updateAffinity(video, weight = 1) {
  const kw = getStore("yt_keywords", {});
  const words = (video.title + " " + video.channelTitle).toLowerCase().split(/\W+/);
  words.filter((w) => w.length > 3).forEach((w) => {
    kw[w] = (kw[w] || 0) + weight;
  });
  setStore("yt_keywords", kw);

  if (video.channelId) {
    const chScore = getStore("yt_ch_scores", {});
    chScore[video.channelId] = (chScore[video.channelId] || 0) + weight * 2;
    setStore("yt_ch_scores", chScore);
  }
}

function toggleReaction(video, type) {
  const liked = getStore("yt_liked", []);
  const disliked = getStore("yt_disliked", []);

  if (type === "like") {
    const exists = liked.some((v) => v.id === video.id);
    setStore("yt_liked", exists ? liked.filter((v) => v.id !== video.id) : [video, ...liked]);
    setStore("yt_disliked", disliked.filter((id) => id !== video.id));
    updateAffinity(video, exists ? -3 : 3);
    return exists ? "none" : "like";
  } else {
    const exists = disliked.includes(video.id);
    setStore("yt_disliked", exists ? disliked.filter((id) => id !== video.id) : [video.id, ...disliked]);
    setStore("yt_liked", liked.filter((v) => v.id !== video.id));
    updateAffinity(video, exists ? 5 : -5);
    return exists ? "none" : "dislike";
  }
}
async function renderForYou(topic = "All") {
  if (topic !== "All") {
    app.innerHTML = `<p class="status-msg">Loading ${topic} videos...</p>`;
    const items = await fetchSearchItems(topic);
    return renderGrid(items);
  }

  app.innerHTML = `<p class="status-msg">Building your MyTube feed...</p>`;
  const subs = getStore("yt_subs", []);
  const subIds = new Set(subs.map((s) => s.id));
  const kw = getStore("yt_keywords", {});
  const chScores = getStore("yt_ch_scores", {});
  const history = getStore("yt_history", []);
  const disliked = new Set(getStore("yt_disliked", []));

  const recChannels = DISCOVERY_POOL.filter((c) => !subIds.has(c.id))
    .map((c) => ({
      ...c,
      s: c.tags.reduce((a, t) => a + (kw[t] || 0), 0) + (chScores[c.id] || 0) + Math.random()
    }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 4);

  const tasks = [
    ...subs.slice(0, 8).map((s) => fetchChannelVideos(s.id, false, s.name)),
    ...recChannels.map((c) => fetchChannelVideos(c.id, true, c.name))
  ];
  const all = (await Promise.all(tasks)).flat().filter((v) => !disliked.has(v.id));

  const now = Date.now();
  all.sort((a, b) => {
    const hIds = new Set(history.map((h) => h.id));
    const scoreA = (chScores[a.channelId] || 0) + (hIds.has(a.id) ? -200 : 0) - (now - a.pubDate) / 3600000;
    const scoreB = (chScores[b.channelId] || 0) + (hIds.has(b.id) ? -200 : 0) - (now - b.pubDate) / 3600000;
    return scoreB - scoreA;
  });
  renderGrid(all.slice(0, 30));
}

async function renderSubscriptionsFeed() {
  const subs = getStore("yt_subs", []);
  if (!subs.length) {
    app.innerHTML = `<p class="status-msg">No subscriptions yet! Search or click a channel to subscribe.</p>`;
    return;
  }
  app.innerHTML = `<p class="status-msg">Loading your subscriptions...</p>`;
  const results = await Promise.all(subs.slice(0, 12).map((s) => fetchChannelVideos(s.id, false, s.name)));
  renderGrid(results.flat().slice(0, 36));
}

async function renderChannel(channelId, channelName) {
  app.innerHTML = `<p class="status-msg">Loading ${channelName}...</p>`;
  const videos = await fetchChannelVideos(channelId, false, channelName);
  const isSubbed = getStore("yt_subs", []).some((s) => s.id === channelId);
  const header = `
    <div class="watch-bar" style="margin-bottom:20px;">
      <h1>${channelName}</h1>
      <button id="ch-sub-btn" class="btn-sub ${isSubbed ? "subscribed" : ""}">
        ${isSubbed ? "Subscribed ✓" : "Subscribe"}
      </button>
    </div>
  `;
  renderGrid(videos, header);
  document.getElementById("ch-sub-btn").onclick = (e) => {
    const nowSub = toggleSubscribe(channelId, channelName);
    e.target.textContent = nowSub ? "Subscribed ✓" : "Subscribe";
    e.target.classList.toggle("subscribed", nowSub);
  };
}

function renderSavedList(key, emptyMsg, heading) {
  const list = getStore(key, []);
  if (!list.length) {
    app.innerHTML = `<p class="status-msg">${emptyMsg}</p>`;
    return;
  }
  renderGrid(list, `<h2 style="margin-bottom:16px;">${heading}</h2>`);
}
function cardHtml(v) {
  const href = `#/watch?v=${v.id}&c=${v.channelId}&t=${encodeURIComponent(v.title)}&a=${encodeURIComponent(v.channelTitle)}&vw=${encodeURIComponent(v.views || "")}&dt=${encodeURIComponent(v.uploadedText || "")}`;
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
      <a href="#/channel?id=${v.channelId}&n=${encodeURIComponent(v.channelTitle)}" class="video-meta" style="text-decoration:none;">
        ${v.channelTitle}
      </a>
      ${stats ? `<span class="video-meta" style="margin-top:0;">${stats}</span>` : ""}
    </div>
  `;
}

function renderGrid(videos, topHtml = "") {
  app.innerHTML = topHtml + `<div class="video-grid">${videos.map(cardHtml).join("")}</div>`;
}

async function renderWatch(params) {
  const vid = params.get("v");
  const cid = params.get("c") || "";
  const title = params.get("t") || "YouTube Video";
  const author = params.get("a") || "Channel";
  const views = params.get("vw") || "";
  const uploadedText = params.get("dt") || "";

  const videoObj = { id: vid, channelId: cid, title, channelTitle: author, views, uploadedText, thumbnail: YT_IMG + vid + "/hqdefault.jpg" };
  const history = getStore("yt_history", []).filter((h) => h.id !== vid);
  setStore("yt_history", [videoObj, ...history].slice(0, 100));
  updateAffinity(videoObj, 1);

  const isSubbed = getStore("yt_subs", []).some((s) => s.id === cid);
  const isLiked = getStore("yt_liked", []).some((v) => v.id === vid);
  const isDisliked = getStore("yt_disliked", []).includes(vid);
  const embedHost = "https://" + "www.youtube-nocookie." + "com/embed/";

  app.innerHTML = `
    <div class="watch-layout">
      <div>
        <div class="player-box"><iframe src="${embedHost}${vid}?autoplay=1" allowfullscreen></iframe></div>
        <h1 style="font-size:1.25rem;margin-top:12px;">${title}</h1>
        <div class="watch-bar">
          <div style="display:flex;align-items:center;gap:14px;">
            <a href="#/channel?id=${cid}&n=${encodeURIComponent(author)}" style="color:#fff;font-weight:700;text-decoration:none;">${author}</a>
            ${cid ? `<button id="watch-sub-btn" class="btn-sub ${isSubbed ? "subscribed" : ""}">${isSubbed ? "Subscribed ✓" : "Subscribe"}</button>` : ""}
          </div>
          <div class="action-pills">
            <div class="pill-group">
              <button id="like-btn" class="pill-btn ${isLiked ? "active" : ""}">👍 Like</button>
              <button id="dislike-btn" class="pill-btn ${isDisliked ? "active" : ""}">👎</button>
            </div>
            <a href="${YT_WEB}/watch?v=${vid}" target="_blank" rel="noopener" class="pill-btn" style="background:#272727;border-radius:20px;text-decoration:none;">↗ YouTube</a>
          </div>
        </div>
        <div class="stats-box">
          <strong>${[views, uploadedText].filter(Boolean).join(" • ") || "YouTube Video"}</strong>
          <p style="margin-top:6px;color:#aaa;">Liking boosts this channel & topic in your MyTube feed. Disliking hides this video and lowers similar recommendations.</p>
        </div>
      </div>
      <aside id="related-sidebar" style="display:flex;flex-direction:column;gap:14px;"><p class="video-meta">Loading related videos...</p></aside>
    </div>
  `;

  const subBtn = document.getElementById("watch-sub-btn");
  if (subBtn) subBtn.onclick = () => { const s = toggleSubscribe(cid, author); subBtn.textContent = s ? "Subscribed ✓" : "Subscribe"; subBtn.classList.toggle("subscribed", s); };

  const likeBtn = document.getElementById("like-btn");
  const dislikeBtn = document.getElementById("dislike-btn");
  likeBtn.onclick = () => { const st = toggleReaction(videoObj, "like"); likeBtn.classList.toggle("active", st === "like"); dislikeBtn.classList.remove("active"); };
  dislikeBtn.onclick = () => { const st = toggleReaction(videoObj, "dislike"); dislikeBtn.classList.toggle("active", st === "dislike"); likeBtn.classList.remove("active"); };

  const related = await fetchSearchItems(title.split(" ").slice(0, 4).join(" "));
  const sidebar = document.getElementById("related-sidebar");
  if (sidebar) sidebar.innerHTML = related.filter((v) => v.id !== vid).slice(0, 8).map(cardHtml).join("");
}

document.getElementById("menu-toggle").onclick = () => document.getElementById("sidebar").classList.toggle("collapsed");
document.getElementById("search-form").onsubmit = (e) => { e.preventDefault(); const q = document.getElementById("search-input").value.trim(); if (q) window.location.hash = "#/search?q=" + encodeURIComponent(q); };
document.querySelectorAll(".chip[data-topic]").forEach((btn) => { btn.onclick = () => { document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active")); btn.classList.add("active"); window.location.hash = "#/"; renderForYou(btn.dataset.topic); }; });

function router() {
  renderSidebarSubs();
  const hash = window.location.hash || "#/";
  const params = new URLSearchParams(hash.split("?")[1] || "");
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.nav === hash.split("?")[0]));
  if (hash.startsWith("#/watch")) renderWatch(params);
  else if (hash.startsWith("#/search")) fetchSearchItems(params.get("q") || "").then(renderGrid);
  else if (hash.startsWith("#/channel")) renderChannel(params.get("id"), params.get("n") || "Channel");
  else if (hash.startsWith("#/subs")) renderSubscriptionsFeed();
  else if (hash.startsWith("#/history")) renderSavedList("yt_history", "No watch history yet.", "Watch History");
  else if (hash.startsWith("#/liked")) renderSavedList("yt_liked", "No liked videos yet.", "Liked Videos");
  else renderForYou("All");
}

window.addEventListener("hashchange", router);
window.addEventListener("load", router);
