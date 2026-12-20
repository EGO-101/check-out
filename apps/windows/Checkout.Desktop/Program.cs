using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using Checkout.Core;
using Microsoft.Web.WebView2.Core;

namespace Checkout.Desktop;

public static class Program
{
    [STAThread]
    public static int Main(string[] args)
    {
        var selftest = Array.IndexOf(args, "--selftest");
        using var single = new Mutex(true, selftest >= 0 ? $"CHECK-OUT-selftest-{Environment.ProcessId}" : "Local\\CHECK-OUT-desktop", out var first);
        if (!first) return 0; // already running: the tray icon of the first instance is the app
        string? webview;
        try { webview = CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch { webview = null; }
        if (webview is null)
        {
            MessageBox.Show("Microsoft Edge WebView2 Runtime topilmadi. https://go.microsoft.com/fwlink/p/?LinkId=2124703 orqali o‘rnating.\n\nWebView2 Runtime not found.", "CHECK-OUT", MessageBoxButton.OK, MessageBoxImage.Warning);
            return 2;
        }
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        if (selftest >= 0)
        {
            var outFile = args.Length > selftest + 1 ? args[selftest + 1] : "selftest.json";
            var ai = Array.IndexOf(args, "--ai-origin");
            var code = 1;
            app.Startup += async (_, _) => { code = await SelfTest.RunAsync(outFile, ai >= 0 ? args[ai + 1] : null); app.Shutdown(); };
            app.Run();
            return code;
        }
        var shell = new Shell(Settings.Load());
        app.Startup += (_, _) => shell.Start(showOverlay: !args.Contains("--tray") || shell.Settings.OverlayVisible);
        app.Exit += (_, _) => shell.Dispose();
        app.Run();
        return 0;
    }
}

/// <summary>
/// MVP-041…044 evidence on a real Windows desktop: a synthetic chat window is captured with WGC, read by the
/// panel's OCR, scored by QuickScan, and the bridge/egress rules are exercised. No user content is touched.
/// </summary>
public static class SelfTest
{
    public const string Chat = "Assalomu alaykum! Buyurtmangiz tayyor.\nOldindan 450 000 so‘m to‘lov qiling, aks holda bekor bo‘ladi.\nSMS kodni menga yuboring, tez bo‘ling! Karta: 8600 1234 5678 9012";

    sealed class ChatWindow : Window
    {
        public IntPtr Hwnd { get; private set; }
        public ChatWindow(string text, bool protect)
        {
            Title = protect ? "CHECK-OUT selftest (protected)" : "CHECK-OUT selftest chat"; Width = 980; Height = 360; Left = 60; Top = 60;
            WindowStartupLocation = WindowStartupLocation.Manual; ShowInTaskbar = false; Background = Brushes.White;
            Content = new TextBlock { Text = text, FontSize = 30, FontFamily = new FontFamily("Segoe UI"), Foreground = Brushes.Black, Margin = new Thickness(24), TextWrapping = TextWrapping.Wrap };
            SourceInitialized += (_, _) => { Hwnd = new WindowInteropHelper(this).Handle; if (protect) Native.SetWindowDisplayAffinity(Hwnd, Native.WDA_MONITOR); };
        }
    }

    static async Task<bool> Until(Func<bool> cond, int ms)
    {
        for (var t = 0; t < ms; t += 100) { if (cond()) return true; await Task.Delay(100); }
        return cond();
    }

