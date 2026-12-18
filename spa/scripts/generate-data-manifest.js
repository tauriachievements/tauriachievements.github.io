const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const spaRoot = path.join(__dirname, "..");
const srcDir = path.join(spaRoot, "src");
const generatedDataDir = path.join(srcDir, "assets", "data");
const outputPath = path.join(generatedDataDir, "data-manifest.json");
const DATA_FILE_PATTERN = /\.(json|txt)$/i;

function buildDataManifest() {
  const files = {};

  for (const publicPath of listDataFiles()) {
    const content = fs.readFileSync(path.join(srcDir, publicPath));
    files[publicPath] = crypto.createHash("sha256").update(content).digest("hex").slice(0, 12);
  }

  return { files: { ...files, ...folderVersions(generatedDataDir) } };
}

function folderVersions(dataDir) {
  if (!fs.existsSync(dataDir)) {
    return {};
  }

  return Object.fromEntries(fs.readdirSync(dataDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((folder) => {
      const hash = crypto.createHash("sha256");
      for (const fileName of fs.readdirSync(path.join(dataDir, folder)).sort()) {
        hash.update(fileName).update("\0").update(fs.readFileSync(path.join(dataDir, folder, fileName))).update("\0");
      }
      return [`assets/data/${folder}/`, hash.digest("hex").slice(0, 12)];
    }));
}

function listDataFiles() {
  const angularConfig = JSON.parse(fs.readFileSync(path.join(spaRoot, "angular.json"), "utf8"));
  const project = Object.values(angularConfig.projects)[0];
  const assetFiles = project.architect.build.options.assets
    .filter((asset) => typeof asset === "string")
    .map((asset) => path.relative(srcDir, path.join(spaRoot, asset)).split(path.sep).join("/"))
    .filter((publicPath) => fs.existsSync(path.join(srcDir, publicPath)))
    .flatMap((publicPath) => fs.statSync(path.join(srcDir, publicPath)).isDirectory()
      ? fs.readdirSync(path.join(srcDir, publicPath))
        .filter((fileName) => fs.statSync(path.join(srcDir, publicPath, fileName)).isFile())
        .map((fileName) => `${publicPath}/${fileName}`)
      : [publicPath])
    .filter((publicPath) => DATA_FILE_PATTERN.test(publicPath));
  const generatedFiles = fs.existsSync(generatedDataDir)
    ? fs.readdirSync(generatedDataDir)
      .filter((fileName) => DATA_FILE_PATTERN.test(fileName) && path.join(generatedDataDir, fileName) !== outputPath)
      .map((fileName) => `assets/data/${fileName}`)
    : [];

  return [...assetFiles, ...generatedFiles].sort();
}

function generateDataManifest() {
  const manifest = buildDataManifest();

  fs.mkdirSync(generatedDataDir, { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2));
  console.log(`Generated ${path.relative(process.cwd(), outputPath)} (${Object.keys(manifest.files).length} files)`);
}

module.exports = { buildDataManifest, folderVersions, generateDataManifest };
