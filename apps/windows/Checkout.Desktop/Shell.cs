using System.Diagnostics;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Interop;
using Checkout.Core;
using Microsoft.Win32;
using WinForms = System.Windows.Forms;

namespace Checkout.Desktop;

/// <summary>
/// The desktop controller: tray, global hotkeys, foreground tracking, one-frame capture, the bridge to the local panel
/// and the only network call (optional AI, after consent, masked text only).
/// </summary>
public sealed class Shell : IDisposable
{
    public Settings Settings { get; }
    public OverlayWindow Overlay { get; } = new();
    public PanelWindow Panel { get; } = new();
    public ScanLifecycle Lifecycle { get; } = new();
    public readonly List<string> Log = [];   // state names and error codes only, never content
    public event Action<JsonObject>? PageResult;
    public event Action<string>? AiBodySent;

    readonly uint ownPid = (uint)Environment.ProcessId;
    readonly WinForms.NotifyIcon tray = new();
    HwndSource? msgWindow;
    readonly Dictionary<int, Action> hotkeys = [];
    readonly List<string> hotkeyFailures = [];
    IntPtr lastForeign;
    IntPtr winEventHook;
    readonly Native.WinEventProc foregroundProc;
    CancellationTokenSource? scanCts;
    static readonly HttpClient Http = new(new SocketsHttpHandler { UseCookies = false, AllowAutoRedirect = false, ConnectTimeout = TimeSpan.FromSeconds(10) }) { Timeout = TimeSpan.FromSeconds(25) };

    public Shell(Settings settings)
    {
        Settings = settings;
        foregroundProc = OnForeground;
        OverlayWindow.Tip = k => T(k == "scan" ? "scan" : "assist");
        Overlay.ScanClicked += () => _ = ScanForegroundAsync();
        Overlay.AssistClicked += () => OpenPanel(manual: true);
        Overlay.Moved += SaveOverlay;
        Panel.PageMessage += OnPageMessage;
        SystemEvents.SessionSwitch += OnSessionSwitch;
        SystemEvents.DisplaySettingsChanged += (_, _) => Application.Current?.Dispatcher.Invoke(PlaceOverlay);
    }

    // ---------- strings (uz / ru / en) ----------
    static readonly Dictionary<string, string[]> S = new()
    {
        ["scan"] = ["Tezkor skan (Ctrl+Alt+S)", "Быстрый скан (Ctrl+Alt+S)", "Quick scan (Ctrl+Alt+S)"],
        ["assist"] = ["Assistentni ochish (Ctrl+Alt+A)", "Открыть ассистент (Ctrl+Alt+A)", "Open assistant (Ctrl+Alt+A)"],
        ["region"] = ["Ekran qismini tekshirish (Ctrl+Alt+R)", "Проверить часть экрана (Ctrl+Alt+R)", "Check a screen area (Ctrl+Alt+R)"],
        ["buttons"] = ["Ikki tugmani ko‘rsatish", "Показывать две кнопки", "Show the two buttons"],
        ["ai"] = ["AI izohi (niqoblangan matn, har safar rozilik bilan)", "AI-пояснение (замаскированный текст, согласие каждый раз)", "AI explanation (masked text, consent every time)"],
        ["autostart"] = ["Windows bilan birga ishga tushirish", "Запускать вместе с Windows", "Start with Windows"],
        ["lang"] = ["Til", "Язык", "Language"],
        ["theme"] = ["Kun/tun", "День/ночь", "Day/night"],
        ["exit"] = ["Chiqish", "Выход", "Exit"],
        ["hotkey_busy"] = ["Tugmalar birikmasi band: {0}. Tray menyusidan foydalaning.", "Сочетание клавиш занято: {0}. Используйте меню в трее.", "Hotkey already in use: {0}. Use the tray menu."],
        ["running"] = ["CHECK-OUT ishlayapti. Ctrl+Alt+S — faol oynani tekshirish.", "CHECK-OUT работает. Ctrl+Alt+S — проверить активное окно.", "CHECK-OUT is running. Ctrl+Alt+S checks the active window."],
    };
    public string T(string k) => S.TryGetValue(k, out var v) ? v[Settings.Lang switch { "ru" => 1, "en" => 2, _ => 0 }] : k;

