const { getGptImageAnimationFields } = require("./gptImageAnimationPolicy.cjs");
const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };
const sizes = ["1k", "2k", "4k", "8k"];
function requestedSize(body = {}) {
  return String(body.image_size || body.imageSize || body.size ||
    body.generationConfig?.imageConfig?.imageSize ||
    body.generationConfig?.image_config?.image_size || "").trim().toLowerCase();
}

function validateImageRequest(route, body, userKey) {
  if (!route) invalid("选择的线路不可用，请重新选择");
  if (route.directKeyOnly && !userKey) invalid("该线路仅支持用户 API Key");
  const count = Number(body.n ?? body.candidateCount ?? body.generationConfig?.candidateCount ??
    body.generationConfig?.candidate_count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > 8) invalid("生成数量应为 1 至 8");
  body.n = count;
  const size = requestedSize(body);
  if (size && !sizes.includes(size) && Object.keys(route.sizeOverrides || {}).length)
    invalid("请选择该线路支持的分辨率");
  if (body.size && sizes.includes(String(body.size).toLowerCase()) && String(body.size).toLowerCase() !== size)
    invalid("分辨率参数不一致");
  if (size === "8k" && route.modelFamily !== "nano-banana-3") invalid("当前模型不支持 8K");
  if (route.modelFamily === "nano-banana-3") {
    const level = String(body.thinking_level || body.generationConfig?.thinkingConfig?.thinkingLevel ||
      body.generationConfig?.thinking_config?.thinking_level || "MEDIUM").toUpperCase();
    const background = String(body.image_background || body.background ||
      body.generationConfig?.imageConfig?.background || body.generationConfig?.image_config?.background || "AUTO").toUpperCase();
    if (!["AUTO", "TRANSPARENT", "OPAQUE"].includes(background)) invalid("不支持的背景模式");
    if (![route.line === "routek" ? "MINIMAL" : "LOW", "MEDIUM", "HIGH"].includes(level))
      invalid("当前线路不支持该推理强度");
    if (route.line === "directapi" && level === "LOW" && background !== "AUTO")
      invalid("LOW 推理强度仅支持自动背景");
    if (body.layers === true) {
      if (size === "8k") invalid("8K 不支持分层输出");
      const refs = [body.image, body.images].flat().some(v => typeof v === "string" && v.trim()) ||
        body.contents?.[0]?.parts?.some(p => p?.inlineData?.data || p?.inline_data?.data || p?.fileData?.fileUri || p?.file_data?.file_uri);
      if (!refs) invalid("分层输出需要至少一张参考图");
    }
    body.thinking_level = level;
    body.image_background = background;
    body.image_size = (size || "2k").toUpperCase();
    body.output_format = "IMAGE_ONLY";
    body.strict_native_config = true;
  }
  if (route.supportedQualities?.length) {
    if (!body.quality || body.quality === "auto") body.quality = route.supportedQualities[0];
    if (!route.supportedQualities.includes(body.quality)) invalid("该线路不支持所选质量");
  }
  getGptImageAnimationFields(route, body);
}

function unitCost(route, body) {
  const base = route?.sizeOverrides?.[requestedSize(body)]?.pointCost ?? route?.pointCost ?? 0;
  return Number(base) + (route?.modelFamily === "nano-banana-3" && body.layers === true ? Number(route.layerSurcharge || 0) : 0);
}
module.exports = { validateImageRequest, requestedSize, unitCost };
