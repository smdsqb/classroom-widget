// NewsService.cs — fetches Google News RSS (no CORS needed in C#), Groq summaries
// and og:image thumbnails, and feeds them to the widget as Adaptive Card data.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Xml.Linq;

namespace ClassroomWidgetProvider
{
    public class NewsItem
    {
        public string Title = "";
        public string Source = "";
        public string Age = "";
        public string Summary = "";
        public string ImageUrl = "";
    }

    public class NewsService
    {
        public static bool HasData => _items.Count > 0;

        private static List<NewsItem> _items = new List<NewsItem>();
        private static readonly HttpClient http = new HttpClient() { Timeout = TimeSpan.FromSeconds(15) };
        private static string? _groqKey;

        static readonly (string label, string q)[] topics =
        {
            ("Cricket",    "cricket India team match"),
            ("IPL",        "IPL auction OR IPL team news"),
            ("Football",   "Premier League OR Champions League OR Indian football"),
            ("Movies",     "Bollywood movie release OR Hollywood movie release"),
            ("Box office", "box office collection"),
            ("GTA 6",      "GTA 6"),
            ("Tech",       "iPhone launch OR Apple OR Samsung Galaxy"),
            ("Politics",   "India politics news"),
            ("Buzz",       "Bollywood celebrity couple OR celebrity romance"),
            ("Space",      "ISRO OR NASA OR space mission"),
        };

        public string TemplateJson { get; } = """
            {
              "type": "AdaptiveCard",
              "version": "1.5",
              "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
              "backgroundImage": { "url": "${imageUrl}", "horizontalAlignment": "center" },
              "body": [
                { "type": "TextBlock", "text": "${source}  ·  ${age}", "size": "small", "isSubtle": true, "spacing": "none", "wrap": true },
                { "type": "TextBlock", "text": "${title}", "size": "medium", "weight": "bolder", "wrap": true },
                { "type": "TextBlock", "text": "${summary}", "size": "small", "isSubtle": true, "wrap": true, "$when": "${summary != \"\"}" }
              ]
            }
            """;

        public NewsItem? CurrentItem(int index)
        {
            if (_items.Count == 0) return null;
            return _items[index % _items.Count];
        }

        public async Task RefreshAsync()
        {
            try
            {
                var all = new List<(string title, string source, DateTime ts, string link)>();
                foreach (var t in topics)
                {
                    try
                    {
                        var url = "https://news.google.com/rss/search?q=" + Uri.EscapeDataString(t.q) +
                                  "&hl=en-IN&gl=IN&ceid=IN:en";
                        var xml = await http.GetStringAsync(url);
                        var doc = XDocument.Parse(xml);
                        foreach (var item in doc.Descendants("item").Take(6))
                        {
                            var title = (string?)item.Element("title") ?? "";
                            var sourceEl = (string?)item.Element("source") ?? "";
                            var source = string.IsNullOrWhiteSpace(sourceEl) ? t.label : sourceEl;
                            var pubS = (string?)item.Element("pubDate") ?? "";
                            var link = (string?)item.Element("link") ?? "";
                            DateTime ts = DateTime.TryParse(pubS, out var d) ? d : DateTime.MinValue;
                            if (!string.IsNullOrWhiteSpace(title)) all.Add((CleanTitle(title, source), source, ts, link));
                        }
                    }
                    catch { /* skip a failed topic, keep the rest */ }
                }
                if (all.Count == 0) return;

                all.Sort((a, b) => b.ts.CompareTo(a.ts));
                var picked = all.Take(24).ToList();

                var tasks = picked.Select(async p =>
                {
                    var img = await ResolveImage(p.link);
                    var sum = await Summarize(p.title);
                    return new NewsItem { Title = p.title, Source = p.source, Age = Age(p.ts), Summary = sum, ImageUrl = img };
                }).ToList();

                _items = (await Task.WhenAll(tasks)).ToList();
            }
            catch { /* keep the previous items on any failure */ }
        }

