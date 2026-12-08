// Classroom Widget — main app
(function () {
  "use strict";

  var C = window.CW_CONFIG;
  var S = window.CW_SCHEDULE;
  var $ = function (id) { return document.getElementById(id); };
  var MOCK = /[?&]mock=1/.test(location.search); // dev/test hook: same-origin mock feed

  // ---------- tiny helpers ----------
  function lsGet(k, fallback) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ }
  }
  function hash(str) {
    var h = 5381, i;
    for (i = 0; i < str.length; i++) { h = ((h << 5) + h + str.charCodeAt(i)) | 0; }
    return String(h >>> 0);
  }

  // ---------- greeting / clock ----------
  function updateGreeting() {
    var now = new Date();
    var h = now.getHours();
    var g = "Good day";
    if (h >= 5 && h < 12) g = "Good morning";
    else if (h >= 12 && h < 17) g = "Good afternoon";
    else if (h >= 17 && h < 21) g = "Good evening";
    else g = "Good night";
    $("greeting").textContent = g + ", " + C.userName;

    var days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    $("dateline").textContent = days[now.getDay()] + ", " + now.getDate() + " " + months[now.getMonth()] + " " + now.getFullYear();

    var h12 = h % 12; if (h12 === 0) h12 = 12;
    $("clock").textContent = h12 + ":" + S.fmtDur((now.getMinutes() * 60 + now.getSeconds()) * 1000).slice(0, 5) + (h < 12 ? " AM" : " PM");
  }

  // ============================================================
  //  SCHEDULE CARD
  // ============================================================
  var alertMilestones = [30, 15, 10, 5, 2, 0];
  var milestoneTails = {
    30: "hang in there!",
    15: "halfway there!",
    10: "almost time!",
    5:  "pack up!",
    2:  "get ready!"
  };
  function milestoneMsg(name, m) {
    if (m === 0) return name.toUpperCase() + " TIME! Go enjoy it.";
    return name + " in " + m + " minutes — " + milestoneTails[m];
  }

  function renderSchedule() {
    var now = new Date();
    var nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    var periods = S.getDayPeriods(now);
    var card = $("schedCard");

    // Sunday holiday
    if (!periods) {
      $("schedLabel").textContent = "TODAY";
      setBadge("holiday", "Holiday");
      $("nowName").textContent = "No school today";
      $("nowTime").textContent = "Sunday — classes resume tomorrow";
      $("nowCount").textContent = "--:--";
      $("nowProgress").style.width = "0%";
      $("nextLine").textContent = "Up next: Morning Study, tomorrow 7:30 AM";
      $("lunchMain").textContent = "No breaks today";
      $("lunchSub").textContent = "Enjoy the day off";
      $("lunchTimer").textContent = "--:--";
      $("lunchRow").classList.remove("hot");
      hideAlert();
      $("restList").innerHTML = "";
      return;
    }

    var i, p;

    // find current / next
    var cur = null, next = null, curIdx = -1;
    for (i = 0; i < periods.length; i++) {
      p = periods[i];
      if (nowMin >= p.startMin && nowMin < p.endMin) { cur = p; curIdx = i; }
      if (!cur && nowMin < p.startMin && !next) { next = p; }
    }
    for (i = curIdx + 1; i < periods.length && !next; i++) { next = periods[i]; }

    var beforeSchool = !cur && nowMin < periods[0].startMin;
    var afterSchool = !cur && nowMin >= periods[periods.length - 1].endMin;

    $("schedLabel").textContent = "TODAY · " + S.fmtClock(periods[0].startMin).replace(" AM", "am").replace(" PM", "pm") + " – " + S.fmtClock(periods[periods.length - 1].endMin).replace(" AM", "am").replace(" PM", "pm");

    if (cur) {
      var isBrkType = cur.type === "lunch" || cur.type === "break" || cur.type === "meal";
      setBadge(cur.type === "exam" ? "exam" : (isBrkType ? "lunch" : ""), cur.type === "exam" ? "Zero hour" : (isBrkType ? "Break time" : "In class"));
      $("nowName").textContent = cur.name;
      $("nowTime").textContent = S.fmtClock(cur.startMin) + " – " + S.fmtClock(cur.endMin);
      var remain = (cur.endMin - nowMin) * 60000;
      $("nowCount").textContent = S.fmtDur(remain);
      var pct = ((nowMin - cur.startMin) / (cur.endMin - cur.startMin)) * 100;
      $("nowProgress").style.width = Math.max(0, Math.min(100, pct)) + "%";
      $("nextLine").textContent = next ? ("Up next: " + next.name + " at " + S.fmtClock(next.startMin)) : "That was the last period — see you tomorrow!";
    } else if (beforeSchool) {
      setBadge("", "Before school");
      $("nowName").textContent = "School starts soon";
      $("nowTime").textContent = "First period at " + S.fmtClock(periods[0].startMin);
      $("nowCount").textContent = S.fmtDur((periods[0].startMin - nowMin) * 60000);
      $("nowProgress").style.width = "0%";
      $("nextLine").textContent = "Up next: " + periods[0].name + " at " + S.fmtClock(periods[0].startMin);
    } else if (afterSchool) {
      setBadge("holiday", "Day over");
      $("nowName").textContent = "Night Study";
      $("nowTime").textContent = "8:30 PM – 9:30 PM · last slot";
      $("nowCount").textContent = "--:--";
      $("nowProgress").style.width = "100%";
      $("nextLine").textContent = "Classes resume tomorrow at " + S.fmtClock(periods[0].startMin);
    }

    // ---- break / meal countdown + alerts (juice, lunch, snack, dinner — all of them) ----
    var brk = findBreakPeriod(periods, nowMin);
    if (brk) {
      var bp = brk.p, name = bp.name.replace(/ Break$/, "");
      var breakAlertKey = "cw_alerts_" + S.dateKey(new Date()) + "_" + bp.startMin;
      if (brk.state === "before") {
        var toBrk = (bp.startMin - nowMin) * 60000;
        $("lunchMain").textContent = name + " in " + S.fmtHuman(toBrk);
        $("lunchSub").textContent = S.fmtClock(bp.startMin) + " – " + S.fmtClock(bp.endMin);
        $("lunchTimer").textContent = S.fmtDur(toBrk);
        $("lunchRow").classList.toggle("hot", toBrk <= 15 * 60000);
        handleBreakAlerts(name, breakAlertKey, bp.startMin - nowMin);
      } else { // during
        var left = (bp.endMin - nowMin) * 60000;
        $("lunchMain").textContent = name + " ends in " + S.fmtHuman(left);
        $("lunchSub").textContent = "Enjoy — back to class at " + S.fmtClock(bp.endMin);
        $("lunchTimer").textContent = S.fmtDur(left);
        $("lunchRow").classList.add("hot");
        showAlert(name.toUpperCase() + " IS ON — " + Math.ceil(left / 60000) + " min left. Enjoy!");
      }
    } else {
      $("lunchMain").textContent = "All breaks done for today";
      $("lunchSub").textContent = "Hope they were good — see you tomorrow";
      $("lunchTimer").textContent = "--:--";
      $("lunchRow").classList.remove("hot");
      hideAlert();
    }

    // ---- rest of today list ----
    var html = "";
    for (i = 0; i < periods.length; i++) {
      p = periods[i];
      if (p.endMin <= nowMin && !(cur && curIdx === i)) continue;
      if (html.split("<li").length > 13) { html += '<li class="dim">…</li>'; break; }
      var cls = (cur && curIdx === i) ? "now" : (next && p === next ? "next" : "");
      html += '<li class="' + cls + '"><span>' + esc(p.name) + '</span><span class="t">' + S.fmtClock(p.startMin) + '</span></li>';
    }
    $("restList").innerHTML = html || '<li><span>All done for today</span></li>';
  }

  function setBadge(cls, text) {
    var b = $("schedBadge");
    b.className = "sched-badge" + (cls ? " " + cls : "");
    b.textContent = text;
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function handleBreakAlerts(name, storageKey, minsToBreak) {
    var fired = lsGet(storageKey, {});
    for (var i = 0; i < alertMilestones.length; i++) {
      var m = alertMilestones[i];
      if (minsToBreak <= m && !fired[m]) {
        fired[m] = true;
        lsSet(storageKey, fired);
        showAlert(milestoneMsg(name, m), m > 0 ? 45000 : 120000);
        break;
      }
    }
  }

  // Finds the break/meal the day is currently "on" — first one in progress,
  // otherwise the next upcoming one (juice break, lunch, snack, dinner, short break).
  function findBreakPeriod(periods, nowMin) {
    var isBreak = function (p) { return p.type === "lunch" || p.type === "break" || p.type === "meal"; };
    var i, p;
    for (i = 0; i < periods.length; i++) {
      p = periods[i];
      if (isBreak(p) && nowMin >= p.startMin && nowMin < p.endMin) return { p: p, state: "during" };
    }
    for (i = 0; i < periods.length; i++) {
      p = periods[i];
      if (isBreak(p) && p.startMin > nowMin) return { p: p, state: "before" };
    }
    return null; // every break and meal is done for today
  }

  var alertTimer = null;
  function showAlert(msg, autoHideMs) {
    var box = $("alertBox");
    box.textContent = msg;
    box.classList.remove("hidden");
    if (alertTimer) clearTimeout(alertTimer);
    if (autoHideMs) alertTimer = setTimeout(hideAlert, autoHideMs);
  }
  function hideAlert() {
    $("alertBox").classList.add("hidden");
  }

  // ============================================================
  //  NEWS
  // ============================================================
  var queue = [];          // items to show, interleaved by topic
  var qIndex = -1;
  var rotateTimer = null;
  var paused = false;
  var fetchAbort = false;

  function googleNewsUrl(topic) {
    if (MOCK) return "mockfeed.xml?topic=" + topic.key;
    // "when:2d" tells Google News to only return stories from the last 2 days
    return "https://news.google.com/rss/search?q=" + encodeURIComponent(topic.q + " when:2d") +
      "&hl=en-IN&gl=IN&ceid=IN:en";
  }

  // Normalizes a channel response to either an item array (rss2json) or raw RSS XML text
  function normalizeChannel(type, text) {
    if (type === "rss2json") {
      var j = JSON.parse(text);
      if (!j.items || !j.items.length) throw new Error("rss2json empty");
      return j.items.map(function (it) {
        return { title: it.title || "", source: (it.author || "").trim(),
                 pub: it.pubDate || "", guid: it.guid || it.link || it.title,
                 link: it.link || it.guid || "",
                 desc: it.description || "",
                 img: (it.thumbnail && it.thumbnail) || (it.enclosure && it.enclosure.link) || "" };
      });
    }
    if (type === "wrap") {
      var w = JSON.parse(text);
      if (!w.contents) throw new Error("wrap empty");
      return w.contents; // RSS XML inside JSON wrapper
    }
    return text; // raw RSS XML
  }

  function fetchWithTimeout(url, ms) {
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .catch(function (e) { clearTimeout(timer); throw e; });
  }

  function fetchViaChannels(url) {
    var timeoutMs = (C.fetchTimeoutSeconds || 8) * 1000;
    if (MOCK) {
      return fetchWithTimeout(url, timeoutMs).then(function (t) { return normalizeChannel("raw", t); });
    }
    var idx = 0;
    function attempt() {
      if (idx >= C.channels.length) return Promise.reject(new Error("all channels failed"));
      var ch = C.channels[idx++];
      return fetchWithTimeout(ch.make(url), timeoutMs)
        .then(function (t) { return normalizeChannel(ch.type, t); })
        .catch(function () { return attempt(); });
    }
    return attempt();
  }

  // Google News RSS sometimes ships a thumbnail via <enclosure> or <media:content>
  function enclosureOrMedia(it) {
    var enc = it.querySelector("enclosure");
    if (enc && enc.getAttribute("url")) return enc.getAttribute("url");
    var nodes = it.getElementsByTagName("*");
    for (var j = 0; j < nodes.length; j++) {
      var tg = (nodes[j].tagName || nodes[j].nodeName || "").toLowerCase();
      if (tg === "media:content" || tg === "media:thumbnail") {
        var u = nodes[j].getAttribute("url");
        if (u) return u;
      }
    }
    return "";
  }

  function parseFeed(input, topic) {
    var raw = [];
    if (Array.isArray(input)) {
      raw = input; // pre-parsed items (rss2json)
    } else {
      var doc = new DOMParser().parseFromString(input, "text/xml");
      raw = Array.prototype.slice.call(doc.querySelectorAll("item")).slice(0, C.maxItemsPerFetch).map(function (it) {
        return {
          title: (it.querySelector("title") || {}).textContent || "",
          source: (it.querySelector("source") || {}).textContent || "",
          pub: (it.querySelector("pubDate") || {}).textContent || "",
          guid: (it.querySelector("guid") || {}).textContent || "",
          link: (it.querySelector("link") || {}).textContent || "",
          desc: (it.querySelector("description") || {}).textContent || "",
          img: enclosureOrMedia(it)
        };
      });
    }

    var out = [];
    raw.slice(0, C.maxItemsPerFetch).forEach(function (r) {
      var title = r.title || "";
      var source = r.source || "";
      var guid = r.guid || title;
      var desc = r.desc || "";
      if (!title) return;

      // Google News titles end with " - Source"; use <source> when present
      if (source && title.lastIndexOf(" - " + source) === title.length - source.length - 3) {
        title = title.slice(0, title.length - source.length - 3);
      } else {
        var cut = title.lastIndexOf(" - ");
        if (cut > 40 && !source) { source = title.slice(cut + 3); title = title.slice(0, cut); }
      }

      // find an image: feed-provided (enclosure / media:content / thumbnail) or in the description HTML
      var img = r.img || "";
      var m = desc.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (m && !img) img = m[1];

      // RECENT NEWS ONLY: drop stories older than maxNewsAgeHours (and undated ones).
      // In mock/test mode keep everything so the visual check always has cards.
      var ts = r.pub ? new Date(r.pub).getTime() || 0 : 0;
      if (!MOCK) {
        if (!ts || Date.now() - ts > (C.maxNewsAgeHours || 36) * 3600000) return;
      }

      out.push({
        id: hash(guid),
        title: title.trim(),
        source: source || topic.label,
        ts: ts,
        topic: topic.key,
        label: topic.label,
        grad: topic.grad,
        link: r.link || "",
        img: img
      });
    });
    return out;
  }

  // Progressive fetch: each topic resolves on its own, the very first bucket that
  // lands puts a card on screen (no more long "Connecting to news feeds…" waits).
  var refreshInFlight = false;
  var shownFirstCard = false;

  function commitQueue(buckets, seenMap, coldStart) {
    var merged = [], maxLen = 0, dup = {}, all = [];
    Object.keys(buckets).forEach(function (k) {
      var b = buckets[k];
      if (maxLen < b.length) maxLen = b.length;
      b.forEach(function (it) { all.push(it); });
    });
    for (var r = 0; r < maxLen; r++) {
      Object.keys(buckets).forEach(function (k) {
        var it = buckets[k][r];
        if (it && !seenMap[it.id] && !dup[it.id]) { dup[it.id] = true; merged.push(it); }
      });
    }
    // everything already seen on a cold start? recycle the freshest items
    if (merged.length === 0 && coldStart && all.length > 0) {
      merged = all.slice();
      lsSet("cw_seen", []);
    }
    merged.sort(function (a, b) { return b.ts - a.ts; });
    queue = merged.slice(0, C.maxQueue);

    if (queue.length > 0) {
      // cache for instant load next time (never wipe a good cache on a failed refresh)
      lsSet("cw_cache", { ts: Date.now(), items: queue.slice(0, 24) });
      prefetchImages();
      if (coldStart) {
        qIndex = -1; next(); resetRotation();
        shownFirstCard = true;
      } else if (qIndex >= queue.length) {
        qIndex = qIndex % queue.length;
      }
    }
    return queue.length;
  }

  function refreshNews() {
    if (refreshInFlight) return;
    refreshInFlight = true;
    var coldStart = !shownFirstCard;
    var seenMap = {};
    lsGet("cw_seen", []).forEach(function (id) { seenMap[id] = true; });
    var buckets = {};
    var remaining = C.topics.length;

    C.topics.forEach(function (topic) {
      buckets[topic.key] = [];
      fetchViaChannels(googleNewsUrl(topic))
        .then(function (result) { return parseFeed(result, topic); })
        .then(function (items) {
          buckets[topic.key] = items;
          if (coldStart && !shownFirstCard) commitQueue(buckets, seenMap, true); // first card ASAP
        })
        .catch(function () { })
        .then(function () {
          remaining--;
          if (remaining === 0) {
            refreshInFlight = false;
            var n = commitQueue(buckets, seenMap, coldStart && !shownFirstCard);
            if (n === 0 && !shownFirstCard) {
              $("newsTitle").textContent = "Can't reach the news feeds — retrying in 2 minutes…";
              setTimeout(refreshNews, 120000);
            }
          }
        });
    });
  }

  function age(ts) {
    if (!ts) return "";
    var d = Date.now() - ts;
    if (d < 3600000) return Math.max(1, Math.floor(d / 60000)) + "m ago";
    if (d < 86400000) return Math.floor(d / 3600000) + "h ago";
    return Math.floor(d / 86400000) + "d ago";
  }

  function colorFor(source) {
    var h = 0, i;
    for (i = 0; i < source.length; i++) h = (h * 31 + source.charCodeAt(i)) % 360;
    return "hsl(" + h + ", 65%, 45%)";
  }

  // ---------- Groq one-line summary ----------
  function summarize(item) {
    var cache = lsGet("cw_summaries", {});
    var k = hash(item.title);
    if (cache[k]) return Promise.resolve(cache[k]);
    if (!C.groqKey) return Promise.resolve(MOCK ? "Mock AI summary line for the classroom display." : "");
    if (MOCK) return Promise.resolve("Mock AI summary line for the classroom display.");

    return fetch(C.groqEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + C.groqKey },
      body: JSON.stringify({
        model: C.groqModel,
        messages: [
          { role: "system", content: "You write single-line news tickers for a school classroom display. Rewrite the headline as ONE short plain-English line of max 12 words. No quotes, no exclamation marks, no source names, no emoji. Keep facts exactly." },
          { role: "user", content: item.title }
        ],
        temperature: 0.5,
        max_tokens: 40
      })
    }).then(function (r) {
      if (!r.ok) throw new Error("groq " + r.status);
      return r.json();
    }).then(function (j) {
      var line = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || "").trim().replace(/^["']|["']$/g, "");
      if (line.length > 110) line = line.slice(0, 107) + "…";
      cache[k] = line;
      var keys = Object.keys(cache);
      if (keys.length > 300) delete cache[keys[0]];
      lsSet("cw_summaries", cache);
      return line;
    }).catch(function () { return ""; });
  }

  // ---------- rendering ----------
  var currentItemId = "";
  var resolveInFlight = {};

  function showItem(item) {
    var card = $("newsCard");
    card.classList.add("fade");

    setTimeout(function () {
      currentItemId = item.id;
      $("srcName").textContent = item.source;
      $("srcDot").style.background = colorFor(item.source);
      $("newsAge").textContent = age(item.ts) || "just now";
      $("topicChip").textContent = item.label + (item.topic === "boxoffice" ? " · latest" : "");
      $("newsTitle").textContent = item.title;
      $("newsSummary").textContent = "";

      var media = $("newsMedia");
      media.classList.remove("topic-fallback");
      media.style.backgroundImage = "";
      media.style.background = "";

      if (item.img) {
        var pre = new Image();
        pre.onload = function () {
          // remember feed-provided images so future visits are instant
          var cache = lsGet("cw_imgs", {});
          if (!cache[item.id]) { cache[item.id] = item.img; lsSet("cw_imgs", cache); }
          media.style.backgroundImage = "url(\"" + item.img.replace(/"/g, "") + "\")";
        };
        pre.onerror = function () { fallbackMedia(media, item); resolveImage(item); };
        pre.src = item.img;
      } else {
        fallbackMedia(media, item);
        resolveImage(item);
      }

      card.classList.remove("fade");

      // mark as seen so it doesn't come back around soon
      var seen = lsGet("cw_seen", []);
      if (seen.indexOf(item.id) === -1) {
        seen.push(item.id);
        if (seen.length > 300) seen = seen.slice(-300);
        lsSet("cw_seen", seen);
      }

      // Groq summary (cached — instant on repeat)
      summarize(item).then(function (line) {
        if (line) $("newsSummary").textContent = line;
      });
    }, 300);
  }

  function fallbackMedia(media, item) {
    media.classList.add("topic-fallback");
    media.setAttribute("data-topic", item.label);
    media.style.background = "linear-gradient(135deg, " + item.grad[0] + " 0%, " + item.grad[1] + " 100%)";
  }

  // ---------- article image resolution ----------
  // Google News RSS rarely includes the photo, so we fetch the article page (through
  // the same proxy chain) and pull its og:image. Results are cached in localStorage.
  function applyImage(item, url) {
    if (currentItemId !== item.id) return; // rotation moved on
    var media = $("newsMedia");
    media.classList.remove("topic-fallback");
    media.style.background = "";
    media.style.backgroundImage = "url(\"" + url.replace(/"/g, "") + "\")";
  }

  function resolveImage(item) {
    if (!item.link || resolveInFlight[item.id]) return;
    var cache = lsGet("cw_imgs", {});
    if (cache[item.id]) { applyImage(item, cache[item.id]); return; }
    // negative cache: don't re-attempt a failed page for 30 minutes
    var fails = lsGet("cw_imgFails", {});
    if (fails[item.id] && Date.now() - fails[item.id] < 1800000) return;
    resolveInFlight[item.id] = true;
    var pages = [
      "https://api.allorigins.win/raw?url=" + encodeURIComponent(item.link),
      "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(item.link)
    ];
    var pIdx = 0;
    function attemptPage() {
      if (pIdx >= pages.length) {
        delete resolveInFlight[item.id];
        fails[item.id] = Date.now();
        var fk = Object.keys(fails);
        if (fk.length > 400) delete fails[fk[0]];
        lsSet("cw_imgFails", fails);
        return;
      }
      fetchWithTimeout(pages[pIdx++], 15000)
        .then(function (t) {
          var m = t.match(/<meta[^>]+property=["']og:image(?::url|:secure_url)?["'][^>]+content=["']([^"']+)["']/i)
               || t.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::url|:secure_url)?["']/i)
               || t.match(/<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i)
               || t.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i)
               || t.match(/["']thumbnailUrl["']\s*:\s*["']([^"']+)["']/i)
               || t.match(/["']image["']\s*:\s*\[\s*\{\s*["']url["']\s*:\s*["']([^"']+)["']/i);
          if (!m) throw new Error("no og:image");
          var u = m[1].replace(/\\u002f/gi, "/").replace(/\\u0026/g, "&").replace(/&amp;/g, "&").trim();
          if (!/^https?:\/\//i.test(u)) throw new Error("bad url");
          delete fails[item.id];
          lsSet("cw_imgFails", fails);
          cache[item.id] = u;
          var ks = Object.keys(cache);
          if (ks.length > 200) delete cache[ks[0]];
          lsSet("cw_imgs", cache);
          delete resolveInFlight[item.id];
          applyImage(item, u);
        })
        .catch(function () { attemptPage(); });
    }
    attemptPage();
  }

  // Warm the image cache for the next few cards in the background so the photo
  // is already there by the time rotation reaches them.
  function prefetchImages() {
    var cache = lsGet("cw_imgs", {});
    var n = Math.min(queue.length, 4);
    for (var i = 0; i < n; i++) {
      if (!queue[i].img && !cache[queue[i].id]) resolveImage(queue[i]);
    }
  }

  function renderDots() {
    var n = Math.min(queue.length, 10);
    var html = "";
    for (var i = 0; i < n; i++) {
      html += '<span class="d' + (i === mod(qIndex, n) ? " on" : "") + '"></span>';
    }
    $("dots").innerHTML = html;
  }

  function mod(a, n) { return ((a % n) + n) % n; }

  var lastCycleFetch = 0;

  // Fired every time the rotation wraps past the last card (one full cycle).
  // Pulls fresh headlines immediately — no waiting for the 15-min timer.
  function onCycleComplete() {
    // guard: never hammer the feeds if the queue is tiny (min gap in ms)
    var minGap = Math.max(C.cycleFetchMinGapMinutes * 60000,
                          queue.length * C.rotationSeconds * 500);
    if (Date.now() - lastCycleFetch < minGap) return;
    lastCycleFetch = Date.now();
    refreshNews();
  }

  function next() {
    if (!queue.length) return;
    var wrapping = (qIndex === queue.length - 1); // last card shown -> cycle done
    qIndex = (qIndex + 1) % queue.length;
    showItem(queue[qIndex]);
    renderDots();
    if (wrapping && qIndex === 0) onCycleComplete();
  }
  function prev() {
    if (!queue.length) return;
    qIndex = (qIndex - 1 + queue.length) % queue.length;
    showItem(queue[qIndex]);
    renderDots();
  }
  function resetRotation() {
    if (rotateTimer) clearInterval(rotateTimer);
    rotateTimer = setInterval(function () { if (!paused) next(); }, C.rotationSeconds * 1000);
  }

  function loadCachedNews() {
    var c = lsGet("cw_cache", null);
    if (!c || !c.items || !c.items.length || Date.now() - c.ts >= 6 * 3600000) return;
    // RECENT NEWS ONLY applies to the cache too — drop anything stale
    var maxAge = (C.maxNewsAgeHours || 36) * 3600000;
    var fresh = c.items.filter(function (it) { return it.ts && Date.now() - it.ts < maxAge; });
    if (!fresh.length) return;
    queue = fresh;
    next();
    resetRotation();
    shownFirstCard = true;
  }

  // ============================================================
  //  AUTO-UPDATE CHECK (GitHub raw vs local version)
  // ============================================================
  function checkForUpdate() {
    var s = document.createElement("script");
    var before = window.WIDGET_VERSION;
    s.src = C.repoRaw + "version.js?cb=" + Date.now();
    s.onload = function () {
      var remote = window.WIDGET_VERSION;
      window.WIDGET_VERSION = before;
      if (remote && before && remote !== before) {
        var last = lsGet("cw_lastReload", 0);
        if (Date.now() - last > C.reloadThrottleMinutes * 60000) {
          lsSet("cw_lastReload", Date.now());
          $("updateChip").classList.remove("hidden");
          setTimeout(function () { location.reload(); }, 1800);
        } else {
          $("updateChip").classList.remove("hidden");
        }
      }
      document.head.removeChild(s);
    };
    s.onerror = function () { document.head.removeChild(s); };
    document.head.appendChild(s);
  }

  // ============================================================
  //  INIT
  // ============================================================
  function init() {
    updateGreeting();
    setInterval(updateGreeting, 1000);
    renderSchedule();
    setInterval(renderSchedule, 1000);

    loadCachedNews();
    refreshNews();
    setInterval(refreshNews, C.newsRefreshMinutes * 60000);

    $("nextBtn").addEventListener("click", function () { next(); resetRotation(); });
    $("prevBtn").addEventListener("click", function () { prev(); resetRotation(); });
    $("newsCard").addEventListener("mouseenter", function () { paused = true; });
    $("newsCard").addEventListener("mouseleave", function () { paused = false; });

    checkForUpdate();
    setInterval(checkForUpdate, C.versionCheckMinutes * 60000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
