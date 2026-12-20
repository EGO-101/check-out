using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Checkout.Core;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Rectangle = System.Windows.Shapes.Rectangle;
using Point = System.Windows.Point;

namespace Checkout.Desktop;

/// <summary>
/// MVP-042: the two always-on-top buttons at the screen edge. Non-activating (the app being checked keeps focus),
/// excluded from capture, draggable, position stored relative to the monitor work area.
/// </summary>
public sealed class OverlayWindow : Window
{
    public event Action? ScanClicked, AssistClicked, Moved;
    public IntPtr Handle { get; private set; }
    const int W = 56, H = 128; // DIP

    public OverlayWindow()
    {
        Title = "CHECK-OUT"; WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
        Topmost = true; ShowInTaskbar = false; ShowActivated = false; ResizeMode = ResizeMode.NoResize; Width = W; Height = H;
        var root = new Border { CornerRadius = new CornerRadius(16), Background = new SolidColorBrush(Color.FromArgb(0xE6, 0x05, 0x0D, 0x19)), BorderBrush = new SolidColorBrush(Color.FromRgb(0x0A, 0x99, 0xFF)), BorderThickness = new Thickness(1), Padding = new Thickness(6) };
        var stack = new StackPanel();
        var grip = new Border { Height = 10, Cursor = Cursors.SizeAll, Background = Brushes.Transparent, ToolTip = "Drag" };
        grip.Child = new Rectangle { Width = 20, Height = 3, RadiusX = 1.5, RadiusY = 1.5, Fill = new SolidColorBrush(Color.FromArgb(0x88, 0xFF, 0xFF, 0xFF)) };
        grip.MouseLeftButtonDown += (_, _) => { try { DragMove(); } catch (InvalidOperationException) { } Moved?.Invoke(); };
        stack.Children.Add(grip);
        stack.Children.Add(Button("scan", "M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z", () => ScanClicked?.Invoke()));
        stack.Children.Add(Button("assist", null, () => AssistClicked?.Invoke()));
        root.Child = stack; Content = root;
        SourceInitialized += (_, _) =>
        {
            Handle = new WindowInteropHelper(this).Handle;
            Native.MakeNoActivate(Handle);
            Native.SetWindowDisplayAffinity(Handle, Native.WDA_EXCLUDEFROMCAPTURE);
        };
    }

    public static Func<string, string> Tip = k => k;

    UIElement Button(string id, string? path, Action click)
    {
        var b = new Button { Width = 44, Height = 44, Margin = new Thickness(0, 6, 0, 0), Focusable = false, Cursor = Cursors.Hand, ToolTip = Tip(id), Background = Brushes.Transparent, BorderThickness = new Thickness(0) };
        System.Windows.Automation.AutomationProperties.SetName(b, Tip(id));
        if (path is not null) b.Content = new System.Windows.Shapes.Path { Data = Geometry.Parse(path), Fill = Brushes.White, Width = 22, Height = 22, Stretch = Stretch.Uniform };
        else
        {
            var ico = System.IO.Path.Combine(AppContext.BaseDirectory, "web", "icons", "48.png");
            b.Content = File.Exists(ico) ? new Image { Source = new BitmapImage(new Uri(ico)), Width = 32, Height = 32 } : new TextBlock { Text = "C", Foreground = Brushes.White, FontSize = 20 };
        }
        b.Click += (_, _) => click();
        return b;
    }

    /// <summary>Place by physical pixels (works across monitors with different DPI).</summary>
    public void PlacePhysical(int x, int y) => Native.SetWindowPos(Handle, Native.HWND_TOPMOST, x, y, 0, 0, Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
    public (int x, int y, int w, int h) PhysicalRect() { Native.GetWindowRect(Handle, out var r); return (r.Left, r.Top, r.Width, r.Height); }
}

/// <summary>MVP-043: the mini risk panel. WebView2 shows the local page; the page has no network (MVP-044).</summary>
public sealed class PanelWindow : Window
{
    public WebView2 View { get; } = new();
    public IntPtr Handle { get; private set; }
    public const string Host = "checkout.local";
    public event Action<string>? PageMessage;
    readonly TaskCompletionSource ready = new();
    public Task Ready => ready.Task;
    public int BlockedRequests;

    public PanelWindow()
    {
        Title = "CHECK-OUT"; Width = 380; Height = 600; Topmost = true; ShowInTaskbar = false; WindowStyle = WindowStyle.ToolWindow;
        Background = new SolidColorBrush(Color.FromRgb(0x05, 0x0D, 0x19));
        Content = View;
        SourceInitialized += (_, _) => { Handle = new WindowInteropHelper(this).Handle; Native.SetWindowDisplayAffinity(Handle, Native.WDA_EXCLUDEFROMCAPTURE); };
        Closing += (_, e) => { e.Cancel = true; Hide(); };
        _ = InitAsync();
    }

