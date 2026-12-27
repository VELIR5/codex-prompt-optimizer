using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using System.Globalization;

[assembly: AssemblyTitle("Prompt Lens")]
[assembly: AssemblyCompany("VELIR5")]
[assembly: AssemblyProduct("Prompt Lens")]

static class Launcher {
    [STAThread]
    static int Main(string[] args) {
        bool verify = args.Length == 1 && args[0] == "--verify";
        bool chinese = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";
        try {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            // Only the installer creates this marker. A copied portable ZIP keeps its own data.
            string mode = File.Exists(Path.Combine(root, "installed.marker")) ? "" : "-Portable";
            if (verify) mode = "-UiTest";
            var shell = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
            var script = Path.Combine(root, @"scripts\windows-companion.ps1");
            if (!File.Exists(script) || !File.Exists(Path.Combine(root, @"runtime\node.exe"))) {
                throw new Exception(chinese ? "文件缺失，请先完整解压安装包。" : "Missing files. Extract the complete package first.");
            }
            var start = new ProcessStartInfo(shell, "-NoProfile -STA -NonInteractive -ExecutionPolicy Bypass -File \"" + script + "\" " + mode);
            start.WorkingDirectory = root;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            using (var process = Process.Start(start)) {
                process.WaitForExit();
                if (process.ExitCode != 0) throw new Exception(chinese ?
                    "启动失败。请检查是否有其他实例、PowerShell 策略或文件夹写入限制。" :
                    "Startup failed. Check the tray for another instance, PowerShell policy and folder permissions.");
            }
            return 0;
        } catch (Exception error) {
            if (!verify) MessageBox.Show(error.Message, "Prompt Lens", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