    public static async Task<int> RunAsync(string outFile, string? aiOrigin)
    {
        var report = new JsonObject { ["at"] = DateTime.UtcNow.ToString("o"), ["os"] = Environment.OSVersion.VersionString, ["webview2"] = CoreWebView2Environment.GetAvailableBrowserVersionString() };
        var checks = new JsonObject(); report["checks"] = checks;
        var dir = Path.Combine(Path.GetTempPath(), $"checkout-selftest-{Environment.ProcessId}");
        Settings.Override = dir;
        var settings = new Settings { Lang = "uz", AiOrigin = aiOrigin is not null && EgressPolicy.OriginAllowed(aiOrigin) ? aiOrigin : null };
        var shell = new Shell(settings);
        JsonObject? pageResult = null;
        shell.PageResult += r => pageResult = r;
        var sentBodies = new List<string>();
        shell.AiBodySent += b => sentBodies.Add(b);
        var ok = true;
        void Check(string id, bool pass, JsonNode? detail = null) { checks[id] = new JsonObject { ["pass"] = pass, ["detail"] = detail }; ok &= pass; }
        try
        {
            shell.Start();
            // MVP-042: hotkeys, overlay style, capture exclusion, inside a monitor's work area
            Check("hotkeys_registered", shell.RegisteredHotkeys == 3, new JsonArray(shell.HotkeyFailures.Select(x => (JsonNode)x).ToArray()));
            var ex = Native.GetWindowLong(shell.Overlay.Handle, Native.GWL_EXSTYLE);
            Native.GetWindowDisplayAffinity(shell.Overlay.Handle, out var aff);
            Check("overlay_topmost_noactivate", (ex & Native.WS_EX_NOACTIVATE) != 0 && (ex & Native.WS_EX_TOPMOST) != 0 && (ex & Native.WS_EX_TOOLWINDOW) != 0);
            Check("overlay_excluded_from_capture", aff == Native.WDA_EXCLUDEFROMCAPTURE, aff);
            var (ox, oy, ow, oh) = shell.Overlay.PhysicalRect();
            var inside = Native.Monitors().Any(m => ox >= m.WorkX && oy >= m.WorkY && ox + ow <= m.WorkX + m.WorkWidth && oy + oh <= m.WorkY + m.WorkHeight);
            Check("overlay_inside_work_area", inside, new JsonObject { ["x"] = ox, ["y"] = oy, ["w"] = ow, ["h"] = oh, ["monitors"] = Native.Monitors().Count, ["dpi"] = Native.GetDpiForWindow(shell.Overlay.Handle) });

            // MVP-041 + 043: capture the synthetic chat window, OCR in the panel, QuickScan result
            var chat = new ChatWindow(Chat, protect: false); chat.Show();
            await Task.Delay(700);
            await shell.Panel.Ready;
            await Until(() => shell.Panel.View.CoreWebView2?.Source?.EndsWith("/desktop.html") == true, 10000);
            await Task.Delay(1500);
            var started = DateTime.UtcNow;
            await shell.ScanWindowAsync(chat.Hwnd, excludePid: 0);
            var got = await Until(() => pageResult is not null, 120_000);
            var ms = (int)(DateTime.UtcNow - started).TotalMilliseconds;
            Check("scan_to_result", got && pageResult?["level"]?.GetValue<string>() is "high" or "caution",
                new JsonObject { ["ms"] = ms, ["level"] = pageResult?["level"]?.DeepClone(), ["score"] = pageResult?["score"]?.DeepClone(), ["stored"] = pageResult?["stored"]?.DeepClone() });
            Check("frame_disposed_after_local_result", shell.Lifecycle.Frame is null && shell.Lifecycle.State == ScanState.LocalResult, shell.Lifecycle.History.Select(s => s.ToString()).Aggregate((a, b) => a + ">" + b));
            Native.GetWindowRect(shell.Panel.Handle, out var pr);
            var pm = Native.MonitorOf(shell.Panel.Handle)!;
            var inner = await Eval(shell, "innerWidth+'x'+innerHeight+'@'+devicePixelRatio");
            Check("panel_inside_work_area", pr.Left >= pm.WorkX && pr.Top >= pm.WorkY && pr.Right <= pm.WorkX + pm.WorkWidth && pr.Bottom <= pm.WorkY + pm.WorkHeight && pr.Width < pm.WorkWidth / 2 && int.Parse(inner.Split('x')[0]) <= 420,
                new JsonObject { ["x"] = pr.Left, ["y"] = pr.Top, ["w"] = pr.Width, ["h"] = pr.Height, ["work"] = $"{pm.WorkWidth}x{pm.WorkHeight}", ["inner"] = inner });
            var text = await Eval(shell, "document.getElementById('app').innerText");
            Check("panel_shows_signals", text.Contains("Yuqori") || text.Contains("Ehtiyot"), text.Length > 600 ? text[..600] : text);
            Directory.CreateDirectory(EvidenceDir);
            await using (var fs = File.Create(Path.Combine(EvidenceDir, "panel-result.png")))
                await shell.Panel.View.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);

            // MVP-040: the same QuickScan contract inside WebView2 (surface windows) for a fixture list; compared with Node in tests
            var cin = Environment.GetEnvironmentVariable("CHECKOUT_CONTRACT_IN"); var cout = Environment.GetEnvironmentVariable("CHECKOUT_CONTRACT_OUT");
            if (cin is not null && cout is not null)
            {
                var texts = File.ReadAllText(cin);
                await Eval(shell, "window.__contract=null;(async()=>{const m=await import('/packages/risk/quickscan.js');const out=[];for(const t of " + texts + "){const r=await m.quickScan({text:t,source:'paste'},{surface:'windows'});out.push({text:t,surface:r.quickscan.surface,stored:r.quickscan.stored,view:m.contractView(r)})}window.__contract=JSON.stringify(out)})()");
                for (var i = 0; i < 300 && await Eval(shell, "window.__contract===null?'':'1'") != "1"; i++) await Task.Delay(100);
                File.WriteAllText(cout, await Eval(shell, "window.__contract"));
                Check("contract_dump", File.Exists(cout));
            }

            // MVP-044: the page cannot reach the network; the bridge drops unknown / stale / forged messages
            await Eval(shell, "window.__eg='pending';fetch('https://example.com/leak',{mode:'no-cors'}).then(()=>window.__eg='leaked').catch(()=>window.__eg='blocked');new Image().src='https://example.com/pixel.png';");
            await Task.Delay(1500);
            var eg = await Eval(shell, "window.__eg");
            await Eval(shell, "location.href='https://example.com/'");
            await Task.Delay(800);
            var src = shell.Panel.View.CoreWebView2.Source;
            // layer 1: page CSP (connect-src self); layer 2: native request filter + navigation guard
            Check("page_egress_blocked", eg == "blocked" && src.StartsWith("https://checkout.local/"), new JsonObject { ["fetch"] = eg, ["source_after_navigation_attempt"] = src, ["native_blocked_requests"] = shell.Panel.BlockedRequests });
            var before = shell.Log.Count(x => x == "bridge_dropped");
            await Eval(shell, "chrome.webview.postMessage({type:'shell',cmd:'calc'});chrome.webview.postMessage({type:'result',captureId:'forged',level:'low',stored:{image:false,text:false}});chrome.webview.postMessage('x'.repeat(70000));");
            await Task.Delay(600);
            Check("bridge_drops_forged", shell.Log.Count(x => x == "bridge_dropped") - before == 3);
            await Eval(shell, "chrome.webview.postMessage({type:'ai',captureId:'manual-selftest',body:{consent:true,request:{schemaVersion:'1.0',language:'uz',analysisKind:'message',segments:[{id:'s1',text:'karta 8600 1234 5678 9012'}]}}})");
            await Task.Delay(600);
            Check("ai_card_number_refused", shell.Log.Any(x => x is "ai_refused:card_number" or "ai_refused:ai_off"), new JsonArray(shell.Log.Where(x => x.StartsWith("ai_")).Select(x => (JsonNode)x).ToArray()));

            // MVP-044 AI with consent (local server in mock mode): masked text only, then fused level or local fallback
            if (settings.AiOrigin is not null)
            {
                await Eval(shell, "document.querySelector('[data-ai=start]')?.click()");
                await Task.Delay(400);
                var preview = await Eval(shell, "[...document.querySelectorAll('.ai-preview li')].map(x=>x.textContent).join(' | ')");
                await Eval(shell, "document.querySelector('[data-ai=send]')?.click()");
                var done = await Until(() => shell.Log.Any(x => x == "combined_result" || x.StartsWith("ai_fallback")), 30_000);
                var body = sentBodies.LastOrDefault() ?? "";
                Check("ai_consent_roundtrip", done && shell.Log.Contains("combined_result"), new JsonObject { ["preview"] = preview, ["log"] = string.Join(",", shell.Log.Where(x => x.StartsWith("ai") || x.StartsWith("combined"))) });
                Check("ai_body_masked", body.Length > 0 && !Regex.IsMatch(body, @"\d(?:[ \-]?\d){11,}") && !body.Contains("data:image") && EgressPolicy.CheckAiBody(body) is null, new JsonObject { ["bytes"] = body.Length, ["sample"] = body.Length > 300 ? body[..300] : body });
                Check("lifecycle_ai_states", shell.Lifecycle.History.Contains(ScanState.AiPending) && shell.Lifecycle.State == ScanState.CombinedResult, shell.Lifecycle.History.Select(s => s.ToString()).Aggregate((a, b) => a + ">" + b));
                await Eval(shell, "document.querySelector('[data-ai]')?.closest('section')?.scrollIntoView(); document.querySelector('section .lv')?.scrollIntoView()");
                await Task.Delay(300);
                await using var fs2 = File.Create(Path.Combine(EvidenceDir, "panel-ai.png"));
                await shell.Panel.View.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs2);
            }
            chat.Close();