    // ---------- start / stop ----------
    public void Start(bool showOverlay = true)
    {
        var p = new HwndSourceParameters("CHECK-OUT hotkeys") { ParentWindow = new IntPtr(-3) /* HWND_MESSAGE */, Width = 0, Height = 0 };
        msgWindow = new HwndSource(p);
        msgWindow.AddHook(WndProc);
        Register(Settings.ScanHotkey, () => _ = ScanForegroundAsync());
        Register(Settings.PanelHotkey, () => OpenPanel(manual: true));
        Register(Settings.RegionHotkey, () => _ = ScanRegionAsync());
        winEventHook = Native.SetWinEventHook(Native.EVENT_SYSTEM_FOREGROUND, Native.EVENT_SYSTEM_FOREGROUND, IntPtr.Zero, foregroundProc, 0, 0, Native.WINEVENT_OUTOFCONTEXT);
        OnForeground(IntPtr.Zero, 0, Native.GetForegroundWindow(), 0, 0, 0, 0);
        BuildTray();
        Overlay.Show();
        PlaceOverlay();
        if (!showOverlay || !Settings.OverlayVisible) Overlay.Hide();
        Panel.Show(); Panel.Hide(); // create the WebView2 early so the first scan is fast
        if (hotkeyFailures.Count > 0) tray.ShowBalloonTip(4000, "CHECK-OUT", string.Format(T("hotkey_busy"), string.Join(", ", hotkeyFailures)), WinForms.ToolTipIcon.Warning);
    }

    public IReadOnlyList<string> HotkeyFailures => hotkeyFailures;
    public int RegisteredHotkeys => hotkeys.Count;

    void Register(string text, Action action)
    {
        var spec = HotkeySpec.Parse(text);
        var id = hotkeys.Count + 1;
        if (spec is null || !Native.RegisterHotKey(msgWindow!.Handle, id, spec.Modifiers, spec.Vk)) { hotkeyFailures.Add(text); return; }
        hotkeys[id] = action;
    }

    IntPtr WndProc(IntPtr hwnd, int msg, IntPtr w, IntPtr l, ref bool handled)
    {
        if (msg == Native.WM_HOTKEY && hotkeys.TryGetValue(w.ToInt32(), out var a)) { handled = true; a(); }
        return IntPtr.Zero;
    }

    void OnForeground(IntPtr hook, uint ev, IntPtr hwnd, int obj, int child, uint thread, uint time)
    {
        if (hwnd != IntPtr.Zero && Native.ProcessOf(hwnd) != ownPid) lastForeign = hwnd;
        // MVP-041 target binding: switching to another app while a window capture runs aborts it
        if (Lifecycle.State == ScanState.Capturing && hwnd != IntPtr.Zero && Native.ProcessOf(hwnd) != ownPid && currentTarget is { } t && hwnd != t.Hwnd) scanCts?.Cancel();
    }

    void OnSessionSwitch(object? s, SessionSwitchEventArgs e)
    {
        if (e.Reason is not (SessionSwitchReason.SessionLock or SessionSwitchReason.ConsoleDisconnect or SessionSwitchReason.RemoteDisconnect)) return;
        scanCts?.Cancel();
        Application.Current?.Dispatcher.Invoke(() =>
        {
            if (Lifecycle.State is ScanState.TargetSelected or ScanState.Capturing or ScanState.Ocr) { Lifecycle.Move(ScanState.Cancelled); Lifecycle.Move(ScanState.Idle); Panel.Post(new { type = "capture-error", code = "session_locked" }); }
        });
        Log.Add("session_locked");
    }

