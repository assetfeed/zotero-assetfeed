# AssetFeed AI Detector for Zotero

Checks the abstract of an item or a note with the AssetFeed AI Detector and shows the AI-written share, the verdict and the flagged paragraphs in a dialog.

Requires Zotero 7.

## Use

1. Create an API key at [assetfeed.com/api-keys](https://assetfeed.com/api-keys?utm_source=zotero-assetfeed&utm_medium=readme).
2. In Zotero, open Settings, AssetFeed AI Detector, and paste the key. Instead of the setting, you can set the `ASSETFEED_API_KEY` environment variable before starting Zotero.
3. Right-click an item and choose **Check abstract for AI text**, or right-click a note and choose **Check note for AI text**.
4. A dialog shows the AI-written share, the verdict and the paragraphs the detector flagged as AI-written or unsure.

The detector reads English text only and needs at least 50 words. The result is a probabilistic estimate, not proof. Paragraphs are the blocks of text separated by blank lines.

## Network use and privacy

- The text you check is sent to `https://api.assetfeed.com/api/v1/ai-detector/checks`. Nothing is sent until you choose a menu item.
- An AssetFeed API key is required. It is stored unencrypted in your Zotero profile and sent as a bearer token with each check.
- Checks made with an API key are not stored and are not used for training, see the [inference data policy](https://assetfeed.com/inference-data-policy?utm_source=zotero-assetfeed&utm_medium=readme).
- Each check uses AssetFeed credits. A text that can't be scored, such as one that is too short or not in English, is not charged. The free plan includes 100 credits a month. Pricing: [assetfeed.com/pricing](https://assetfeed.com/pricing?utm_source=zotero-assetfeed&utm_medium=readme).
- To try the detector without a key, use the free check in the browser: [assetfeed.com/ai-content-detector](https://assetfeed.com/ai-content-detector?utm_source=zotero-assetfeed&utm_medium=readme).
- API details: [assetfeed.com/ai-content-detector/api](https://assetfeed.com/ai-content-detector/api?utm_source=zotero-assetfeed&utm_medium=readme). Privacy policy: [assetfeed.com/privacy-policy](https://assetfeed.com/privacy-policy?utm_source=zotero-assetfeed&utm_medium=readme).

## Install

Download `zotero-assetfeed-<version>.xpi` from the [latest release](https://github.com/assetfeed/zotero-assetfeed/releases/latest). In Zotero, open Tools, Plugins, choose the gear menu, then Install Plugin From File.

## Develop

No build step is needed for the code. `npm test` runs the tests with a mocked HTTP layer. `npm run build` packs the `.xpi` into `dist/` and rewrites `update.json` (needs the `zip` command).

## License

MIT. Made by [AssetFeed](https://assetfeed.com?utm_source=zotero-assetfeed&utm_medium=readme).
