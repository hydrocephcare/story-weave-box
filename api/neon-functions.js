import topicMaintenance from "./_lib/topicMaintenance.js";
import blogPolishQueue from "./_lib/blogPolishQueue.js";
import paystackHandler from "./paystack.js";
import sendNotification from "./_lib/sendNotification.js";
import generateExam from "./_lib/generateExam.js";
import transcribe from "./_lib/transcribe.js";
import aiCases from "./_lib/ai-cases.js";
import { initiate as oneKittyInitiate, callback as oneKittyCallback } from "./_lib/onekitty.js";
import paperDoctor from "./_lib/paperDoctor.js";
import generateContent from "./_lib/generateContent.js";
import mcqQualityFix from "./_lib/mcqQualityFix.js";
import adminContent, { ADMIN_JOBS } from "./_lib/adminContent.js";
import clientError from "./_lib/clientError.js";
import workflowReport from "./_lib/workflowReport.js";

/** Neon-backed function dispatcher for Cloudflare Pages and crawler requests. */
export const config = { maxDuration: 120 };
export default async function handler(req, res) {
  const name = String(req.query?.name || "").trim();
  if (!/^[a-z0-9-]+$/i.test(name)) {
    return res.status(400).json({ error: "Invalid function name" });
  }

  if (name === "client-error") return clientError(req, res);
  if (name === "workflow-report") return workflowReport(req, res);
  if (name === "topic-maintenance") return topicMaintenance(req, res);
  if (name === "send-notification") return sendNotification(req, res);
  if (name === "generate-exam") return generateExam(req, res);
  if (name === "transcribe") return transcribe(req, res);
  if (name === "ai-cases") return aiCases(req, res);
  if (name === "onekitty-initiate") return oneKittyInitiate(req, res);
  if (name === "onekitty-callback") return oneKittyCallback(req, res);
  if (name === "blog-polish-queue") return blogPolishQueue(req, res);
  if (name === "paper-doctor") return paperDoctor(req, res);
  if (name === "generate-content") return generateContent(req, res);
  if (name === "mcq-quality-fix") return mcqQualityFix(req, res);
  if (Object.hasOwn(ADMIN_JOBS, name)) return adminContent(req, res, name);

  // api/sitemap.js fetches this endpoint with GET; browser-side function calls use POST.
  if (["initiate-paystack", "check-payment", "access-code", "payment-health"].includes(name)) {
    return paystackHandler(req, res, name);
  }

  if (name === "generate-sitemap") {
    if (req.method !== "GET" && req.method !== "POST") {
      res.setHeader("Allow", "GET, POST, OPTIONS");
      return res.status(405).json({ error: "Method not allowed" });
    }
    req.query = {
      ...(req.query || {}),
      file: req.body?.file || req.query?.file || "all.xml",
    };
    const { default: generateSitemap } = await import("./generate-sitemap");
    return generateSitemap(req, res);
  }

  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  }

  return res.status(501).json({
    error: "This tool is no longer part of the site.",
  });
}
