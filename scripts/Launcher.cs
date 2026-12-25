using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
#if SETUP
using System.IO.Compression;
using System.Reflection;
#endif

static class Launcher {
    [STAThread]
    static int Main(string[] args) {
        try {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            string mode = "-Portable";
#if SETUP
            bool verify = args.Length == 2 && args[0] == "--verify";
            if (!verify && MessageBox.Show(
                "Install Prompt Lens for this user? This creates a desktop shortcut and starts Prompt Lens at sign-in.",
                "Prompt Lens", MessageBoxButtons.OKCancel) != DialogResult.OK) return 0;
            root = verify ? Path.GetFullPath(args[1]) :
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                             "Programs", "PromptLens", "app");
            if (verify && Directory.Exists(root)) throw new IOException("Verification needs a new folder.");
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) {
                foreach (var entry in zip.Entries) {
                    if (entry.Name.Length == 0) continue;
                    var file = Path.GetFullPath(Path.Combine(root, entry.FullName));
                    if (!file.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                        throw new IOException("Invalid package path.");
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    entry.ExtractToFile(file, true);
                }
            }
            if (verify) return 0;
            mode = "-Install";
#else
            if (args.Length == 1 && args[0] == "--verify") mode = "-UiTest";
#endif
            var shell = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
            var script = Path.Combine(root, @"scripts\windows-companion.ps1");
            var start = new ProcessStartInfo(shell, "-NoProfile -STA -ExecutionPolicy Bypass -File \"" + script + "\" " + mode);
            start.WorkingDirectory = root;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            using (var process = Process.Start(start)) {
                process.WaitForExit();
                if (process.ExitCode != 0) throw new Exception("Startup failed. Check the tray for another instance and close it before retrying.");
            }
#if SETUP
            MessageBox.Show("Ready. Focus the Codex message box to see the sparkle.", "Prompt Lens");
#endif
            return 0;
        } catch (Exception error) {
            if (args.Length == 0) MessageBox.Show(error.Message, "Prompt Lens", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
