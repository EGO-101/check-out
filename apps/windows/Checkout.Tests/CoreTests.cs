using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Checkout.Core;
using Xunit;

namespace Checkout.Tests;

public class PolicyTests
{
    [Fact(DisplayName = "[MVP-041] blank / uniform / protected frames are not evidence")]
    public void Blank()
    {
        var black = new byte[200 * 100 * 4];
        Assert.True(FrameCheck.IsBlank(black, 200, 100));
        var grey = Enumerable.Repeat((byte)128, 200 * 100 * 4).ToArray();
        Assert.True(FrameCheck.IsBlank(grey, 200, 100));
        var text = (byte[])grey.Clone();
        for (var i = 0; i < text.Length; i += 4 * 7) { text[i] = text[i + 1] = text[i + 2] = 10; }
        Assert.False(FrameCheck.IsBlank(text, 200, 100));
        Assert.True(FrameCheck.IsBlank(new byte[16], 2, 2));
    }

    [Theory(DisplayName = "[MVP-044] only https (or loopback http) CHECK-OUT origin, only AI paths")]
    [InlineData("https://check-out-jbv6.onrender.com/", "https://check-out-jbv6.onrender.com/api/ai/analyse", true)]
    [InlineData("http://127.0.0.1:5178/", "http://127.0.0.1:5178/api/ai/status", true)]
    [InlineData("http://example.com/", "http://example.com/api/ai/analyse", false)]
    [InlineData("https://check-out-jbv6.onrender.com/", "https://evil.example/api/ai/analyse", false)]
    [InlineData("https://check-out-jbv6.onrender.com/", "https://check-out-jbv6.onrender.com/api/scan", false)]
    [InlineData("https://check-out-jbv6.onrender.com/", "https://check-out-jbv6.onrender.com/api/ai/analyse?x=1", false)]
    [InlineData("https://user:pw@check-out-jbv6.onrender.com/", "https://check-out-jbv6.onrender.com/api/ai/analyse", false)]
    public void Egress(string origin, string url, bool ok) => Assert.Equal(ok, EgressPolicy.UrlAllowed(origin, url));

    [Fact(DisplayName = "[MVP-044] AI body: consent + masked segments only; no image, no card number, no extra fields")]
    public void AiBody()
    {
        const string ok = """{"consent":true,"request":{"schemaVersion":"1.0","language":"uz","analysisKind":"screenshot","segments":[{"id":"s1","text":"Oldindan [SUMMA] tashlang"}]}}""";
        Assert.Null(EgressPolicy.CheckAiBody(ok));
        Assert.Equal("no_consent", EgressPolicy.CheckAiBody(ok.Replace("\"consent\":true", "\"consent\":false")));
        Assert.Equal("card_number", EgressPolicy.CheckAiBody(ok.Replace("[SUMMA]", "8600 1234 5678 9012")));
        Assert.Equal("image_data", EgressPolicy.CheckAiBody(ok.Replace("[SUMMA]", "data:image/png;base64,AAAA")));
        Assert.Equal("image_data", EgressPolicy.CheckAiBody(ok.Replace("[SUMMA]", new string('A', 500))));
        Assert.Equal("shape", EgressPolicy.CheckAiBody(ok.Replace("\"language\"", "\"image\":\"x\",\"language\"")));
        Assert.Equal("shape", EgressPolicy.CheckAiBody(ok.Replace("{\"consent\":true,", "{\"consent\":true,\"frame\":1,")));
        Assert.Equal("too_large", EgressPolicy.CheckAiBody(new string(' ', EgressPolicy.MaxAiBytes + 1)));
    }

    [Fact(DisplayName = "[MVP-044] bridge: unknown types, stale captureId, stored image/text and bad level are dropped")]
    public void Bridge()
    {
        const string r = """{"type":"result","captureId":"abc","level":"high","stored":{"image":false,"text":false}}""";
        Assert.NotNull(BridgeSchema.Parse(r, "abc"));
        Assert.Null(BridgeSchema.Parse(r, "other"));
        Assert.Null(BridgeSchema.Parse(r, null));
        Assert.Null(BridgeSchema.Parse(r.Replace("\"image\":false", "\"image\":true"), "abc"));
        Assert.Null(BridgeSchema.Parse(r.Replace("high", "safe"), "abc"));
        Assert.Null(BridgeSchema.Parse("""{"type":"shell","cmd":"calc"}""", "abc"));
        Assert.Null(BridgeSchema.Parse("not json", "abc"));
        Assert.Null(BridgeSchema.Parse(new string('x', BridgeSchema.MaxMessage + 1), "abc"));
        Assert.NotNull(BridgeSchema.Parse("""{"type":"ready"}""", null));
    }

