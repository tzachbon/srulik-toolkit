# Hold the launcher at stdin until it belongs to a job that disallows breakaway.
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class ViewJob {
    [DllImport("kernel32.dll")] public static extern IntPtr CreateJobObjectW(IntPtr a, IntPtr n);
    [DllImport("kernel32.dll")] public static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] public static extern bool TerminateJobObject(IntPtr job, uint code);
}
"@
$job = [ViewJob]::CreateJobObjectW(0, 0)
$start = New-Object Diagnostics.ProcessStartInfo $env:TEST_NODE, '-'
$start.UseShellExecute = $false
$start.RedirectStandardInput = $true
$launcher = [Diagnostics.Process]::Start($start)
try {
    if (![ViewJob]::AssignProcessToJobObject($job, $launcher.Handle)) { throw 'job assignment failed' }
    $launcher.StandardInput.WriteLine('process.argv = JSON.parse(process.env.TEST_ARGV); require(process.argv[1])')
    $launcher.StandardInput.Close()
    if (!$launcher.WaitForExit(15000) -or $launcher.ExitCode -ne 0) { throw 'launcher failed' }
} finally {
    $launcher.StandardInput.Close()
    if (![ViewJob]::TerminateJobObject($job, 1)) { throw 'job termination failed' }
}
