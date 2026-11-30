/* Request, response parsing and result text for the AssetFeed AI Detector.
 * No Zotero globals here, so the tests run under plain Node. */

var AssetFeedCore = (function () {
	const ENDPOINT = "https://api.assetfeed.com/api/v1/ai-detector/checks";

	const M = {
		NO_KEY: "Add your AssetFeed API key in Zotero Settings > AssetFeed AI Detector, or set the ASSETFEED_API_KEY environment variable.",
		NOTHING: "There is no text to check.",
		CHECKING: "Checking for AI writing...",
		UNREACHABLE: "Could not reach the AI detector. Check your connection and try again.",
		FAILED: "The AI check failed. Try again later.",
		TOO_SHORT: "The text is too short. The detector needs at least 50 words.",
		UNSUPPORTED_LANGUAGE: "The detector supports English text only.",
		CANNOT_SCORE: "The detector could not score this text.",
		TITLE: "AI writing check",
		SHARE: "AI-written share",
		VERDICT: "Verdict",
		WORDS: "Words checked",
		FLAGGED: "Flagged paragraphs",
		NONE_FLAGGED: "No paragraphs were flagged.",
		DISCLAIMER: "This is a probabilistic estimate, not proof.",
	};
	const HTTP_ERRORS = {
		401: "The AI check needs a valid AssetFeed API key.",
		402: "Not enough credits for this check. See assetfeed.com/pricing.",
		429: "Too many checks at once. Try again in a minute.",
		503: "The detector is busy. Try again in a minute.",
	};
	const VERDICTS = { AI: "Likely AI-written", HUMAN: "Likely human-written", UNSURE: "Unsure" };
	const RANK = { HUMAN: 0, UNSURE: 1, AI: 2 };

	const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

	// Zotero notes are HTML; block ends become line breaks, then tags are dropped.
	function htmlToText(html) {
		return String(html || "")
			.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
			.replace(/<br\s*\/?>|<\/(p|div|h[1-6]|li|blockquote|pre|tr)>/gi, "\n")
			.replace(/<[^>]*>/g, "")
			.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
				if (e[0] === "#") {
					const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
					try { return String.fromCodePoint(code); } catch (_) { return m; }
				}
				return ENTITIES[e.toLowerCase()] ?? m;
			});
	}

	// Blank-line separated blocks, whitespace collapsed. The detector reads one paragraph per line.
	function paragraphs(text) {
		const out = [];
		let cur = null;
		for (const line of String(text || "").split(/\r\n|\r|\n/)) {
			if (!line.trim()) { cur = null; continue; }
			if (!cur) { cur = []; out.push(cur); }
			cur.push(line.trim());
		}
		return out.map((parts) => parts.join(" ").replace(/\s+/g, " "));
	}

	const verdictOf = (v) => (typeof v === "string" && RANK[v.toUpperCase()] !== undefined ? v.toUpperCase() : null);
	const numberOf = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
	const clamp = (v) => Math.min(1, Math.max(0, v));

	// Returns {result} or {error} for an HTTP status and response body text.
	function parse(status, body) {
		if (status >= 400) return { error: HTTP_ERRORS[status] || M.FAILED };
		let data = null;
		try { data = JSON.parse(body).data; } catch (_) { /* falls through to FAILED */ }
		if (!data || typeof data !== "object" || typeof data.status !== "string") return { error: M.FAILED };
		if (data.status === "too_short") return { error: M.TOO_SHORT };
		if (data.status === "unsupported_language") return { error: M.UNSUPPORTED_LANGUAGE };
		if (data.status !== "ok") return { error: M.CANNOT_SCORE };

		const segments = [];
		for (const w of Array.isArray(data.windows) ? data.windows : []) {
			const verdict = w && typeof w === "object" ? verdictOf(w.verdict) : null;
			if (!verdict) continue;
			const score = numberOf(w.score);
			segments.push({
				paragraphs: (Array.isArray(w.paragraphs) ? w.paragraphs : []).filter(Number.isInteger),
				score: score === null ? null : clamp(score),
				verdict,
			});
		}
		return {
			result: {
				verdict: verdictOf(data.verdict),
				aiFraction: clamp(numberOf(data.ai_fraction) || 0),
				words: Math.max(0, Math.trunc(numberOf(data.words) || 0)),
				segments,
			},
		};
	}

	// [paragraph index, strongest AI or unsure segment] pairs in document order.
	function flagged(segments) {
		const best = new Map();
		for (const s of segments) {
			if (s.verdict === "HUMAN") continue;
			for (const i of s.paragraphs) {
				if (!best.has(i) || RANK[s.verdict] > RANK[best.get(i).verdict]) best.set(i, s);
			}
		}
		return [...best.entries()].sort((a, b) => a[0] - b[0]);
	}

	function describe(segment) {
		const label = VERDICTS[segment.verdict];
		return segment.score === null ? label : `${label}. AI score ${Math.round(segment.score * 100)}%`;
	}

	function snippet(text) {
		return text.length > 80 ? text.slice(0, 77) + "..." : text;
	}

	// Message text for the result dialog.
	function summary(result, paras) {
		const lines = [
			`${M.SHARE}: ${Math.round(result.aiFraction * 100)}%`,
			`${M.VERDICT}: ${VERDICTS[result.verdict || "UNSURE"]}`,
			`${M.WORDS}: ${result.words}`,
			"",
			M.FLAGGED,
		];
		let shown = 0;
		for (const [index, segment] of flagged(result.segments)) {
			if (index >= 0 && index < paras.length) {
				shown++;
				lines.push(`Paragraph ${index + 1} (${snippet(paras[index])}): ${describe(segment)}.`);
			}
		}
		if (!shown) lines.push(M.NONE_FLAGGED);
		lines.push("", M.DISCLAIMER);
		return lines.join("\n");
	}

	/* Sends the paragraphs to the detector.
	 * `request(url, {headers, body})` resolves to {status, body}; it is Zotero.HTTP in the add-on
	 * and a mock in the tests. Resolves to {result} or {error}. */
	async function check(apiKey, paras, request) {
		if (!paras.length) return { error: M.NOTHING };
		let response;
		try {
			response = await request(ENDPOINT, {
				headers: {
					Authorization: "Bearer " + apiKey,
					"Content-Type": "application/json",
					Accept: "application/json",
				},
				body: JSON.stringify({ text: paras.join("\n") }),
			});
		} catch (_) {
			return { error: M.UNREACHABLE };
		}
		return parse(response.status, response.body);
	}

	return { ENDPOINT, M, HTTP_ERRORS, htmlToText, paragraphs, parse, flagged, describe, summary, check };
})();

if (typeof module !== "undefined") module.exports = AssetFeedCore;