    [Theory(DisplayName = "[MVP-042] hotkeys: two modifiers or Win required")]
    [InlineData("Ctrl+Alt+S", true)] [InlineData("Ctrl+Alt+A", true)] [InlineData("Win+Shift+F9", true)]
    [InlineData("S", false)] [InlineData("Ctrl+S", false)] [InlineData("Ctrl+Alt", false)] [InlineData("Ctrl+Alt+S+D", false)] [InlineData("Ctrl+Alt+Ö", false)]
    public void Hotkeys(string text, bool ok)
    {
        var h = HotkeySpec.Parse(text);
        Assert.Equal(ok, h is not null);
        if (text == "Ctrl+Alt+S") { Assert.Equal((uint)'S', h!.Vk); Assert.Equal(Native.MOD_CONTROL | Native.MOD_ALT | Native.MOD_NOREPEAT, h.Modifiers); }
    }

    [Fact(DisplayName = "[MVP-042] overlay: default right edge of primary work area; disconnected monitor → visible one; DPI-independent")]
    public void Placement()
    {
        var a = new MonitorArea(@"\\.\DISPLAY1", 0, 0, 1920, 1080, 0, 0, 1920, 1040, true);
        var b = new MonitorArea(@"\\.\DISPLAY2", 1920, 0, 2560, 1440, 1920, 0, 2560, 1400, false);
        var (x, y, id) = OverlayPlacement.Place(null, [a, b], 120, 60);
        Assert.Equal((1920 - 120 - 12, (1040 - 60) / 2, a.Id), (x, y, id));
        var saved = OverlayPlacement.Remember(1920 + 2560 - 120, 0, 120, 60, [a, b]);
        Assert.Equal(b.Id, saved.MonitorId);
        Assert.Equal((1920 + 2560 - 120, 0, b.Id), OverlayPlacement.Place(saved, [a, b], 120, 60));
        // monitor 2 unplugged: back to the primary, inside its work area
        var (x2, y2, id2) = OverlayPlacement.Place(saved, [a], 120, 60);
        Assert.Equal(a.Id, id2); Assert.InRange(x2, 0, 1920 - 120); Assert.InRange(y2, 0, 1040 - 60);
        // same relative spot after a resolution/DPI change on monitor 2
        var b2 = b with { Width = 3840, Height = 2160, WorkWidth = 3840, WorkHeight = 2100 };
        Assert.Equal((1920 + 3840 - 120, 0, b.Id), OverlayPlacement.Place(saved, [a, b2], 120, 60));
    }

    [Fact(DisplayName = "[MVP-041] lifecycle: frame disposed at local result and on every abort; illegal jumps refused")]
    public void Lifecycle()
    {
        var l = new ScanLifecycle();
        Assert.False(l.Move(ScanState.Capturing));
        Assert.True(l.Move(ScanState.TargetSelected)); Assert.True(l.Move(ScanState.Capturing));
        var f = new CapturedFrame { CaptureId = "x", Width = 1, Height = 1, Png = [1, 2, 3], SourceKind = "active_window" };
        l.Attach(f);
        Assert.True(l.Move(ScanState.Ocr));
        Assert.NotNull(l.Frame);
        Assert.True(l.Move(ScanState.LocalResult));
        Assert.Null(l.Frame); Assert.Empty(f.Png);
        Assert.True(l.Move(ScanState.AiPending)); Assert.True(l.Move(ScanState.LocalResult)); // AI failed → local fallback
        Assert.True(l.Move(ScanState.Idle));
        var g = new CapturedFrame { CaptureId = "y", Width = 1, Height = 1, Png = [9], SourceKind = "region" };
        l.Move(ScanState.TargetSelected); l.Move(ScanState.Capturing); l.Attach(g);
        Assert.True(l.Move(ScanState.Cancelled)); Assert.Empty(g.Png);
    }
}

