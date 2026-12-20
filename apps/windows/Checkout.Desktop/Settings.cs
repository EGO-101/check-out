using System.Globalization;
using System.IO;
using System.Text.Json;
using Checkout.Core;

namespace Checkout.Desktop;

/// <summary>
/// User settings only (no scan data, no text, no images). Portable mode keeps them next to the exe
/// (a "portable.flag" file), otherwise in %LOCALAPPDATA%\CHECK-OUT.
/// </summary>
public sealed class Settings
{
    public string Lang { get; set; } = DefaultLang();
    public string Theme { get; set; } = "dark";
    public string Palette { get; set; } = "cyber";
    public string ScanHotkey { get; set; } = "Ctrl+Alt+S";
    public string PanelHotkey { get; set; } = "Ctrl+Alt+A";
    public string RegionHotkey { get; set; } = "Ctrl+Alt+R";
    /// <summary>AI is opt-in: null means every check stays on this computer.</summary>
    public string? AiOrigin { get; set; }
    public OverlayPlacement.Saved? Overlay { get; set; }
    public bool OverlayVisible { get; set; } = true;

    public const string DefaultAiOrigin = "https://check-out-jbv6.onrender.com/";
    static readonly JsonSerializerOptions Json = new() { WriteIndented = true };

    /// <summary>Self-test and installer checks use a throw-away folder.</summary>
    public static string? Override;
    public static string DataDir
    {
        get
        {
            if (Override is not null) return Override;
            var env = Environment.GetEnvironmentVariable("CHECKOUT_DESKTOP_DATA");
            if (!string.IsNullOrWhiteSpace(env)) return env;
            var exeDir = AppContext.BaseDirectory;
            if (File.Exists(Path.Combine(exeDir, "portable.flag"))) return Path.Combine(exeDir, "data");
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CHECK-OUT");
        }
    }
    static string FilePath => Path.Combine(DataDir, "settings.json");

    static string DefaultLang() => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName switch { "ru" => "ru", "en" => "en", _ => "uz" };

    public static Settings Load()
    {
        try
        {
            var s = JsonSerializer.Deserialize<Settings>(File.ReadAllText(FilePath)) ?? new Settings();
            if (s.AiOrigin is not null && !EgressPolicy.OriginAllowed(s.AiOrigin)) s.AiOrigin = null;
            if (s.Lang is not ("uz" or "ru" or "en")) s.Lang = "uz";
            return s;
        }
        catch { return new Settings(); }
    }

    public void Save()
    {
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(FilePath, JsonSerializer.Serialize(this, Json));
    }
}