    // ---------- overlay placement ----------
    void PlaceOverlay()
    {
        if (Overlay.Handle == IntPtr.Zero) return;
        var (_, _, w, h) = Overlay.PhysicalRect();
        var (x, y, _) = OverlayPlacement.Place(Settings.Overlay, Native.Monitors(), w, h);
        Overlay.PlacePhysical(x, y);
    }

    void SaveOverlay()
    {
        var (x, y, w, h) = Overlay.PhysicalRect();
        var mons = Native.Monitors();
        Settings.Overlay = OverlayPlacement.Remember(x, y, w, h, mons);
        PlaceOverlay(); // clamp back inside the work area if it was dragged off-screen
        Settings.Save();
    }

    // ---------- scan ----------
    WindowTarget? currentTarget;

    /// <summary>The window the user was looking at: the foreground app, or the last one before our own panel.</summary>
    public IntPtr TargetWindow()
    {
        var fg = Native.GetForegroundWindow();
        return fg != IntPtr.Zero && Native.ProcessOf(fg) != ownPid ? fg : lastForeign;
    }

    public Task ScanForegroundAsync() => ScanWindowAsync(TargetWindow(), ownPid);

    public async Task ScanWindowAsync(IntPtr hwnd, uint excludePid)
    {
        BeginScan();
        var target = WindowTarget.Of(hwnd);
        currentTarget = target;
        Lifecycle.Move(ScanState.TargetSelected); Log.Add("target_selected");
        Lifecycle.Move(ScanState.Capturing); Log.Add("capturing");
        var outcome = await WgcCapture.WindowAsync(target, excludePid, TimeSpan.FromSeconds(5), scanCts!.Token);
        await Deliver(outcome, Native.MonitorOf(hwnd));
    }

    public async Task ScanRegionAsync()
    {
        var m = Native.MonitorAtCursor();
        if (m is null) return;
        var picker = new RegionWindow(m);
        picker.Show(); picker.Activate();
        var rect = await picker.Result;
        if (rect is null) return;
        await Task.Delay(150); // let the compositor drop the dimmed layer before the frame is taken
        await ScanRegionAsync(m, rect.Value);
    }

    public async Task ScanRegionAsync(MonitorArea m, Native.RECT rect)
    {
        BeginScan();
        currentTarget = null;
        Lifecycle.Move(ScanState.TargetSelected); Log.Add("target_selected");
        Lifecycle.Move(ScanState.Capturing); Log.Add("capturing");
        var outcome = await WgcCapture.RegionAsync(m.Handle, rect, TimeSpan.FromSeconds(5), scanCts!.Token);
        await Deliver(outcome, m);
    }

    void BeginScan()
    {
        scanCts?.Cancel();
        scanCts = new CancellationTokenSource();
        Lifecycle.Reset();
    }

    async Task Deliver(CaptureOutcome outcome, MonitorArea? monitor)
    {
        await Panel.Ready;
        if (monitor is not null) Panel.PlaceNear(monitor);
        Panel.ShowPanel();
        if (!outcome.Ok)
        {
            Lifecycle.Move(outcome.Error == CaptureError.Cancelled ? ScanState.Cancelled : ScanState.Error);
            var code = Snake(outcome.Error);
            Log.Add($"error:{code}");
            Panel.Post(new { type = "capture-error", code });
            Lifecycle.Move(ScanState.Idle);
            return;
        }
        var frame = outcome.Frame!;
        Lifecycle.Attach(frame); Lifecycle.Bind(frame.CaptureId);
        Lifecycle.Move(ScanState.Ocr); Log.Add("ocr");
        Panel.Post(new { type = "scan", captureId = frame.CaptureId, png = Convert.ToBase64String(frame.Png), kind = frame.SourceKind });
        frame.Dispose(); // the page has its own copy for OCR; the native buffer is cleared now
    }

