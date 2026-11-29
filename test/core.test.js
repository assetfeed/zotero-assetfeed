const test = require("node:test");
const assert = require("node:assert");
const core = require("../content/core.js");

const ok = (data) => JSON.stringify({ data: { status: "ok", ...data } });

test("htmlToText turns blocks into lines and decodes entities", () => {
	const text = core.htmlToText("<h1>Title</h1><p>One &amp; two&nbsp;three</p><p>Four<br/>five &#233; &#x41;</p><script>x()</script>");
	assert.strictEqual(text, "Title\nOne & two three\nFour\nfive é A\n");
});

test("paragraphs splits on blank lines and collapses whitespace", () => {
	assert.deepStrictEqual(core.paragraphs("a  b\nc\n\n\n d \r\n"), ["a b c", "d"]);
	assert.deepStrictEqual(core.paragraphs("  \n"), []);
	assert.deepStrictEqual(core.paragraphs(null), []);
});

test("parse maps an ok response", () => {
	const { result } = core.parse(200, ok({
		verdict: "ai", ai_fraction: 0.62, words: 120,
		windows: [
			{ paragraphs: [0], score: 0.4, verdict: "UNSURE" },
			{ paragraphs: [0, 1], score: 0.93, verdict: "AI" },
			{ paragraphs: [2], score: 0.05, verdict: "HUMAN" },
			{ paragraphs: [3], score: 2, verdict: "weird" },
		],
	}));
	assert.strictEqual(result.verdict, "AI");
	assert.strictEqual(result.aiFraction, 0.62);
	assert.strictEqual(result.words, 120);
	assert.strictEqual(result.segments.length, 3);
	assert.deepStrictEqual(core.flagged(result.segments).map(([i, s]) => [i, s.verdict]), [[0, "AI"], [1, "AI"]]);
});

test("parse maps error statuses and unscored results", () => {
	assert.strictEqual(core.parse(401, "").error, core.HTTP_ERRORS[401]);
	assert.strictEqual(core.parse(402, "").error, core.HTTP_ERRORS[402]);
	assert.strictEqual(core.parse(429, "").error, core.HTTP_ERRORS[429]);
	assert.strictEqual(core.parse(500, "").error, core.M.FAILED);
	assert.strictEqual(core.parse(200, "not json").error, core.M.FAILED);
	assert.strictEqual(core.parse(200, JSON.stringify({ data: { status: "too_short" } })).error, core.M.TOO_SHORT);
	assert.strictEqual(core.parse(200, JSON.stringify({ data: { status: "unsupported_language" } })).error, core.M.UNSUPPORTED_LANGUAGE);
	assert.strictEqual(core.parse(200, JSON.stringify({ data: { status: "other" } })).error, core.M.CANNOT_SCORE);
});

test("check sends the paragraphs with a bearer key", async () => {
	let seen;
	const request = async (url, opts) => {
		seen = { url, ...opts };
		return { status: 200, body: ok({ verdict: "HUMAN", ai_fraction: 0.02, words: 80, windows: [] }) };
	};
	const out = await core.check("k123", ["first", "second"], request);
	assert.strictEqual(seen.url, "https://api.assetfeed.com/api/v1/ai-detector/checks");
	assert.strictEqual(seen.headers.Authorization, "Bearer k123");
	assert.deepStrictEqual(JSON.parse(seen.body), { text: "first\nsecond" });
	assert.strictEqual(out.result.verdict, "HUMAN");
});

test("check reports network failures and empty input", async () => {
	const out = await core.check("k", ["a"], async () => { throw new Error("down"); });
	assert.strictEqual(out.error, core.M.UNREACHABLE);
	assert.strictEqual((await core.check("k", [], async () => { throw new Error("unused"); })).error, core.M.NOTHING);
});

test("summary lists flagged paragraphs and the disclaimer", () => {
	const paras = ["short one", "x".repeat(100)];
	const { result } = core.parse(200, ok({
		verdict: "AI", ai_fraction: 0.5, words: 90,
		windows: [{ paragraphs: [1], score: 0.91, verdict: "AI" }],
	}));
	const text = core.summary(result, paras);
	assert.match(text, /AI-written share: 50%/);
	assert.match(text, /Verdict: Likely AI-written/);
	assert.match(text, /Paragraph 2 \(x{77}\.\.\.\): Likely AI-written\. AI score 91%\./);
	assert.match(text, /probabilistic estimate, not proof\.$/);
	const none = core.summary({ ...result, segments: [] }, paras);
	assert.match(none, /No paragraphs were flagged\./);
});
