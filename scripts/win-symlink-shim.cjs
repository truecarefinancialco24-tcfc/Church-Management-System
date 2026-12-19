// Clean Windows-only build shim: allows OpenNext directory symlinks via NTFS junctions
// (no-op on Linux/macOS CI).
const fs = require("node:fs");
const path = require("node:path");

if (process.platform === "win32") {
  const origSymlinkSync = fs.symlinkSync;
  fs.symlinkSync = function patchedSymlinkSync(target, dest, type) {
    try {
      return origSymlinkSync.call(fs, target, dest, type);
    } catch (err) {
      if (err && err.code === "EPERM") {
        const resolvedTarget = path.isAbsolute(String(target))
          ? String(target)
          : path.resolve(path.dirname(String(dest)), String(target));
        try {
          const stat = fs.statSync(resolvedTarget);
          if (stat.isDirectory()) {
            return origSymlinkSync.call(fs, resolvedTarget, dest, "junction");
          }
          fs.copyFileSync(resolvedTarget, dest);
          return;
        } catch {
          // fall through to original error
        }
      }
      throw err;
    }
  };
}
