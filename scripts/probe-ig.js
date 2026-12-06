const code = process.argv[2] || "DghPRIck-d2";
const u = `https://www.instagram.com/p/${code}/`;
fetch(u, {
  headers: {
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "accept-language": "en-US,en;q=0.9",
  },
})
  .then(async (r) => {
    const t = await r.text();
    console.log("status", r.status, "len", t.length);
    for (const key of [
      "og:description",
      "og:image",
      "edge_media_to_caption",
      '"caption"',
      "display_url",
      "xdt_api__v1__media__shortcode__web_info",
      "not-logged-in",
    ]) {
      const i = t.indexOf(key);
      console.log("\n==", key, "idx", i);
      if (i >= 0) console.log(t.slice(Math.max(0, i - 150), i + 400).replace(/\s+/g, " "));
    }
  })
  .catch((e) => console.log("ERR", e.message));
