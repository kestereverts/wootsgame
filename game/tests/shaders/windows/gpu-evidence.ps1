# Which adapters do the processes started from -Root actually use?
# Prints one JSON object: the DXGI adapters with their LUIDs and, per adapter, the GPU memory
# committed by those processes. A preference hint is not evidence; committed memory is.
param(
  [Parameter(Mandatory = $true)][string]$Root
)
$ErrorActionPreference = 'Stop'

if (-not ('WootDxgi' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct WootAdapterDesc1 {
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Description;
  public uint VendorId; public uint DeviceId; public uint SubSysId; public uint Revision;
  public UIntPtr DedicatedVideoMemory; public UIntPtr DedicatedSystemMemory; public UIntPtr SharedSystemMemory;
  public uint LuidLow; public int LuidHigh; public uint Flags;
}

[ComImport, Guid("29038f61-3839-4626-91fd-086879011a05"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface WootAdapter1 {
  void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
  void EnumOutputs(); void GetDesc(); void CheckInterfaceSupport();
  [PreserveSig] int GetDesc1(out WootAdapterDesc1 desc);
}

[ComImport, Guid("770aae78-f26f-4dba-a829-253c83d1b387"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface WootFactory1 {
  void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
  void EnumAdapters(); void MakeWindowAssociation(); void GetWindowAssociation(); void CreateSwapChain(); void CreateSoftwareAdapter();
  [PreserveSig] int EnumAdapters1(uint index, out WootAdapter1 adapter);
  [PreserveSig] bool IsCurrent();
}

public static class WootDxgi {
  [DllImport("dxgi.dll")] static extern int CreateDXGIFactory1(ref Guid riid, out WootFactory1 factory);
  public static List<WootAdapterDesc1> Adapters() {
    var guid = new Guid("770aae78-f26f-4dba-a829-253c83d1b387");
    WootFactory1 factory;
    Marshal.ThrowExceptionForHR(CreateDXGIFactory1(ref guid, out factory));
    var result = new List<WootAdapterDesc1>();
    for (uint i = 0; ; i++) {
      WootAdapter1 adapter;
      if (factory.EnumAdapters1(i, out adapter) != 0) break;
      WootAdapterDesc1 desc;
      Marshal.ThrowExceptionForHR(adapter.GetDesc1(out desc));
      result.Add(desc);
    }
    return result;
  }
}
'@
}

function Luid($high, $low) { '0x{0:X8}_0x{1:X8}' -f [uint32]$high, [uint32]$low }

$adapters = @{}
foreach ($a in [WootDxgi]::Adapters()) {
  $adapters[(Luid $a.LuidHigh $a.LuidLow)] = [ordered]@{
    description = $a.Description
    vendorId = ('0x{0:X4}' -f $a.VendorId)
    deviceId = ('0x{0:X4}' -f $a.DeviceId)
    software = (($a.Flags -band 2) -ne 0)
    dedicatedMiB = [math]::Round([double]$a.DedicatedVideoMemory.ToUInt64() / 1MB)
  }
}

$full = [System.IO.Path]::GetFullPath($Root)
$pids = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($full, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { $_.Id })
$usage = @{}
if ($pids.Count) {
  $counters = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory
  foreach ($c in $counters) {
    if ($c.Name -notmatch '^pid_(\d+)_luid_(0x[0-9A-Fa-f]{8})_(0x[0-9A-Fa-f]{8})_phys_\d+$') { continue }
    if (-not ($pids -contains [int]$Matches[1])) { continue }
    $key = ('{0}_{1}' -f $Matches[2], $Matches[3]).ToUpper().Replace('0X', '0x')
    if (-not $usage.ContainsKey($key)) { $usage[$key] = [ordered]@{ committedMiB = 0.0; dedicatedMiB = 0.0; sharedMiB = 0.0; processes = 0 } }
    $usage[$key].committedMiB += [math]::Round($c.TotalCommitted / 1MB, 1)
    $usage[$key].dedicatedMiB += [math]::Round($c.DedicatedUsage / 1MB, 1)
    $usage[$key].sharedMiB += [math]::Round($c.SharedUsage / 1MB, 1)
    if ($c.TotalCommitted -gt 0) { $usage[$key].processes += 1 }
  }
}

[ordered]@{
  time = (Get-Date).ToString('o')
  processes = $pids.Count
  adapters = $adapters
  usage = $usage
} | ConvertTo-Json -Depth 5 -Compress
