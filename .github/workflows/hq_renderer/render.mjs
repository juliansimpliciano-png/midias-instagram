import fs from "fs";
import path from "path";
import { chromium } from "playwright";

const payloadPath = process.env.HQ_PAYLOAD_PATH || "hq_payload.json";
const data = JSON.parse(fs.readFileSync(payloadPath, "utf-8"));
const templateHtml = fs.readFileSync(path.resolve("hq_renderer/template.html"), "utf-8");

fs.mkdirSync("posts", { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });

for (const slide of data.slides) {
  const injected = templateHtml.replace(
    "<script>",
    `<script>window.SLIDE_DATA = ${JSON.stringify(slide)};`
  );
  await page.setContent(injected, { waitUntil: "networkidle" });
  const outPath = path.join("posts", slide.filename);
  await page.screenshot({ path: outPath, type: "png" });
  console.log("Generated:", outPath);
}

await browser.close();
