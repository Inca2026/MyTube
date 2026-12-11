const app = document.getElementById("app");
const subStrip = document.getElementById("sub-strip");

// Concatenated URL parts to avoid truncation
const YT_WEB = "https://" + "https://youtube.com";
const YT_IMG = "https://" + "https://ytimg.com";
const RSS_PROXY = "https://" + "https://rss2json.com";

const SEARCH_HOSTS = [
  "https://" + "pipedapi.kavin.rocks",
  "https://" + "pipedapi.adminforge.de",
  "https://" + "pipedapi.leptons.xyz"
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

async function fetchSearchItems(query) {
  const path = "/search?q=" + encodeURIComponent(query) + "&filter=videos";
  for (const host of SEARCH_HOSTS) {
    try {
      const res = await fetch(host + path);
      if (!res.ok) continue;
      const data = await res.json();
      const items = (data.items || []).map((v) => {
        const vid = (v.url || "").split("v=")[1] || "";
        const cid = (v.uploaderUrl || "").split("/channel/")[1] || "";
        return {
          id: vid,
          title: v.title,
          channelTitle: v.uploaderName,
          channelId: cid,
          pubDate: Date.now(),
          thumbnail: YT_IMG + vid + "/hqdefault.jpg",
          isRec: false
        };
      });
      if (items.length) return items;
    } catch (_) {}
  }
  return [];
}

async function searchAllYouTube(query) {
  app.innerHTML = `<p class="status-msg">Searching YouTube for "${query}"...</p>`;
  const items = await fetchSearchItems(query);
  if (items.length) renderGrid(items);
  else app.innerHTML = `<p class="status-msg">Search servers busy. Try again shortly.</p>`;
}
async function fetchChannelRSS(channelId, isRec = false) {
  const key = "rss_" + channelId;
  const cached = getStore(key, null);
  if (cached && Date.now() < cached.expiry) return cached.items;

  const feedUrl = YT_WEB + "/feeds/videos.xml?channel_id=" + channelId;
  const res = await fetch(RSS_PROXY + encodeURIComponent(feedUrl));
  const data = await res.json();
  if (data.status !== "ok") return [];

  const items = data.items.map((item) => {
    const vid = item.guid.split(":")[2];
    return {
      id: vid,
      title: item.title,
      channelTitle: item.author,
      channelId,
      pubDate: new Date(item.pubDate).getTime(),
      thumbnail: YT_IMG + vid + "/hqdefault.jpg",
      isRec
    };
  });

  setStore(key, { items, expiry: Date.now() + 30 * 60 * 1000 });
  return items;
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
    app.innerHTML = `<p class="status-msg">No subscriptions yet! Search for a video or click a channel to subscribe.</p>`;
    return;
  }
  app.innerHTML = `<p class="status-msg">Loading your subscriptions...</p>`;
  const results = await Promise.all(subs.slice(0, 15).map((s) => fetchChannelRSS(s.id, false)));
  const videos = results.flat().sort((a, b) => b.pubDate - a.pubDate);
  renderGrid(videos.slice(0, 36));
}

async function renderForYou(latestOnly = false) {
  app.innerHTML = `<p class="status-msg">Building your feed...</p>`;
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
