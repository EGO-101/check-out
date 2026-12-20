using System.Runtime.InteropServices;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;
using WinRT;
using System.Runtime.InteropServices.WindowsRuntime;

namespace Checkout.Core;

public enum CaptureError { None, Unsupported, TargetGone, TargetMinimized, TargetChanged, OwnWindow, Timeout, BlankOrProtected, Failed, Cancelled }

/// <summary>One captured frame, kept only in memory. Dispose clears the pixel buffer.</summary>
public sealed class CapturedFrame : IDisposable
{
    public required string CaptureId { get; init; }
    public required int Width { get; init; }
    public required int Height { get; init; }
    public required byte[] Png { get; set; }
    public required string SourceKind { get; init; }   // active_window | region | monitor
    public void Dispose() { Array.Clear(Png); Png = []; }
}

public sealed record CaptureOutcome(CaptureError Error, CapturedFrame? Frame, string Detail = "")
{
    public bool Ok => Error == CaptureError.None && Frame is not null;
}

/// <summary>Identity of the window the user wanted to scan, taken before the scan starts.</summary>
public sealed record WindowTarget(IntPtr Hwnd, uint ProcessId, string Title, string Class)
{
    public static WindowTarget Of(IntPtr hwnd) => new(hwnd, Native.ProcessOf(hwnd), Native.TitleOf(hwnd), Native.ClassOf(hwnd));
    /// <summary>Still the same live, visible, non-minimised window (same process).</summary>
    public CaptureError Check()
    {
        if (Hwnd == IntPtr.Zero || !Native.IsWindow(Hwnd) || !Native.IsWindowVisible(Hwnd)) return CaptureError.TargetGone;
        if (Native.IsIconic(Hwnd)) return CaptureError.TargetMinimized;
        if (Native.ProcessOf(Hwnd) != ProcessId) return CaptureError.TargetChanged;
        return CaptureError.None;
    }
}

