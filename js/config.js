// Classroom Widget — configuration
// Your Groq API key lives in config.local.js (created by the installer, not in git).
window.CW_CONFIG = {
  userName: "J1 Boys",

  // News card
  rotationSeconds: 8,          // auto-rotate speed
  newsRefreshMinutes: 15,      // how often feeds are re-fetched
  maxItemsPerFetch: 6,         // headlines kept per topic per refresh
  maxQueue: 60,                // rotation queue size
  cycleFetchMinGapMinutes: 2,  // min minutes between cycle-end re-fetches
  fetchTimeoutSeconds: 25,     // per-request timeout; public proxies need 15-25s for Google News.
                               // first card still shows instantly (progressive per-topic commit)
  maxNewsAgeHours: 36,         // RECENT NEWS ONLY: drop anything older than this

  // Sports card — upcoming cricket + football fixtures, refreshed on its own
  sportsRefreshMinutes: 10,
  maxMatchesPerGroup: 5,
  // Football: ESPN public scoreboard API (no key needed, CORS-enabled, verified)
  footballLeagues: [
    { slug: "ind.1",          name: "Indian Super League" },
    { slug: "eng.1",          name: "Premier League" },
    { slug: "uefa.champions", name: "Champions League" },
    { slug: "esp.1",          name: "LaLiga" }
  ],
  // Cricket: no reliable key-less API exists. Order tried:
  //   1. cricketdata.org (CricAPI) if a key is saved in config.local.js (cricketApiKey)
  //   2. SofaScore hidden API, direct (works from normal home connections)
  //   3. SofaScore through the allorigins proxy
  // If all fail the card shows an honest "add a free key" message instead of fake data.

  // Auto-update: compares local version.js against GitHub every N minutes
  versionCheckMinutes: 10,
  reloadThrottleMinutes: 5,

  // Groq AI one-line summaries
  groqModel: "llama-3.1-8b-instant",
  groqEndpoint: "https://api.groq.com/openai/v1/chat/completions",
  groqKey: (window.LOCAL_CONFIG && window.LOCAL_CONFIG.groqApiKey) || "",

  // Cricket fixtures key (free tier: cricketdata.org — 1000 requests/day)
  cricketKey: (window.LOCAL_CONFIG && window.LOCAL_CONFIG.cricketApiKey) || "",

  // Where the updater looks for the new version tag
  repoRaw: "https://raw.githubusercontent.com/smdsqb/classroom-widget/main/",

  // Channels used to reach Google News RSS (tried in order, first that works wins)
  channels: [
    { type: "raw", make: function (u) { return "https://api.allorigins.win/raw?url=" + encodeURIComponent(u); } },
    { type: "wrap", make: function (u) { return "https://api.allorigins.win/get?url=" + encodeURIComponent(u); } },
    { type: "rss2json", make: function (u) { return "https://api.rss2json.com/v1/api.json?rss_url=" + encodeURIComponent(u); } },
    { type: "raw", make: function (u) { return "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u); } }
  ],

  // News topics — Google News RSS search queries (India edition)
  topics: [
    { key: "cricket",   label: "Cricket",    q: "cricket India team match",                 grad: ["#0e5e2f", "#0a3d1f"] },
    { key: "ipl",       label: "IPL",        q: "IPL auction OR IPL team news",             grad: ["#1a3a8f", "#0f2357"] },
    { key: "football",  label: "Football",   q: "Premier League OR Champions League OR Indian football", grad: ["#1f5c2e", "#123a1c"] },
    { key: "movies",    label: "Movies",     q: "Bollywood movie release OR Hollywood movie release",    grad: ["#7a1f4d", "#4a1230"] },
    { key: "boxoffice", label: "Box office", q: "box office collection",                    grad: ["#8f4a1a", "#57300f"] },
    { key: "gta6",      label: "GTA 6",      q: "GTA 6",                                    grad: ["#b36a00", "#7a4900"] },
    { key: "tech",      label: "Tech",       q: "iPhone launch OR Apple OR Samsung Galaxy", grad: ["#3a4150", "#22262e"] },
    { key: "politics",  label: "Politics",   q: "India politics news",                      grad: ["#7a1f1f", "#4a1212"] },
    { key: "buzz",      label: "Buzz",       q: "Bollywood celebrity couple OR celebrity romance", grad: ["#8f2a5a", "#571a38"] },
    { key: "space",     label: "Space",      q: "ISRO OR NASA OR space mission",            grad: ["#1f4a7a", "#12304f"] }
  ]
};