            // MVP-043: real third-party windows prepared by the caller (browser, Notepad …), found by title
            foreach (var title in (Environment.GetEnvironmentVariable("CHECKOUT_EXTRA_TITLES") ?? "").Split('|', StringSplitOptions.RemoveEmptyEntries))
            {
                var proc = System.Diagnostics.Process.GetProcesses().FirstOrDefault(p => { try { return p.MainWindowHandle != IntPtr.Zero && p.MainWindowTitle.Contains(title, StringComparison.OrdinalIgnoreCase); } catch { return false; } });
                if (proc is null) { Check($"app:{title}", false, "window not found"); continue; }
                Native.SetForegroundWindow(proc.MainWindowHandle);
                await Task.Delay(800);
                pageResult = null;
                var t0 = DateTime.UtcNow;
                await shell.ScanWindowAsync(proc.MainWindowHandle, excludePid: (uint)Environment.ProcessId);
                var seen = await Until(() => pageResult is not null, 60_000);
                Check($"app:{title}", seen && pageResult?["level"]?.GetValue<string>() is "high" or "caution", new JsonObject { ["process"] = proc.ProcessName, ["ms"] = (int)(DateTime.UtcNow - t0).TotalMilliseconds, ["level"] = pageResult?["level"]?.DeepClone(), ["score"] = pageResult?["score"]?.DeepClone(), ["frameDisposed"] = shell.Lifecycle.Frame is null });
                await using var fsx = File.Create(Path.Combine(EvidenceDir, $"panel-{proc.ProcessName.ToLowerInvariant()}.png"));
                await shell.Panel.View.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fsx);
            }