/// <summary>
/// Windows Graphics Capture, one frame per scan (TECHNICAL-SPEC §6.3–6.4): window or monitor target through the
/// desktop interop, the first valid frame is copied to memory, the session and frame pool are closed at once.
/// A black/uniform frame (protected content, DRM, minimised compositor surface) is reported as BlankOrProtected,
/// never as a "safe" picture.
/// </summary>
public static class WgcCapture
{
    [ComImport, Guid("3628E81B-3CAC-4C60-B7F4-23CE0E0C3356"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IGraphicsCaptureItemInterop
    {
        IntPtr CreateForWindow([In] IntPtr window, [In] ref Guid iid);
        IntPtr CreateForMonitor([In] IntPtr monitor, [In] ref Guid iid);
    }

    static readonly Guid ItemIid = new("79C3F95B-31F7-4EC2-A464-632EF5D30760");
    static readonly Guid DxgiDeviceIid = new("54EC77FA-1377-44E6-8C32-88FD5F44C84C");

    [DllImport("d3d11.dll", EntryPoint = "D3D11CreateDevice")]
    static extern int D3D11CreateDevice(IntPtr adapter, int driverType, IntPtr software, uint flags, IntPtr levels, uint numLevels, uint sdk, out IntPtr device, out int level, out IntPtr context);
    [DllImport("d3d11.dll", EntryPoint = "CreateDirect3D11DeviceFromDXGIDevice")]
    static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgiDevice, out IntPtr graphicsDevice);

    public static bool Supported { get { try { return GraphicsCaptureSession.IsSupported(); } catch { return false; } } }

    static IDirect3DDevice CreateDevice()
    {
        // hardware first, WARP (software) when there is no usable GPU (VMs, remote sessions)
        foreach (var driver in new[] { 1, 5 })
        {
            if (D3D11CreateDevice(IntPtr.Zero, driver, IntPtr.Zero, 0x20 /*BGRA*/, IntPtr.Zero, 0, 7, out var dev, out _, out var ctx) < 0) continue;
            try
            {
                Marshal.QueryInterface(dev, in DxgiDeviceIid, out var dxgi);
                try
                {
                    Marshal.ThrowExceptionForHR(CreateDirect3D11DeviceFromDXGIDevice(dxgi, out var inspectable));
                    try { return MarshalInterface<IDirect3DDevice>.FromAbi(inspectable); } finally { Marshal.Release(inspectable); }
                }
                finally { Marshal.Release(dxgi); }
            }
            finally { Marshal.Release(dev); if (ctx != IntPtr.Zero) Marshal.Release(ctx); }
        }
        throw new InvalidOperationException("d3d11_unavailable");
    }

    static GraphicsCaptureItem ItemForWindow(IntPtr hwnd)
    {
        var interop = GraphicsCaptureItem.As<IGraphicsCaptureItemInterop>();
        var iid = ItemIid;
        var ptr = interop.CreateForWindow(hwnd, ref iid);
        try { return GraphicsCaptureItem.FromAbi(ptr); } finally { Marshal.Release(ptr); }
    }

    static GraphicsCaptureItem ItemForMonitor(IntPtr monitor)
    {
        var interop = GraphicsCaptureItem.As<IGraphicsCaptureItemInterop>();
        var iid = ItemIid;
        var ptr = interop.CreateForMonitor(monitor, ref iid);
        try { return GraphicsCaptureItem.FromAbi(ptr); } finally { Marshal.Release(ptr); }
    }

    /// <summary>Capture one frame of a window. ownProcess: our own windows are never a target.</summary>
    public static Task<CaptureOutcome> WindowAsync(WindowTarget target, uint ownProcess, TimeSpan timeout, CancellationToken ct = default)
    {
        var pre = target.Check();
        if (pre != CaptureError.None) return Task.FromResult(new CaptureOutcome(pre, null));
        if (target.ProcessId == ownProcess) return Task.FromResult(new CaptureOutcome(CaptureError.OwnWindow, null));
        return RunAsync(() => ItemForWindow(target.Hwnd), "active_window", null, timeout, ct, target);
    }

    /// <summary>Capture one frame of a monitor and keep only the selected region (physical pixels, monitor-relative).</summary>
    public static Task<CaptureOutcome> RegionAsync(IntPtr monitor, Native.RECT? region, TimeSpan timeout, CancellationToken ct = default)
        => RunAsync(() => ItemForMonitor(monitor), region is null ? "monitor" : "region", region, timeout, ct, null);

    static async Task<CaptureOutcome> RunAsync(Func<GraphicsCaptureItem> make, string kind, Native.RECT? crop, TimeSpan timeout, CancellationToken ct, WindowTarget? target)
    {
        if (!Supported) return new(CaptureError.Unsupported, null);
        IDirect3DDevice? device = null; Direct3D11CaptureFramePool? pool = null; GraphicsCaptureSession? session = null;
        try
        {
            var item = make();
            device = CreateDevice();
            pool = Direct3D11CaptureFramePool.CreateFreeThreaded(device, DirectXPixelFormat.B8G8R8A8UIntNormalized, 1, item.Size);
            var tcs = new TaskCompletionSource<SoftwareBitmap>(TaskCreationOptions.RunContinuationsAsynchronously);
            pool.FrameArrived += async (p, _) =>
            {
                try
                {
                    using var frame = p.TryGetNextFrame();
                    if (frame is null || tcs.Task.IsCompleted) return;
                    var bmp = await SoftwareBitmap.CreateCopyFromSurfaceAsync(frame.Surface, BitmapAlphaMode.Premultiplied);
                    tcs.TrySetResult(bmp);
                }
                catch (Exception e) { tcs.TrySetException(e); }
            };
            item.Closed += (_, _) => tcs.TrySetException(new ObjectDisposedException("target_closed"));
            session = pool.CreateCaptureSession(item);
            session.IsCursorCaptureEnabled = false;
            session.StartCapture();
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(timeout);
            SoftwareBitmap bitmap;
            try { bitmap = await tcs.Task.WaitAsync(cts.Token); }
            catch (OperationCanceledException) { return new(ct.IsCancellationRequested ? CaptureError.Cancelled : CaptureError.Timeout, null); }
            catch (ObjectDisposedException) { return new(CaptureError.TargetGone, null); }
            // close the session as soon as one frame is in memory
            session.Dispose(); session = null; pool.Dispose(); pool = null;
            if (target is not null)
            {
                var post = target.Check();
                if (post != CaptureError.None) { bitmap.Dispose(); return new(post, null); }
            }
            using (bitmap)
            {
                var w = bitmap.PixelWidth; var h = bitmap.PixelHeight;
                var buf = new byte[w * h * 4];
                bitmap.CopyToBuffer(buf.AsBuffer());
                if (crop is { } c) (buf, w, h) = Crop(buf, w, h, c);
                if (FrameCheck.IsBlank(buf, w, h)) { Array.Clear(buf); return new(CaptureError.BlankOrProtected, null); }
                var png = await EncodePngAsync(buf, w, h);
                Array.Clear(buf);
                return new(CaptureError.None, new CapturedFrame { CaptureId = Guid.NewGuid().ToString("N"), Width = w, Height = h, Png = png, SourceKind = kind });
            }
        }
        catch (Exception e) when (e is not OutOfMemoryException)
        {
            return new(CaptureError.Failed, null, e.GetType().Name);
        }
        finally { session?.Dispose(); pool?.Dispose(); device?.Dispose(); }
    }

    static (byte[] buf, int w, int h) Crop(byte[] src, int w, int h, Native.RECT r)
    {
        int x = Math.Clamp(r.Left, 0, w), y = Math.Clamp(r.Top, 0, h);
        int cw = Math.Clamp(r.Right, x, w) - x, ch = Math.Clamp(r.Bottom, y, h) - y;
        var dst = new byte[cw * ch * 4];
        for (var row = 0; row < ch; row++) System.Buffer.BlockCopy(src, ((y + row) * w + x) * 4, dst, row * cw * 4, cw * 4);
        Array.Clear(src);
        return (dst, cw, ch);
    }

    static async Task<byte[]> EncodePngAsync(byte[] bgra, int w, int h)
    {
        using var stream = new InMemoryRandomAccessStream();
        var enc = await BitmapEncoder.CreateAsync(BitmapEncoder.PngEncoderId, stream);
        enc.SetPixelData(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Ignore, (uint)w, (uint)h, 96, 96, bgra);
        await enc.FlushAsync();
        var bytes = new byte[stream.Size];
        stream.Seek(0);
        using var reader = new DataReader(stream.GetInputStreamAt(0));
        await reader.LoadAsync((uint)stream.Size);
        reader.ReadBytes(bytes);
        return bytes;
    }
}