    static string Snake(CaptureError e) => string.Concat(e.ToString().Select((c, i) => i > 0 && char.IsUpper(c) ? "_" + char.ToLowerInvariant(c) : char.ToLowerInvariant(c).ToString()));

    public void OpenPanel(bool manual)
    {
        Panel.Dispatcher.Invoke(async () =>
        {
            await Panel.Ready;
            var m = Native.MonitorOf(Overlay.Handle) ?? Native.Monitors().FirstOrDefault();
            if (m is not null) Panel.PlaceNear(m);
            Panel.ShowPanel(); Panel.Activate();
            if (manual) Panel.Post(new { type = "mode", mode = "manual" });
        });
    }

    // ---------- bridge ----------
    void OnPageMessage(string json)
    {
        var msg = BridgeSchema.Parse(json, Lifecycle.ActiveId);
        if (msg is null) { Log.Add("bridge_dropped"); return; }
        switch (msg.Type)
        {
            case "ready":
                var want = msg.Body["want"]?.GetValueKind() == JsonValueKind.String ? msg.Body["want"]!.GetValue<string>() : "";
                if (want == "") Panel.Post(new { type = "init", lang = Settings.Lang, theme = Settings.Theme, palette = Settings.Palette, ai = Settings.AiOrigin is not null });
                else if (want == "scan") _ = ScanForegroundAsync();
                else if (want == "region") { Panel.Hide(); _ = ScanRegionAsync(); }
                break;
            case "result":
                Lifecycle.Move(ScanState.LocalResult); Log.Add("local_result");
                PageResult?.Invoke(msg.Body);
                break;
            case "error":
                Lifecycle.Move(ScanState.Error); Lifecycle.Move(ScanState.Idle); Log.Add("ocr_error");
                PageResult?.Invoke(msg.Body);
                break;
            case "ai":
                _ = AiAsync(msg.CaptureId, msg.Body["body"]!.AsObject());
                break;
            case "close":
                Panel.Hide();
                break;
        }
    }

    async Task AiAsync(string captureId, JsonObject body)
    {
        var bodyJson = body.ToJsonString();
        var origin = Settings.AiOrigin;
        string? reason = origin is null ? "ai_off" : EgressPolicy.CheckAiBody(bodyJson);
        var url = origin is null ? "" : new Uri(new Uri(origin), "/api/ai/analyse").ToString();
        if (reason is null && !EgressPolicy.UrlAllowed(origin!, url)) reason = "egress_denied";
        if (reason is not null) { Log.Add($"ai_refused:{reason}"); Panel.Post(new { type = "ai-result", captureId, ok = false, code = reason }); return; }
        var fromScan = captureId == Lifecycle.ActiveId && Lifecycle.Move(ScanState.AiPending);
        Log.Add("ai_pending");
        try
        {
            AiBodySent?.Invoke(bodyJson);
            using var res = await Http.PostAsync(url, new StringContent(bodyJson, Encoding.UTF8, "application/json"));
            var text = await res.Content.ReadAsStringAsync();
            if (text.Length > 256 * 1024) throw new HttpRequestException("too_large");
            var node = JsonNode.Parse(text) as JsonObject;
            if (!res.IsSuccessStatusCode || node?["ai"] is not JsonObject ai)
            {
                var code = node?["error"]?["code"]?.GetValue<string>() ?? $"http_{(int)res.StatusCode}";
                if (fromScan) Lifecycle.Move(ScanState.LocalResult);
                Log.Add($"ai_fallback:{code}");
                Panel.Post(new { type = "ai-result", captureId, ok = false, code });
                return;
            }
            if (fromScan) Lifecycle.Move(ScanState.CombinedResult);
            Log.Add("combined_result");
            Panel.PostRaw($"{{\"type\":\"ai-result\",\"captureId\":{JsonSerializer.Serialize(captureId)},\"ok\":true,\"ai\":{ai.ToJsonString()}}}");
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            if (fromScan) Lifecycle.Move(ScanState.LocalResult);
            Log.Add("ai_fallback:network");
            Panel.Post(new { type = "ai-result", captureId, ok = false, code = "network" });
        }
    }

