/* global Zotero, Services, ChromeUtils */

var AssetFeed = {
	id: null,
	version: null,
	rootURI: null,
	core: null,
	menuIDs: [],

	init({ id, version, rootURI }) {
		this.id = id;
		this.version = version;
		this.rootURI = rootURI;
		const scope = {};
		Services.scriptloader.loadSubScript(rootURI + "content/core.js", scope);
		this.core = scope.AssetFeedCore;
	},

	apiKey() {
		let key = (Zotero.Prefs.get("extensions.zotero.assetfeed.apiKey", true) || "").trim();
		if (!key) {
			try { key = (Services.env.get("ASSETFEED_API_KEY") || "").trim(); } catch (_) { /* no env */ }
		}
		return key;
	},

	async request(url, { headers, body }) {
		const xhr = await Zotero.HTTP.request("POST", url, { headers, body, responseType: "text", successCodes: false, timeout: 60000 });
		return { status: xhr.status, body: xhr.responseText };
	},

	addToWindow(window) {
		const doc = window.document;
		const menu = doc.getElementById("zotero-itemmenu");
		if (!menu || doc.getElementById("assetfeed-check-abstract")) return;
		const make = (id, label, kind) => {
			const item = doc.createXULElement("menuitem");
			item.id = id;
			item.setAttribute("label", label);
			item.addEventListener("command", () => this.run(window, kind));
			menu.appendChild(item);
			return item;
		};
		const abstractItem = make("assetfeed-check-abstract", "Check abstract for AI text", "abstract");
		const noteItem = make("assetfeed-check-note", "Check note for AI text", "note");
		menu.addEventListener("popupshowing", this.onPopup = () => {
			const items = window.ZoteroPane.getSelectedItems();
			const one = items.length === 1 ? items[0] : null;
			abstractItem.hidden = !(one && one.isRegularItem());
			noteItem.hidden = !(one && one.isNote());
		});
	},

	removeFromWindow(window) {
		const doc = window.document;
		doc.getElementById("zotero-itemmenu")?.removeEventListener("popupshowing", this.onPopup);
		doc.getElementById("assetfeed-check-abstract")?.remove();
		doc.getElementById("assetfeed-check-note")?.remove();
	},

	async run(window, kind) {
		const core = this.core;
		const title = core.M.TITLE;
		const alert = (message) => Services.prompt.alert(window, title, message);
		const item = window.ZoteroPane.getSelectedItems()[0];
		if (!item) return;
		const text = kind === "note" ? core.htmlToText(item.getNote()) : item.getField("abstractNote");
		const paras = core.paragraphs(text);
		if (!paras.length) return alert(core.M.NOTHING);
		const key = this.apiKey();
		if (!key) return alert(core.M.NO_KEY);

		const progress = new Zotero.ProgressWindow({ closeOnClick: false });
		progress.changeHeadline(title);
		progress.addDescription(core.M.CHECKING);
		progress.show();
		let outcome;
		try {
			outcome = await core.check(key, paras, (url, opts) => this.request(url, opts));
		} finally {
			progress.close();
		}
		alert(outcome.error || core.summary(outcome.result, paras));
	},
};

function install() {}
function uninstall() {}

async function startup({ id, version, rootURI }) {
	await Zotero.initializationPromise;
	AssetFeed.init({ id, version, rootURI });
	Zotero.PreferencePanes.register({
		pluginID: id,
		src: rootURI + "content/preferences.xhtml",
		label: "AssetFeed AI Detector",
	});
	for (const win of Zotero.getMainWindows()) AssetFeed.addToWindow(win);
}

function onMainWindowLoad({ window }) {
	AssetFeed.addToWindow(window);
}

function onMainWindowUnload({ window }) {
	AssetFeed.removeFromWindow(window);
}

function shutdown() {
	for (const win of Zotero.getMainWindows()) AssetFeed.removeFromWindow(win);
	AssetFeed.core = null;
}
