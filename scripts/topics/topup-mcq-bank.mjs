import { maintenanceRequest } from "./maintenance-client.mjs";

const setId = String(process.env.MCQ_SET_ID || "").trim();
if (!/^[0-9a-f-]{36}$/i.test(setId)) {
  throw new Error("MCQ_SET_ID must be a valid MCQ bank UUID.");
}

const result = await maintenanceRequest("note-mcqs", { set_id: setId });
if (!result.success) {
  throw new Error(result.error || result.status || "MCQ bank top-up did not complete.");
}
console.log(JSON.stringify({
  success: true,
  title: result.title || "MCQ bank",
  status: result.status || "updated",
  questions: result.questions,
}));