/// <summary>Real Windows Graphics Capture against windows this test creates (no user content is captured).</summary>
public class CaptureTests
{
    sealed class TestWindow : IDisposable
    {
        readonly Thread thread; Form? form; readonly ManualResetEventSlim ready = new();
        public IntPtr Hwnd { get; private set; }
        public TestWindow(string text, uint affinity = Native.WDA_NONE)
        {
            thread = new Thread(() =>
            {
                form = new Form { Text = "CHECK-OUT capture test", Width = 900, Height = 300, StartPosition = FormStartPosition.Manual, Left = 80, Top = 80, BackColor = Color.White, TopMost = true, ShowInTaskbar = false };
                form.Controls.Add(new Label { Text = text, Dock = DockStyle.Fill, Font = new Font("Segoe UI", 28), ForeColor = Color.Black });
                form.Shown += (_, _) => { Hwnd = form.Handle; if (affinity != 0) Native.SetWindowDisplayAffinity(Hwnd, affinity); ready.Set(); };
                Application.Run(form);
            });
            thread.SetApartmentState(ApartmentState.STA); thread.IsBackground = true; thread.Start();
            ready.Wait(TimeSpan.FromSeconds(10)); Thread.Sleep(400);
        }
        public void Close() { form?.Invoke(() => form.Close()); thread.Join(5000); }
        public void Dispose() { if (thread.IsAlive) Close(); }
    }

    // the test host process owns the test window, so use a foreign "own process" id
    const uint NotUs = 1;

    [Fact(DisplayName = "[MVP-041] WGC captures one frame of the target window into memory (PNG), size matches")]
    public async Task CapturesWindow()
    {
        Assert.True(WgcCapture.Supported, "GraphicsCaptureSession.IsSupported");
        using var w = new TestWindow("Oldindan 450 000 so‘m tashlang");
        var t = WindowTarget.Of(w.Hwnd);
        var r = await WgcCapture.WindowAsync(t, NotUs, TimeSpan.FromSeconds(5));
        Assert.True(r.Ok, $"{r.Error} {r.Detail}");
        using var f = r.Frame!;
        Assert.Equal("active_window", f.SourceKind);
        Native.GetWindowRect(w.Hwnd, out var rect);
        // the test host is DPI-unaware: GetWindowRect is in logical pixels, WGC frames are physical
        Assert.InRange((double)f.Width / f.Height, (double)rect.Width / rect.Height * 0.95, (double)rect.Width / rect.Height * 1.05);
        Assert.True(f.Width >= rect.Width - 24, "frame is at least the logical size");
        Assert.Equal(new byte[] { 0x89, 0x50, 0x4E, 0x47 }, f.Png[..4]);
        Directory.CreateDirectory(Evidence.Dir);
        File.WriteAllBytes(Path.Combine(Evidence.Dir, "wgc-test-window.png"), f.Png);
    }

    [Fact(DisplayName = "[MVP-041] protected window (WDA_MONITOR) → BlankOrProtected, never a picture")]
    public async Task ProtectedWindow()
    {
        using var w = new TestWindow("Maxfiy oyna", Native.WDA_MONITOR);
        var r = await WgcCapture.WindowAsync(WindowTarget.Of(w.Hwnd), NotUs, TimeSpan.FromSeconds(5));
        Assert.Equal(CaptureError.BlankOrProtected, r.Error);
        Assert.Null(r.Frame);
    }

    [Fact(DisplayName = "[MVP-041] abort: closed target, own window, zero handle")]
    public async Task Aborts()
    {
        var w = new TestWindow("closing");
        var t = WindowTarget.Of(w.Hwnd);
        w.Close();
        Assert.Equal(CaptureError.TargetGone, (await WgcCapture.WindowAsync(t, NotUs, TimeSpan.FromSeconds(3))).Error);
        using var own = new TestWindow("own");
        Assert.Equal(CaptureError.OwnWindow, (await WgcCapture.WindowAsync(WindowTarget.Of(own.Hwnd), (uint)Environment.ProcessId, TimeSpan.FromSeconds(3))).Error);
        Assert.Equal(CaptureError.TargetGone, (await WgcCapture.WindowAsync(new WindowTarget(IntPtr.Zero, 0, "", ""), NotUs, TimeSpan.FromSeconds(3))).Error);
    }

    [Fact(DisplayName = "[MVP-041] region: primary monitor capture cropped to the selected rectangle")]
    public async Task Region()
    {
        using var w = new TestWindow("Region 450 000");
        var mon = Native.Monitors().First(m => m.Primary);
        var r = await WgcCapture.RegionAsync(mon.Handle, new Native.RECT { Left = 80, Top = 80, Right = 580, Bottom = 330 }, TimeSpan.FromSeconds(5));
        Assert.True(r.Ok, $"{r.Error} {r.Detail}");
        using var f = r.Frame!;
        Assert.Equal((500, 250, "region"), (f.Width, f.Height, f.SourceKind));
    }
}

static class Evidence
{
    public static string Dir => Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "..", "CHECK-OUT-Progress", "evidence", "MVP-041"));
}
