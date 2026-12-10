const { register } = require("node:module");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const APP_DIR = path.join(__dirname, "..", "src", "app");

let hooksRegistered = false;

function importAppModule(appPath) {
  if (!hooksRegistered) {
    register("./app-typescript-hooks.mjs", pathToFileURL(__filename));
    hooksRegistered = true;
  }
  return import(pathToFileURL(path.join(APP_DIR, appPath)).href);
}

module.exports = { importAppModule };