        static string CleanTitle(string title, string source)
        {
            var cut = title.LastIndexOf(" - " + source, StringComparison.Ordinal);
            if (cut > 0 && cut == title.Length - source.Length - 3) return title.Substring(0, cut).Trim();
            var c2 = title.LastIndexOf(" - ", StringComparison.Ordinal);
            return c2 > 40 ? title.Substring(0, c2).Trim() : title.Trim();
        }

        static string Age(DateTime ts)
        {
            if (ts == DateTime.MinValue) return "just now";
            var d = DateTime.UtcNow - ts.ToUniversalTime();
            if (d.TotalMinutes < 60) return Math.Max(1, (int)d.TotalMinutes) + "m ago";
            if (d.TotalHours < 24) return (int)d.TotalHours + "h ago";
            return (int)d.TotalDays + "d ago";
        }

        // Google News links redirect to the publisher page; follow it and grab og:image.
        static async Task<string> ResolveImage(string googleNewsLink)
        {
            try
            {
                if (string.IsNullOrEmpty(googleNewsLink)) return "";
                var html = await http.GetStringAsync(googleNewsLink);
                var m = Regex.Match(html, "<meta[^>]+property=[\"']og:image[\"'][^>]+content=[\"']([^\"']+)[\"']", RegexOptions.IgnoreCase)
                     ?? Regex.Match(html, "<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+property=[\"']og:image[\"']", RegexOptions.IgnoreCase)
                     ?? Regex.Match(html, "<meta[^>]+name=[\"']twitter:image[\"'][^>]+content=[\"']([^\"']+)[\"']", RegexOptions.IgnoreCase);
                if (!m.Success) return "";
                var u = m.Groups[1].Value.Replace("\\u0026", "&").Replace("&amp;", "&");
                return u.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? u : "";
            }
            catch { return ""; }
        }

        static async Task<string> Summarize(string title)
        {
            try
            {
                var key = GetGroqKey();
                if (string.IsNullOrEmpty(key)) return "";

                using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.groq.com/openai/v1/chat/completions");
                req.Headers.Add("Authorization", "Bearer " + key);
                var body = new
                {
                    model = "llama-3.1-8b-instant",
                    messages = new object[]
                    {
                        new { role = "system", content = "You write single-line news tickers for a school classroom display. Rewrite the headline as ONE short plain-English line of max 12 words. No quotes, no exclamation marks, no source names, no emoji. Keep facts exactly." },
                        new { role = "user", content = title }
                    },
                    temperature = 0.5,
                    max_tokens = 40
                };
                req.Content = new StringContent(JsonSerializer.Serialize(body), System.Text.Encoding.UTF8, "application/json");
                using var resp = await http.SendAsync(req);
                if (!resp.IsSuccessStatusCode) return "";
                using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
                return doc.RootElement.GetProperty("choices")[0]
                          .GetProperty("message").GetProperty("content")
                          .GetString()?.Trim() ?? "";
            }
            catch { return ""; }
        }

        static string GetGroqKey()
        {
            if (_groqKey != null) return _groqKey;
            try
            {
                // Reuse the key saved by the Classroom Widget installer (git-ignored, local only).
                var p = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                     "ClassroomWidget", "config.local.js");
                if (File.Exists(p))
                {
                    var m = Regex.Match(File.ReadAllText(p), "groqApiKey\\s*:\\s*\"([^\"]+)\"");
                    if (m.Success) { _groqKey = m.Groups[1].Value; return _groqKey; }
                }
                var p2 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                      "ClassroomWidgetProvider", "config.json");
                if (File.Exists(p2))
                {
                    using var d = JsonDocument.Parse(File.ReadAllText(p2));
                    if (d.RootElement.TryGetProperty("groqApiKey", out var v)) { _groqKey = v.GetString() ?? ""; return _groqKey; }
                }
            }
            catch { }
            _groqKey = "";
            return _groqKey;
        }
    }
}
