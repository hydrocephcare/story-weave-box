import { beforeEach, describe, expect, it, vi } from "vitest";

const { jwtVerifyMock } = vi.hoisted(() => ({ jwtVerifyMock: vi.fn() }));
vi.mock("jose", () => ({
  createRemoteJWKSet: vi.fn(() => ({ testJwks: true })),
  jwtVerify: jwtVerifyMock,
}));

import { verifyWorkflow } from "../../api/_lib/topicMaintenance.js";

const repository = "hydrocephcare/story-weave-box";
const request = { headers: { authorization: "Bearer test-oidc-token" } };
const payload = (workflow: string, event = "schedule", ref = "refs/heads/main") => ({
  repository,
  ref,
  workflow_ref: repository + "/.github/workflows/" + workflow + "@refs/heads/main",
  event_name: event,
});

describe("topic-maintenance GitHub OIDC allowlist", () => {
  beforeEach(() => jwtVerifyMock.mockReset());

  it("allows the exact daily topic workflow on main", async () => {
    jwtVerifyMock.mockResolvedValue({ payload: payload("topics-daily.yml", "schedule") });
    await expect(verifyWorkflow(request)).resolves.toBe(true);
  });

  it("allows the exact daily zone workflow on main", async () => {
    jwtVerifyMock.mockResolvedValue({ payload: payload("zone-daily.yml", "workflow_dispatch") });
    await expect(verifyWorkflow(request)).resolves.toBe(true);
  });

  it("rejects tokens from any non-main branch", async () => {
    jwtVerifyMock.mockResolvedValue({ payload: payload("topics-daily.yml", "workflow_dispatch", "refs/heads/feature") });
    await expect(verifyWorkflow(request)).resolves.toBe(false);
  });

  it("rejects a different workflow even when the repository and branch match", async () => {
    jwtVerifyMock.mockResolvedValue({ payload: payload("arbitrary.yml", "schedule") });
    await expect(verifyWorkflow(request)).resolves.toBe(false);
  });

  it("rejects pull-request events and missing tokens", async () => {
    jwtVerifyMock.mockResolvedValue({ payload: payload("topics-daily.yml", "pull_request") });
    await expect(verifyWorkflow(request)).resolves.toBe(false);
    await expect(verifyWorkflow({ headers: {} })).resolves.toBe(false);
  });

  it("fails closed when GitHub token verification fails", async () => {
    jwtVerifyMock.mockImplementation(async () => { throw new Error("invalid OIDC token"); });
    await expect(verifyWorkflow(request)).resolves.toBe(false);
  });
});
