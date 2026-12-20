using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Checkout.Core;

/// <summary>A black or single-colour frame is not evidence of anything (protected window, DRM, minimised surface).</summary>
public static class FrameCheck
{
    /// <param name="bgra">B,G,R,A bytes, row-major</param>
    public static bool IsBlank(byte[] bgra, int w, int h)
    {
        if (w < 8 || h < 8 || bgra.Length < w * h * 4) return true;
        // sample a grid; blank = almost every sample near black, or all samples within a tiny range
        int n = 0, dark = 0, min = 255, max = 0;
        var step = Math.Max(1, (int)Math.Sqrt((double)w * h / 4096));
        // ignore the outer 2 % — the window border/rounded corners are drawn even for protected content
        int mx = Math.Max(4, w / 50), my = Math.Max(4, h / 50);
        for (var y = my; y < h - my; y += step)
            for (var x = mx; x < w - mx; x += step)
            {
                var i = (y * w + x) * 4;
                var l = (bgra[i] * 114 + bgra[i + 1] * 587 + bgra[i + 2] * 299) / 1000;
                n++; if (l < 12) dark++; if (l < min) min = l; if (l > max) max = l;
            }
        return dark >= n * 0.995 || max - min < 6;
    }
}

/// <summary>
/// Desktop egress policy (MVP-044): the only network traffic is the optional AI request, to the configured
/// CHECK-OUT origin, after consent, carrying masked text segments — never an image, never a full card number.
/// </summary>
public static partial class EgressPolicy
{
    public const int MaxAiBytes = 32 * 1024;
    static readonly string[] AllowedPaths = ["/api/ai/analyse", "/api/ai/status"];
    [GeneratedRegex(@"(?<!\d)\d(?:[ \-./]?\d){12,18}(?!\d)")] private static partial Regex Pan();
    [GeneratedRegex(@"[A-Za-z0-9+/]{400,}={0,2}")] private static partial Regex LongBase64();
    [GeneratedRegex(@"data:image/", RegexOptions.IgnoreCase)] private static partial Regex DataUri();

    /// <summary>https, or http only on loopback (local development server).</summary>
    public static bool OriginAllowed(string origin)
    {
        if (!Uri.TryCreate(origin, UriKind.Absolute, out var u) || u.AbsolutePath != "/" || !string.IsNullOrEmpty(u.Query) || !string.IsNullOrEmpty(u.UserInfo)) return false;
        return u.Scheme == "https" || (u.Scheme == "http" && u.IsLoopback);
    }

    public static bool UrlAllowed(string origin, string url)
    {
        if (!OriginAllowed(origin) || !Uri.TryCreate(url, UriKind.Absolute, out var u)) return false;
        var o = new Uri(origin);
        return u.Scheme == o.Scheme && u.Host == o.Host && u.Port == o.Port && AllowedPaths.Contains(u.AbsolutePath) && string.IsNullOrEmpty(u.Query);
    }

    /// <summary>Returns null when the AI body may leave the device, otherwise the reason.</summary>
    public static string? CheckAiBody(string json)
    {
        if (System.Text.Encoding.UTF8.GetByteCount(json) > MaxAiBytes) return "too_large";
        if (DataUri().IsMatch(json) || LongBase64().IsMatch(json)) return "image_data";
        JsonNode? root;
        try { root = JsonNode.Parse(json); } catch (JsonException) { return "not_json"; }
        if (root is not JsonObject o || o["consent"]?.GetValueKind() != JsonValueKind.True) return "no_consent";
        if (o.Count != 2 || o["request"] is not JsonObject req) return "shape";
        foreach (var k in req.Select(p => p.Key)) if (k is not ("schemaVersion" or "language" or "analysisKind" or "segments" or "knownSignals")) return "shape";
        if (req["segments"] is not JsonArray segs || segs.Count == 0 || segs.Count > 40) return "segments";
        foreach (var s in segs)
        {
            var text = s?["text"]?.GetValue<string>() ?? "";
            if (Pan().IsMatch(text)) return "card_number";
        }
        return null;
    }
}

