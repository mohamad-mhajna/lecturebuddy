// Puts the LectureBuddy icon and name into LectureBuddy.exe (no Wine needed).
const fs = require("fs");
const path = require("path");
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;
  const ResEdit = await import("resedit");
  const PE = await import("pe-library");
  const R = ResEdit.default || ResEdit, P = PE.default || PE;
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const exe = P.NtExecutable.from(fs.readFileSync(exePath));
  const res = P.NtExecutableResource.from(exe);
  const ico = R.Data.IconFile.from(fs.readFileSync(path.join(__dirname, "icon.ico")));
  const groups = R.Resource.IconGroupEntry.fromEntries(res.entries);
  const id = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, ico.icons.map(i => i.data));
  const version = context.packager.appInfo.version;
  const [vi] = R.Resource.VersionInfo.fromEntries(res.entries);
  if (vi) {
    const v = version.split(".").map(Number);
    vi.setFileVersion(v[0] || 0, v[1] || 0, v[2] || 0, 0, 1033);
    vi.setProductVersion(v[0] || 0, v[1] || 0, v[2] || 0, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      ProductName: "LectureBuddy", FileDescription: "LectureBuddy", CompanyName: "Mohamad Mahajna",
      OriginalFilename: "LectureBuddy.exe", InternalName: "LectureBuddy", FileVersion: version, ProductVersion: version,
    });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log("  • LectureBuddy icon set on", path.basename(exePath));
};
