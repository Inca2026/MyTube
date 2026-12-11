const app = document.getElementById("app");
const subStrip = document.getElementById("sub-strip");

// Clean, valid concatenated URL parts
const YT_WEB = "https://" + "www." + "youtube.com";
const YT_IMG = "https://" + "i.ytimg." + "com/vi/";

// Working Piped & Invidious instances (used for search AND channel feeds)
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

function toggleSubscribe(id, name) {
  if (!id) return false;
  const subs = getStore("yt_subs", []);
  const exists = subs.some((s) => s.id === id);
  const updated = exists ? subs.filter((s) => s.id !== id) : [{ id, name }, ...subs];
  setStore("yt_subs", updated);
  renderSubStrip();
  return !exists;
}

function renderSubStrip() {
  const subs = getStore("yt_subs", []);
  subStrip.innerHTML = subs
    .map((s) => `<a href="#/channel?id=${s.id}&n=${encodeURIComponent(s.name)}" class="sub-pill">${s.name}</a>`)
    .join("");
}

function normalizeVideos(rawList, type, fallbackCid = "", fallbackAuthor = "", isRec = false) {
  return rawList.map((v, idx) => {
    const vid = type === "piped" ? (v.url || "").split("v=")[1] : v.videoId;
    const cid = fallbackCid || (type === "piped" ? (v.uploaderUrl || "").split("/channel/")[1] : v.authorId) || "";
    const author = fallbackAuthor || (type === "piped" ? v.uploaderName : v.author) || "Channel";
    const pub = v.uploaded || (v.published ? v.published * 1000 : Date.now() - idx * 3600000);
    return {
      id: vid || "",
      title: v.title || "Untitled",
      channelTitle: author,
      channelId: cid,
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
async function searchAllYouTube(query) {
  const urlMatch = query.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (urlMatch) {
    window.location.hash = `#/watch?v=${urlMatch[1]}&t=YouTube%20Video`;
    return;
  }

  app.innerHTML = `<p class="status-msg">Searching YouTube for "${query}"...</p>`;
  const items = await fetchSearchItems(query);
  if (items.length) renderGrid(items);
  else app.innerHTML = `<p class="status-msg">No results found. Try another search.</p>`;
}

// Fetch a channel's latest videos using the working Piped/Invidious hosts
async function fetchChannelRSS(channelId, isRec = false) {
  if (!channelId) return [];
  const key = "ch_v2_" + channelId;
  const cached = getStore(key, null);
  if (cached && Date.now() < cached.expiry) {
    return cached.items.map((v) => ({ ...v, isRec }));
  }

  for (const host of API_HOSTS) {
    try {
      const endpoint = host.type === "piped"
        ? `${host.url}/channel/${channelId}`
        : `${host.url}/api/v1/channels/${channelId}/videos`;
      const res = await fetch(endpoint);
      if (!res.ok) continue;
      const data = await res.json();
      const raw = host.type === "piped" ? (data.relatedStreams || []) : (data.videos || data || []);
      const author = data.name || data.author || "";
      const items = normalizeVideos(raw, host.type, channelId, author, isRec);
      if (items.length) {
        setStore(key, { items, expiry: Date.now() + 30 * 60 * 1000 });
        return items;
      }
    } catch (_) {}
  }
  return [];
}

async function renderChannel(channelId, channelName) {
  app.innerHTML = `<p class="status-msg">Loading ${channelName}...</p>`;
  const videos = await fetchChannelRSS(channelId, false);
  const isSubbed = getStore("yt_subs", []).some((s) => s.id === channelId);

  const header = `
    <div class="watch-header" style="margin-bottom:20px;">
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
async function renderSubscriptionsFeed() {
  const subs = getStore("yt_subs", []);
  if (!subs.length) {
    app.innerHTML = `<p class="status-msg">No subscriptions yet! Search or click a channel to subscribe.</p>`;
    return;
  }
  app.innerHTML = `<p class="status-msg">Loading your subscriptions...</p>`;
  const results = await Promise.all(subs.slice(0, 15).map((s) => fetchChannelRSS(s.id, false)));
  const videos = results.flat().sort((a, b) => b.pubDate - a.pubDate);
  renderGrid(videos.slice(0, 36));
}

async function renderForYou(latestOnly = false) {
  app.innerHTML = `<p class="status-msg">Building your MyTube feed...</p>`;
  const subs = getStore("yt_subs", []);
  const subIds = new Set(subs.map((s) => s.id));
  const kw = getStore("yt_keywords", {});
  const history = getStore("yt_history", []);

  const recChannels = latestOnly
    ? []
    : DISCOVERY_POOL.filter((c) => !subIds.has(c.id))
        .map((c) => ({ ...c, s: c.tags.reduce((a, t) => a + (kw[t] || 0), 0) + Math.random() }))
        .sort((a, b) => b.s - a.s)
        .slice(0, 4);

  const tasks = [
    ...subs.slice(0, 10).map((s) => fetchChannelRSS(s.id, false)),
    ...recChannels.map((c) => fetchChannelRSS(c.id, true))
  ];
  const all = (await Promise.all(tasks)).flat();
  if (!all.length) {
    app.innerHTML = `<p class="status-msg">Could not reach channel feeds right now. Try searching above!</p>`;
    return;
  }

  const now = Date.now();
  all.sort((a, b) => {
    const scoreA = (latestOnly ? 0 : (history.includes(a.id) ? -200 : 0)) - (now - a.pubDate) / 3600000;
    const scoreB = (latestOnly ? 0 : (history.includes(b.id) ? -200 : 0)) - (now - b.pubDate) / 3600000;
    return scoreB - scoreA;
  });
  renderGrid(all.slice(0, 30));
}

function recordWatch(vid, title, author) {
  const history = getStore("yt_history", []);
  if (!history.includes(vid)) setStore("yt_history", [vid, ...history].slice(0, 150));
  const kw = getStore("yt_keywords", {});
  (title + " " + author).toLowerCase().split(/\W+/).filter((w) => w.length > 3).forEach((w) => (kw[w] = (kw[w] || 0) + 1));
  setStore("yt_keywords", kw);
}

function cardHtml(v) {
  const href = `#/watch?v=${v.id}&c=${v.channelId}&t=${encodeURIComponent(v.title)}&a=${encodeURIComponent(v.channelTitle)}`;
  return `
    <div class="video-card">
      <a href="${href}" style="text-decoration:none;color:inherit;">
        <div class="thumb-box">
          ${v.isRec ? `<span class="badge-rec">Recommended</span>` : ""}
          <img src="${v.thumbnail}" alt="" loading="lazy" />
        </div>
        <div class="video-title" style="margin-top:8px;">${v.title}</div>
      </a>
      <a href="#/channel?id=${v.channelId}&n=${encodeURIComponent(v.channelTitle)}" class="video-meta" style="text-decoration:none;">
        ${v.channelTitle}
      </a>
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

  recordWatch(vid, title, author);
  const isSubbed = getStore("yt_subs", []).some((s) => s.id === cid);

  app.innerHTML = `
    <div class="watch-layout">
      <div>
        <div class="player-box">
          <iframe src="${YT_WEB}/embed/${vid}?autoplay=1" allowfullscreen></iframe>
        </div>
        <div class="watch-header">
          <div>
            <h1 style="font-size:1.25rem;margin-bottom:6px;">${title}</h1>
            <a href="#/channel?id=${cid}&n=${encodeURIComponent(author)}" class="video-meta" style="text-decoration:none;">${author}</a>
          </div>
          ${cid ? `<button id="watch-sub-btn" class="btn-sub ${isSubbed ? "subscribed" : ""}">${isSubbed ? "Subscribed ✓" : "Subscribe"}</button>` : ""}
        </div>
      </div>
      <aside id="related-sidebar" style="display:flex;flex-direction:column;gap:14px;">
        <p class="video-meta">Loading related videos...</p>
      </aside>
    </div>
  `;

  const btn = document.getElementById("watch-sub-btn");
  if (btn) {
    btn.onclick = () => {
      const nowSub = toggleSubscribe(cid, author);
      btn.textContent = nowSub ? "Subscribed ✓" : "Subscribe";
      btn.classList.toggle("subscribed", nowSub);
    };
  }

  const related = await fetchSearchItems(title.split(" ").slice(0, 4).join(" "));
  const sidebar = document.getElementById("related-sidebar");
  if (sidebar) sidebar.innerHTML = related.filter((v) => v.id !== vid).slice(0, 8).map(cardHtml).join("");
}

document.getElementById("search-form").onsubmit = (e) => {
  e.preventDefault();
  const q = document.getElementById("search-input").value.trim();
  if (q) window.location.hash = "#/search?q=" + encodeURIComponent(q);
};

document.querySelectorAll(".chip").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    window.location.hash = btn.dataset.route;
  };
});

function router() {
  renderSubStrip();
  const hash = window.location.hash || "#/";
  const params = new URLSearchParams(hash.split("?")[1] || "");
  if (hash.startsWith("#/watch")) renderWatch(params);
  else if (hash.startsWith("#/search")) searchAllYouTube(params.get("q") || "");
  else if (hash.startsWith("#/channel")) renderChannel(params.get("id"), params.get("n") || "Channel");
  else if (hash.startsWith("#/subs")) renderSubscriptionsFeed();
  else if (hash.startsWith("#/latest")) renderForYou(true);
  else renderForYou(false);
}

window.addEventListener("hashchange", router);
window.addEventListener("load", router);