/// <summary>Messages the local panel may send to the native shell. Anything else is dropped.</summary>
public static class BridgeSchema
{
    public static readonly string[] FromPage = ["ready", "result", "ai", "close", "error"];
    public const int MaxMessage = 64 * 1024;
    static readonly string[] Levels = ["low", "caution", "high", "unknown"];

    public sealed record Msg(string Type, string CaptureId, JsonObject Body);

    /// <summary>Validate a page→native message against the scan that is in progress.</summary>
    public static Msg? Parse(string json, string? currentCaptureId)
    {
        if (json.Length > MaxMessage) return null;
        JsonObject? o;
        try { o = JsonNode.Parse(json) as JsonObject; } catch (JsonException) { return null; }
        if (o is null || o["type"]?.GetValueKind() != JsonValueKind.String) return null;
        var type = o["type"]!.GetValue<string>();
        if (!FromPage.Contains(type)) return null;
        var id = o["captureId"]?.GetValueKind() == JsonValueKind.String ? o["captureId"]!.GetValue<string>() : "";
        // manual text (no image) gets its own one-off id; anything else must belong to the scan in progress
        var manualAi = type == "ai" && id.StartsWith("manual-", StringComparison.Ordinal) && id.Length <= 64;
        if (type is "result" or "ai" or "error" && !manualAi && (currentCaptureId is null || id != currentCaptureId)) return null;
        if (type == "ai" && o["body"] is not JsonObject) return null;
        if (type == "result")
        {
            var level = o["level"]?.GetValueKind() == JsonValueKind.String ? o["level"]!.GetValue<string>() : "";
            if (!Levels.Contains(level)) return null;
            if (o["stored"] is not JsonObject st || st["image"]?.GetValueKind() != JsonValueKind.False || st["text"]?.GetValueKind() != JsonValueKind.False) return null;
        }
        return new Msg(type, id, o);
    }
}

/// <summary>Global hotkey text such as "Ctrl+Alt+S" → RegisterHotKey modifiers and virtual key.</summary>
public sealed record HotkeySpec(uint Modifiers, uint Vk, string Text)
{
    public static HotkeySpec? Parse(string text)
    {
        uint mods = 0; uint vk = 0;
        foreach (var raw in text.Split('+', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            switch (raw.ToLowerInvariant())
            {
                case "ctrl" or "control": mods |= Native.MOD_CONTROL; break;
                case "alt": mods |= Native.MOD_ALT; break;
                case "shift": mods |= Native.MOD_SHIFT; break;
                case "win": mods |= Native.MOD_WIN; break;
                default:
                    if (vk != 0) return null;
                    var k = raw.ToUpperInvariant();
                    if (k.Length == 1 && (char.IsAsciiLetterUpper(k[0]) || char.IsAsciiDigit(k[0]))) vk = k[0];
                    else if (k.StartsWith('F') && int.TryParse(k[1..], out var f) && f is >= 1 and <= 12) vk = (uint)(0x6F + f);
                    else return null;
                    break;
            }
        }
        // a global hotkey needs at least two modifiers or Win, so it does not steal ordinary typing
        var count = System.Numerics.BitOperations.PopCount(mods & 0xF);
        if (vk == 0 || (count < 2 && (mods & Native.MOD_WIN) == 0)) return null;
        return new HotkeySpec(mods | Native.MOD_NOREPEAT, vk, text);
    }
}

/// <summary>Where the overlay goes: the saved monitor if it still exists, otherwise the edge of a visible one.</summary>
public static class OverlayPlacement
{
    public sealed record Saved(string MonitorId, double RelX, double RelY);