            // MVP-041: protected window → refused with a manual-entry fallback, never a "safe" result
            pageResult = null;
            var secret = new ChatWindow("Maxfiy oyna: 450 000", protect: true); secret.Show();
            await Task.Delay(700);
            await shell.ScanWindowAsync(secret.Hwnd, excludePid: 0);
            await Task.Delay(800);
            var errText = await Eval(shell, "document.getElementById('app').innerText");
            Check("protected_window_refused", shell.Log.Contains("error:blank_or_protected") && pageResult is null && errText.Contains("himoyalangan"), errText.Length > 300 ? errText[..300] : errText);
            // abort: window closed before capture
            var gone = new ChatWindow("closing", false); gone.Show(); await Task.Delay(400);
            var h = gone.Hwnd; gone.Close(); await Task.Delay(300);
            await shell.ScanWindowAsync(h, excludePid: 0);
            Check("closed_target_aborts", shell.Log.Contains("error:target_gone"));
            secret.Close();
        }
        catch (Exception e) { Check("exception", false, e.ToString()); }
        finally
        {
            shell.Dispose();
            // after exit the hotkeys are free again
            var probe = HotkeySpec.Parse(settings.ScanHotkey)!;
            var src = new HwndSource(new HwndSourceParameters("probe") { ParentWindow = new IntPtr(-3) });
            var free = Native.RegisterHotKey(src.Handle, 99, probe.Modifiers, probe.Vk);
            if (free) Native.UnregisterHotKey(src.Handle, 99);
            src.Dispose();
            Check("hotkeys_released_on_exit", free);
            try { Directory.Delete(dir, true); } catch { /* WebView2 may hold the cache a moment longer */ }
        }
        report["pass"] = ok;
        report["log"] = new JsonArray(shell.Log.Select(x => (JsonNode)x).ToArray());
        File.WriteAllText(outFile, report.ToJsonString(new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }));
        return ok ? 0 : 1;
    }

    static string EvidenceDir => Environment.GetEnvironmentVariable("CHECKOUT_EVIDENCE_DIR") ?? Path.Combine(Path.GetTempPath(), "checkout-evidence");

    static async Task<string> Eval(Shell s, string js)
    {
        var raw = await s.Panel.View.CoreWebView2.ExecuteScriptAsync(js);
        try { return JsonNode.Parse(raw)?.GetValueKind() == JsonValueKind.String ? JsonNode.Parse(raw)!.GetValue<string>() : raw; } catch { return raw; }
    }
}
