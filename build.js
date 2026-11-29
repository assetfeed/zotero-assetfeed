// Builds zotero-assetfeed-<version>.xpi and update.json. Needs the `zip` command.
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const manifest = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
const zotero = manifest.applications.zotero;
const out = path.resolve(process.argv[2] || `dist/zotero-assetfeed-${manifest.version}.xpi`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
execFileSync("zip", ["-X", "-D", "-r", out, "manifest.json", "bootstrap.js", "prefs.js", "content"], { stdio: "inherit" });

const hash = "sha256:" + crypto.createHash("sha256").update(fs.readFileSync(out)).digest("hex");
const link = `https://github.com/assetfeed/zotero-assetfeed/releases/download/v${manifest.version}/${path.basename(out)}`;
const update = {
	addons: {
		[zotero.id]: {
			updates: [{
				version: manifest.version,
				update_link: link,
				update_hash: hash,
				applications: { zotero: { strict_min_version: zotero.strict_min_version } },
			}],
		},
	},
};
fs.writeFileSync("update.json", JSON.stringify(update, null, "\t") + "\n");
console.log(out, hash);