    /// <returns>top-left in physical pixels</returns>
    public static (int X, int Y, string MonitorId) Place(Saved? saved, IReadOnlyList<MonitorArea> monitors, int w, int h)
    {
        if (monitors.Count == 0) return (0, 0, "");
        var m = saved is null ? null : monitors.FirstOrDefault(x => x.Id == saved.MonitorId);
        if (m is null)
        {
            var p = monitors.FirstOrDefault(x => x.Primary) ?? monitors[0];
            // default: right edge, vertically centred, inside the work area (not under the taskbar)
            return (p.WorkX + p.WorkWidth - w - 12, p.WorkY + (p.WorkHeight - h) / 2, p.Id);
        }
        var x = m.WorkX + (int)Math.Round(saved!.RelX * Math.Max(0, m.WorkWidth - w));
        var y = m.WorkY + (int)Math.Round(saved.RelY * Math.Max(0, m.WorkHeight - h));
        return (Math.Clamp(x, m.WorkX, m.WorkX + Math.Max(0, m.WorkWidth - w)), Math.Clamp(y, m.WorkY, m.WorkY + Math.Max(0, m.WorkHeight - h)), m.Id);
    }

    /// <summary>Position stored relative to the monitor work area, so DPI/resolution changes keep it on the same edge.</summary>
    public static Saved Remember(int x, int y, int w, int h, IReadOnlyList<MonitorArea> monitors)
    {
        var cx = x + w / 2; var cy = y + h / 2;
        var m = monitors.FirstOrDefault(a => cx >= a.X && cx < a.X + a.Width && cy >= a.Y && cy < a.Y + a.Height) ?? monitors.First();
        double rx = m.WorkWidth > w ? (double)(x - m.WorkX) / (m.WorkWidth - w) : 0;
        double ry = m.WorkHeight > h ? (double)(y - m.WorkY) / (m.WorkHeight - h) : 0;
        return new Saved(m.Id, Math.Clamp(rx, 0, 1), Math.Clamp(ry, 0, 1));
    }
}

public enum ScanState { Idle, TargetSelected, Capturing, Ocr, LocalResult, AiPending, CombinedResult, Error, Cancelled }

/// <summary>Capture lifecycle (TECHNICAL-SPEC §6.4). The frame is disposed on every exit from a scan.</summary>
public sealed class ScanLifecycle
{
    public ScanState State { get; private set; } = ScanState.Idle;
    public CapturedFrame? Frame { get; private set; }
    public string? CaptureId => Frame?.CaptureId;
    public List<ScanState> History { get; } = [ScanState.Idle];

    static readonly Dictionary<ScanState, ScanState[]> Next = new()
    {
        [ScanState.Idle] = [ScanState.TargetSelected],
        [ScanState.TargetSelected] = [ScanState.Capturing, ScanState.Cancelled, ScanState.Error],
        [ScanState.Capturing] = [ScanState.Ocr, ScanState.Error, ScanState.Cancelled],
        [ScanState.Ocr] = [ScanState.LocalResult, ScanState.Error, ScanState.Cancelled],
        [ScanState.LocalResult] = [ScanState.AiPending, ScanState.Idle],
        [ScanState.AiPending] = [ScanState.CombinedResult, ScanState.LocalResult, ScanState.Cancelled],
        [ScanState.CombinedResult] = [ScanState.Idle],
        [ScanState.Error] = [ScanState.Idle],
        [ScanState.Cancelled] = [ScanState.Idle],
    };

    public bool Move(ScanState to)
    {
        if (!Next[State].Contains(to)) return false;
        State = to; History.Add(to);
        // the image is needed only for OCR: dispose it as soon as a local result exists, and on every abort
        if (to is ScanState.LocalResult or ScanState.Error or ScanState.Cancelled or ScanState.Idle) DisposeFrame();
        return true;
    }

    public void Attach(CapturedFrame f) { DisposeFrame(); Frame = f; }
    /// <summary>The id stays valid for the result/AI messages after the pixels are gone.</summary>
    public string? ActiveId { get; private set; }
    public void Begin() { ActiveId = null; }
    public void Bind(string id) => ActiveId = id;
    void DisposeFrame() { Frame?.Dispose(); Frame = null; }
    public void Reset() { DisposeFrame(); ActiveId = null; State = ScanState.Idle; History.Clear(); History.Add(ScanState.Idle); }
}
