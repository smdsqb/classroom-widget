// WidgetProvider.cs — Classroom News widget for the Windows 11 widgets board.
// Implements IWidgetProvider (Microsoft.Windows.Widgets.Providers).
using Microsoft.Windows.Widgets.Providers;
using System;
using System.Collections.Generic;
using System.Threading;

namespace ClassroomWidgetProvider
{
    public class CompactWidgetInfo
    {
        public string? widgetId { get; set; }
        public string? widgetName { get; set; }
        public bool isActive = false;
    }

    internal class WidgetProvider : IWidgetProvider
    {
        public static Dictionary<string, CompactWidgetInfo> RunningWidgets = new Dictionary<string, CompactWidgetInfo>();

        static ManualResetEvent emptyWidgetListEvent = new ManualResetEvent(false);
        public static ManualResetEvent GetEmptyWidgetListEvent() { return emptyWidgetListEvent; }

        private static readonly NewsService news = new NewsService();
        private static System.Timers.Timer? rotateTimer;
        private static System.Timers.Timer? refreshTimer;
        private static int rotationIndex = 0;

        public WidgetProvider()
        {
            // Recover the list of pinned widgets after a reboot / provider crash.
            var runningWidgets = WidgetManager.GetDefault().GetWidgetInfos();
            foreach (var widgetInfo in runningWidgets)
            {
                var widgetContext = widgetInfo.WidgetContext;
                var widgetId = widgetContext.Id;
                var widgetName = widgetContext.DefinitionId;
                if (!RunningWidgets.ContainsKey(widgetId))
                {
                    RunningWidgets[widgetId] = new CompactWidgetInfo() { widgetId = widgetId, widgetName = widgetName };
                }
            }
            StartTimers();
        }

        static void StartTimers()
        {
            if (rotateTimer == null)
            {
                rotateTimer = new System.Timers.Timer(10000); // advance the story every 10 s
                rotateTimer.Elapsed += (s, e) => Rotate();
                rotateTimer.Start();
            }
            if (refreshTimer == null)
            {
                refreshTimer = new System.Timers.Timer(10 * 60 * 1000); // re-fetch feeds every 10 min
                refreshTimer.Elapsed += (s, e) => _ = RefreshAndPush();
                refreshTimer.Start();
            }
            if (!NewsService.HasData) _ = RefreshAndPush();
        }

        static async Task RefreshAndPush()
        {
            await news.RefreshAsync();
            PushToAll();
        }

        static void Rotate()
        {
            if (!NewsService.HasData) return;
            rotationIndex++;
            PushToAll();
        }

        static void PushToAll()
        {
            try
            {
                foreach (var w in RunningWidgets.Values) UpdateWidget(w);
            }
            catch { /* widget host may be gone; next callback will retry */ }
        }

        public void CreateWidget(WidgetContext widgetContext)
        {
            var widgetId = widgetContext.Id; // To save RPC calls
            var widgetName = widgetContext.DefinitionId;
            RunningWidgets[widgetId] = new CompactWidgetInfo() { widgetId = widgetId, widgetName = widgetName };
            UpdateWidget(RunningWidgets[widgetId]);
        }

        public void DeleteWidget(string widgetId, string customState)
        {
            RunningWidgets.Remove(widgetId);
            if (RunningWidgets.Count == 0) emptyWidgetListEvent.Set();
        }

        public void OnActionInvoked(WidgetActionInvokedArgs actionInvokedArgs)
        {
            var verb = actionInvokedArgs.Verb;
            if (verb == "next")
            {
                rotationIndex++;
                var widgetId = actionInvokedArgs.WidgetContext.Id;
                if (RunningWidgets.ContainsKey(widgetId)) UpdateWidget(RunningWidgets[widgetId]);
            }
        }

        public void OnWidgetContextChanged(WidgetContextChangedArgs contextChangedArgs)
        {
            var widgetId = contextChangedArgs.WidgetContext.Id;
            if (RunningWidgets.ContainsKey(widgetId)) UpdateWidget(RunningWidgets[widgetId]);
        }

        public void Activate(WidgetContext widgetContext)
        {
            var widgetId = widgetContext.Id;
            if (RunningWidgets.ContainsKey(widgetId))
            {
                var localWidgetInfo = RunningWidgets[widgetId];
                localWidgetInfo.isActive = true;
                UpdateWidget(localWidgetInfo);
            }
        }

        public void Deactivate(string widgetId)
        {
            if (RunningWidgets.ContainsKey(widgetId)) RunningWidgets[widgetId].isActive = false;
        }

        internal static void UpdateWidget(CompactWidgetInfo localWidgetInfo)
        {
            var item = news.CurrentItem(rotationIndex);
            WidgetUpdateRequestOptions updateOptions = new WidgetUpdateRequestOptions(localWidgetInfo.widgetId);

            string dataJson = item == null
                ? "{ \"title\": \"Fetching classroom news…\", \"source\": \"\", \"age\": \"\", \"summary\": \"\", \"imageUrl\": \"\" }"
                : "{ \"title\": " + Json(item.Title) +
                  ", \"source\": " + Json(item.Source) +
                  ", \"age\": " + Json(item.Age) +
                  ", \"summary\": " + Json(item.Summary) +
                  ", \"imageUrl\": " + Json(item.ImageUrl) + " }";

            updateOptions.Template = news.TemplateJson;
            updateOptions.Data = dataJson;
            updateOptions.CustomState = rotationIndex.ToString();
            WidgetManager.GetDefault().UpdateWidget(updateOptions);
        }

        static string Json(string s)
        {
            if (s == null) return "\"\"";
            return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"")
                           .Replace("\n", " ").Replace("\r", " ").Replace("\t", " ") + "\"";
        }
    }
}
