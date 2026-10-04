// ─── Shared helpers for calling the Python AI service (qwen2.5vl) ────────────
// Used by cbcServiceClient.js and prescriptionServiceClient.js.
//
// Why not fetch()? Node's built-in fetch gives up after 5 minutes without a
// response (UND_ERR_HEADERS_TIMEOUT). The vision model can be slower than that
// on a CPU, so we use the http module with our own, longer timeout.

const fs = require("fs");
const http = require("http");
const https = require("https");
const sharp = require("sharp");

const SERVICE_API_KEY = process.env.PRESCRIPTION_SERVICE_API_KEY || "";

const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 10 * 60 * 1000;

/**
 * Shrink + convert an image to JPEG. Fewer pixels = far fewer tokens for the
 * vision model = much faster. Falls back to the original file on error.
 */
// `imagePath` may be a file path or an in-memory Buffer (decrypted file).
const prepareImage = async (imagePath, maxSide = 1280) => {
  try {
    return await sharp(imagePath)
      .rotate() // respect phone EXIF orientation
      .resize({
        width: maxSide,
        height: maxSide,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch (err) {
    console.log("Image resize failed, sending original:", err.message);
    return Buffer.isBuffer(imagePath) ? imagePath : fs.readFileSync(imagePath);
  }
};

/** multipart/form-data POST of one image, with a long timeout. */
const postImageOnce = (url, buffer, fileName) =>
  new Promise((resolve, reject) => {
    const boundary = "----medidocker" + Date.now().toString(16);

    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
          `Content-Type: image/jpeg\r\n\r\n`
      ),
      buffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const headers = {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": body.length,
    };

    if (SERVICE_API_KEY) {
      headers["X-API-Key"] = SERVICE_API_KEY;
    }

    const client = url.startsWith("https") ? https : http;

    const req = client.request(url, { method: "POST", headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");

        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(
            new Error(`AI service error (${res.statusCode}): ${text}`)
          );
        }

        try {
          resolve(JSON.parse(text));
        } catch {
          reject(new Error("AI service returned invalid JSON"));
        }
      });
    });

    req.setTimeout(AI_TIMEOUT_MS, () => {
      req.destroy(
        Object.assign(
          new Error(
            `AI analysis took longer than ${Math.round(AI_TIMEOUT_MS / 60000)} minutes`
          ),
          { code: "AI_TIMEOUT" }
        )
      );
    });

    req.on("error", reject);
    req.write(body);
    req.end();
  });

/**
 * POST an image to the AI service. Retries ONCE only if the service isn't
 * running yet — never after a slow/timed-out request, because that would run
 * the heavy vision model again and freeze the computer.
 */
const postImage = async (url, buffer, fileName, label = "AI") => {
  const started = Date.now();

  try {
    const result = await postImageOnce(url, buffer, fileName);
    console.log(
      `${label} extracted in ${((Date.now() - started) / 1000).toFixed(1)}s`
    );
    return result;
  } catch (err) {
    if (err.code === "ECONNREFUSED") {
      console.log(`${label}: AI service not reachable, retrying once in 3s...`);
      await new Promise((r) => setTimeout(r, 3000));
      return postImageOnce(url, buffer, fileName);
    }
    throw err;
  }
};

/** Turn low-level errors into messages a user can act on. */
const friendlyAiError = (err) => {
  if (err?.code === "AI_TIMEOUT") {
    return "Analysis is taking too long. Make sure Ollama is running and try a clearer or smaller image.";
  }
  if (err?.code === "ECONNREFUSED") {
    return "AI service is not running. Start prescription-service on port 8000.";
  }
  return err?.message || "Analysis failed";
};

module.exports = {
  prepareImage,
  postImage,
  friendlyAiError,
};
