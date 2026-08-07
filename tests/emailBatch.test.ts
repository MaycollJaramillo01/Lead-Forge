import { describe, expect, it, vi } from "vitest";
import {
  processEmailCandidates,
  type EmailBatchCandidate,
  type EmailBatchDependencies,
  type EmailBatchUpdate,
} from "@/lib/email-enrichment/batch";
import { HunterRetryableError, type HunterResult } from "@/lib/providers/hunter";

const WS = "11111111-1111-4111-8111-111111111111";

function candidates(count: number): EmailBatchCandidate[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index + 1),
    name: `Lead ${index + 1}`,
    website: `https://company-${index + 1}.example`,
    email: null,
    ownerEmail: null,
    attempts: 1,
    workspaceId: WS,
  }));
}

const minimum = {
  email: "owner@example.com",
  formatValid: true,
  mxValid: true,
  mxHosts: ["mx.example.com"],
  status: "mx_valid" as const,
  reason: null,
};

function found(): HunterResult {
  return {
    outcome: "found",
    email: "owner@example.com",
    confidence: 92,
    name: "Ada Owner",
    position: "Founder",
    verificationStatus: "valid",
    raw: null,
  };
}

describe("processEmailCandidates", () => {
  it("processes exactly the configured 50 slots and leaves 150 of 200 pending", async () => {
    let used = 0;
    const updates = new Map<string, EmailBatchUpdate>();
    const releases: string[] = [];
    const dependencies: EmailBatchDependencies = {
      findEmail: vi.fn(async (): Promise<HunterResult> => {
        if (used >= 50) {
          return {
            outcome: "budget_exhausted",
            email: null,
            confidence: null,
            name: null,
            position: null,
            verificationStatus: null,
            raw: null,
          };
        }
        used++;
        return found();
      }),
      verifyMinimum: vi.fn().mockResolvedValue(minimum),
      mark: vi.fn(async (candidate: EmailBatchCandidate, update: EmailBatchUpdate) => {
        updates.set(candidate.id, update);
      }),
      release: vi.fn(async (remaining: EmailBatchCandidate[]) => {
        releases.push(...remaining.map((candidate) => candidate.id));
      }),
    };

    const summary = await processEmailCandidates(candidates(200), dependencies);

    expect(used).toBe(50);
    expect(summary.found).toBe(50);
    expect(summary.verified).toBe(50);
    expect(summary.pending).toBe(150);
    expect(summary.budgetExhausted).toBe(true);
    expect(updates.size).toBe(50);
    expect(releases).toHaveLength(150);
    expect(releases[0]).toBe("51");
    expect(releases.at(-1)).toBe("200");
  });

  it.each([
    ["429", new HunterRetryableError("Hunter rate limit reached", 429)],
    ["timeout", new HunterRetryableError("Hunter request timed out", 0)],
  ])("marks the active lead retryable and releases untouched leads on %s", async (_label, failure) => {
    const marked: Array<{ id: string; update: EmailBatchUpdate }> = [];
    const released: string[] = [];
    const dependencies: EmailBatchDependencies = {
      findEmail: vi.fn().mockRejectedValue(failure),
      verifyMinimum: vi.fn().mockResolvedValue(minimum),
      mark: vi.fn(async (candidate: EmailBatchCandidate, update: EmailBatchUpdate) => {
        marked.push({ id: candidate.id, update });
      }),
      release: vi.fn(async (remaining: EmailBatchCandidate[]) => {
        released.push(...remaining.map((candidate) => candidate.id));
      }),
    };

    const summary = await processEmailCandidates(candidates(3), dependencies);
    expect(marked[0]).toMatchObject({ id: "1", update: { state: "retryable" } });
    expect(marked[0].update.nextAttemptAt).toBeInstanceOf(Date);
    expect(released).toEqual(["2", "3"]);
    expect(summary).toMatchObject({ retryable: 1, pending: 2 });
  });
});

// Un fallo de DNS nuestro no puede condenar el lead: 'invalid' es terminal
// (claimEmailCandidates solo toma 'pending'/'retryable'), así que un hipo del
// resolver sacaba leads buenos de toda campaña para siempre.
describe("processEmailCandidates with an unresolvable DNS lookup", () => {
  const unknown = {
    email: "owner@example.com",
    formatValid: true,
    mxValid: false,
    mxHosts: [],
    status: "unknown" as const,
    reason: "mx_lookup_failed:EAI_AGAIN",
  };

  function recorder() {
    const marked: Array<{ id: string; update: EmailBatchUpdate }> = [];
    return {
      marked,
      dependencies: (findEmail: EmailBatchDependencies["findEmail"]): EmailBatchDependencies => ({
        findEmail,
        verifyMinimum: vi.fn().mockResolvedValue(unknown),
        mark: vi.fn(async (candidate: EmailBatchCandidate, update: EmailBatchUpdate) => {
          marked.push({ id: candidate.id, update });
        }),
        release: vi.fn(),
      }),
    };
  }

  it("retries a stored email instead of marking it invalid", async () => {
    const { marked, dependencies } = recorder();
    const candidate = { ...candidates(1)[0], email: "stored@example.com" };

    const summary = await processEmailCandidates([candidate], dependencies(vi.fn()));

    expect(marked[0].update.state).toBe("retryable");
    expect(marked[0].update.nextAttemptAt).toBeInstanceOf(Date);
    expect(summary).toMatchObject({ retryable: 1, invalid: 0 });
  });

  it("keeps the email Hunter already charged for, unverified and queued for retry", async () => {
    const { marked, dependencies } = recorder();

    const summary = await processEmailCandidates(
      candidates(1),
      dependencies(vi.fn().mockResolvedValue(found())),
    );

    expect(marked[0].update).toMatchObject({
      state: "retryable",
      email: "owner@example.com",
      verificationStatus: "unverified",
    });
    expect(summary).toMatchObject({ found: 1, retryable: 1, invalid: 0 });
  });
});
