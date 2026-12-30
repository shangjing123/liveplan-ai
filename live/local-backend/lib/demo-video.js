const fs = require("node:fs");

// Browsers request individual byte ranges when jumping to a chapter.
function sendDemoVideo(req, res, file) {
  fs.stat(file, (error, stat) => {
    if (error) return res.writeHead(404).end();
    const size = stat.size;
    const headers = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "no-cache" };
    let start = 0, end = size - 1;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (range) {
      if (range[1]) {
        start = Number(range[1]);
        if (range[2]) end = Math.min(end, Number(range[2]));
      } else {
        start = Math.max(0, size - Number(range[2]));
      }
      if (start > end) return res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
      headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    }
    headers["Content-Length"] = end - start + 1;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(file, { start, end });
    res.once("close", () => stream.destroy());
    stream.once("error", () => res.destroy()).pipe(res);
  });
}

module.exports = { sendDemoVideo };