    async Task InitAsync()
    {
        var env = await CoreWebView2Environment.CreateAsync(null, System.IO.Path.Combine(Settings.DataDir, "webview"),
            new CoreWebView2EnvironmentOptions { AdditionalBrowserArguments = "--disable-features=msSmartScreenProtection --no-proxy-server" });
        await View.EnsureCoreWebView2Async(env);
        var core = View.CoreWebView2;
        var s = core.Settings;
        s.AreDevToolsEnabled = false; s.AreDefaultContextMenusEnabled = false; s.IsStatusBarEnabled = false;
        s.IsPasswordAutosaveEnabled = false; s.IsGeneralAutofillEnabled = false; s.AreHostObjectsAllowed = false;
        s.IsZoomControlEnabled = true; s.IsWebMessageEnabled = true; s.AreBrowserAcceleratorKeysEnabled = false;
        core.SetVirtualHostNameToFolderMapping(Host, System.IO.Path.Combine(AppContext.BaseDirectory, "web"), CoreWebView2HostResourceAccessKind.DenyCors);
        // MVP-044 egress block: anything that is not the local virtual host is refused before it leaves the process
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) =>
        {
            if (Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out var u) && u.Scheme == "https" && u.Host == Host) return;
            Interlocked.Increment(ref BlockedRequests);
            e.Response = core.Environment.CreateWebResourceResponse(null, 403, "Blocked", "");
        };
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith($"https://{Host}/", StringComparison.Ordinal)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        core.DownloadStarting += (_, e) => e.Cancel = true;
        core.WebMessageReceived += (_, e) => PageMessage?.Invoke(e.WebMessageAsJson);
        core.Navigate($"https://{Host}/desktop.html");
        ready.TrySetResult();
    }

    public void PostRaw(string json) => View.CoreWebView2?.PostWebMessageAsJson(json);
    public void Post(object message) => View.CoreWebView2?.PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(message));

    /// <summary>Next to the checked window, inside the work area of its monitor, not over its centre.</summary>
    /// <summary>Show and re-arrange: a WebView2 created while the window was hidden keeps stale bounds otherwise.</summary>
    public void ShowPanel()
    {
        Show();
        var w = Width; Width = w + 1; UpdateLayout(); Width = w; UpdateLayout();
    }

    public void PlaceNear(MonitorArea m)
    {
        // WPF coordinates (DIP) so the WebView2 host is laid out with the window; the scale is the target monitor's
        var dpi = Native.GetDpiForWindow(Handle) / 96.0; if (dpi <= 0) dpi = 1;
        Height = Math.Min(600, m.WorkHeight / dpi - 24);
        Left = (m.WorkX + m.WorkWidth) / dpi - Width - 72;
        Top = m.WorkY / dpi + (m.WorkHeight / dpi - Height) / 2;
    }
}

/// <summary>MVP-041 region mode: a dimmed layer on one monitor; drag a rectangle, Esc cancels.</summary>
public sealed class RegionWindow : Window
{
    readonly MonitorArea monitor;
    readonly Canvas canvas = new();
    readonly Rectangle box = new() { Stroke = new SolidColorBrush(Color.FromRgb(0x0A, 0x99, 0xFF)), StrokeThickness = 2, Fill = new SolidColorBrush(Color.FromArgb(0x22, 0x0A, 0x99, 0xFF)) };
    Point? start;
    readonly TaskCompletionSource<Native.RECT?> result = new();
    public Task<Native.RECT?> Result => result.Task;

    public RegionWindow(MonitorArea m)
    {
        monitor = m;
        WindowStyle = WindowStyle.None; AllowsTransparency = true; Topmost = true; ShowInTaskbar = false; Cursor = Cursors.Cross;
        Background = new SolidColorBrush(Color.FromArgb(0x55, 0, 0, 0));
        canvas.Children.Add(box); box.Visibility = Visibility.Collapsed; Content = canvas;
        SourceInitialized += (_, _) =>
        {
            var h = new WindowInteropHelper(this).Handle;
            Native.SetWindowDisplayAffinity(h, Native.WDA_EXCLUDEFROMCAPTURE);
            Native.SetWindowPos(h, Native.HWND_TOPMOST, m.X, m.Y, m.Width, m.Height, Native.SWP_SHOWWINDOW);
        };
        MouseLeftButtonDown += (_, e) => { start = e.GetPosition(canvas); box.Visibility = Visibility.Visible; CaptureMouse(); };
        MouseMove += (_, e) =>
        {
            if (start is not { } s) return;
            var p = e.GetPosition(canvas);
            Canvas.SetLeft(box, Math.Min(s.X, p.X)); Canvas.SetTop(box, Math.Min(s.Y, p.Y));
            box.Width = Math.Abs(p.X - s.X); box.Height = Math.Abs(p.Y - s.Y);
        };
        MouseLeftButtonUp += (_, e) =>
        {
            ReleaseMouseCapture();
            if (start is not { } s) return;
            var p = e.GetPosition(canvas);
            var dpi = VisualTreeHelper.GetDpi(this);
            var r = new Native.RECT
            {
                Left = (int)(Math.Min(s.X, p.X) * dpi.DpiScaleX), Top = (int)(Math.Min(s.Y, p.Y) * dpi.DpiScaleY),
                Right = (int)(Math.Max(s.X, p.X) * dpi.DpiScaleX), Bottom = (int)(Math.Max(s.Y, p.Y) * dpi.DpiScaleY),
            };
            result.TrySetResult(r.Width >= 24 && r.Height >= 16 ? r : null);
            Close();
        };
        KeyDown += (_, e) => { if (e.Key == Key.Escape) { result.TrySetResult(null); Close(); } };
        Closed += (_, _) => result.TrySetResult(null);
    }

    public MonitorArea Monitor => monitor;
}