    // ---------- tray ----------
    void BuildTray()
    {
        var ico = System.IO.Path.Combine(AppContext.BaseDirectory, "CHECK-OUT.ico");
        tray.Icon = System.IO.File.Exists(ico) ? new System.Drawing.Icon(ico) : System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        tray.Text = "CHECK-OUT";
        tray.DoubleClick += (_, _) => OpenPanel(manual: true);
        RebuildMenu();
        tray.Visible = true;
    }

    void RebuildMenu()
    {
        var menu = new WinForms.ContextMenuStrip();
        menu.Items.Add(T("scan"), null, (_, _) => _ = ScanForegroundAsync());
        menu.Items.Add(T("region"), null, (_, _) => _ = ScanRegionAsync());
        menu.Items.Add(T("assist"), null, (_, _) => OpenPanel(manual: true));
        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add(Check(T("buttons"), Settings.OverlayVisible, v => { Settings.OverlayVisible = v; if (v) { Overlay.Show(); PlaceOverlay(); } else Overlay.Hide(); }));
        menu.Items.Add(Check(T("ai"), Settings.AiOrigin is not null, v => { Settings.AiOrigin = v ? Settings.DefaultAiOrigin : null; ReinitPanel(); }));
        menu.Items.Add(Check(T("autostart"), Autostart.Enabled, v => Autostart.Set(v)));
        var lang = new WinForms.ToolStripMenuItem(T("lang"));
        foreach (var (code, name) in new[] { ("uz", "O‘zbekcha"), ("ru", "Русский"), ("en", "English") })
            lang.DropDownItems.Add(new WinForms.ToolStripMenuItem(name, null, (_, _) => { Settings.Lang = code; ReinitPanel(); RebuildMenu(); }) { Checked = Settings.Lang == code });
        menu.Items.Add(lang);
        menu.Items.Add(T("theme"), null, (_, _) => { Settings.Theme = Settings.Theme == "dark" ? "light" : "dark"; ReinitPanel(); });
        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add(T("exit"), null, (_, _) => Application.Current.Shutdown());
        tray.ContextMenuStrip = menu;
    }

    WinForms.ToolStripMenuItem Check(string text, bool on, Action<bool> set)
    {
        var i = new WinForms.ToolStripMenuItem(text) { Checked = on, CheckOnClick = true };
        i.CheckedChanged += (_, _) => { set(i.Checked); Settings.Save(); };
        return i;
    }

    void ReinitPanel()
    {
        Settings.Save();
        Panel.Post(new { type = "init", lang = Settings.Lang, theme = Settings.Theme, palette = Settings.Palette, ai = Settings.AiOrigin is not null });
    }

    public void Dispose()
    {
        scanCts?.Cancel();
        foreach (var id in hotkeys.Keys) Native.UnregisterHotKey(msgWindow!.Handle, id);
        hotkeys.Clear();
        if (winEventHook != IntPtr.Zero) Native.UnhookWinEvent(winEventHook);
        SystemEvents.SessionSwitch -= OnSessionSwitch;
        tray.Visible = false; tray.Dispose();
        msgWindow?.Dispose();
        Lifecycle.Reset();
    }
}

/// <summary>MVP-045: opt-in autostart, current user only (HKCU Run), removed by uninstall.</summary>
public static class Autostart
{
    const string Key = @"Software\Microsoft\Windows\CurrentVersion\Run", Name = "CHECK-OUT";
    public static bool Enabled { get { using var k = Registry.CurrentUser.OpenSubKey(Key); return k?.GetValue(Name) is string; } }
    public static void Set(bool on)
    {
        using var k = Registry.CurrentUser.CreateSubKey(Key);
        if (on) k.SetValue(Name, $"\"{Environment.ProcessPath}\" --tray"); else k.DeleteValue(Name, false);
    }
}
