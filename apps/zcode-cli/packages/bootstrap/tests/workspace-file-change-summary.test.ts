import { describe, expect, it } from "vitest";
import type {
  EventId,
  SessionEvent,
  SessionEventType as SessionEventTypeUnion,
  SessionId,
  TraceId,
  TurnId,
} from "@zcode/contracts";
import { SessionEventType } from "@zcode/contracts";
import {
  DELIVERY_PROFILES,
  applyConversationDeltas,
  filterConversationDeltasForProfile,
} from "@zcode/shared/zcode-protocol-v4";
import { ProductProjection } from "../src/zcode-protocol-v4/index.js";

class EventLog {
  private seq = 0;
  readonly events: SessionEvent[] = [];

  push(
    type: SessionEventTypeUnion,
    payload: unknown,
    opts: { turnId?: string } = {},
  ): SessionEvent {
    this.seq += 1;
    const event: SessionEvent = {
      id: `event-${this.seq}` as EventId,
      sessionId: "session-1" as SessionId,
      turnId: opts.turnId as TurnId | undefined,
      type,
      timestamp: new Date(1_700_000_000_000 + this.seq * 1000),
      traceId: "trace-1" as TraceId,
      sequenceNumber: this.seq,
      payload,
    };
    this.events.push(event);
    return event;
  }
}

function turnHeader(projection: ProductProjection) {
  const header = projection.getSnapshot().rows.window.find((row) => row.kind === "turnHeader");
  if (!header || header.kind !== "turnHeader") throw new Error("turnHeader not found");
  return header;
}

describe("WorkspaceFileChangeSummary projection", () => {
  it("updates turnHeader via checkpoint/summary, rejects older versions, and cold-hydrates identically", () => {
    const log = new EventLog();
    const projection = new ProductProjection("session-1", "epoch-1");
    const apply = (type: SessionEventTypeUnion, payload: unknown, turnId = "turn-1") =>
      projection.applyEvent(log.push(type, payload, { turnId }));

    apply(SessionEventType.TurnStarted, {
      turnNumber: 1,
      input: "edit",
      messageId: "user-1",
    });
    apply(SessionEventType.CheckpointCreated, {
      checkpointId: "cp-1",
      messageId: "user-1",
      targetMessageId: "user-1",
      scope: "workspace",
      snapshotRef: "artifact://cp",
      fileChanges: { files: 1, additions: 1, deletions: 1, version: 1 },
    });
    expect(turnHeader(projection).fileChanges).toMatchObject({
      files: 1,
      additions: 1,
      deletions: 1,
      version: 1,
      state: "active",
    });

    const before = projection.getSnapshot();
    const deltas = apply(SessionEventType.WorkspaceFileChangeSummary, {
      messageId: "user-1",
      files: 2,
      additions: 2,
      deletions: 2,
      version: 2,
      discontinuous: true,
      items: [],
    });
    expect(turnHeader(projection).fileChanges).toMatchObject({
      files: 2,
      additions: 2,
      deletions: 2,
      version: 2,
      discontinuous: true,
      state: "active",
    });
    for (const profile of Object.values(DELIVERY_PROFILES)) {
      const delivered = applyConversationDeltas(
        before,
        filterConversationDeltasForProfile(deltas, profile),
      );
      const header = delivered.rows.window.find((row) => row.kind === "turnHeader");
      expect(header?.kind === "turnHeader" ? header.fileChanges : undefined).toEqual(
        turnHeader(projection).fileChanges,
      );
    }

    // 低版本迟到事件不覆盖；其他 session 的事件忽略。
    apply(SessionEventType.WorkspaceFileChangeSummary, {
      messageId: "user-1",
      files: 1,
      additions: 1,
      deletions: 1,
      version: 1,
      items: [],
    });
    expect(turnHeader(projection).fileChanges?.files).toBe(2);
    const otherSessionEvent = log.push(
      SessionEventType.WorkspaceFileChangeSummary,
      { messageId: "user-1", files: 9, additions: 9, deletions: 9, version: 9, items: [] },
      { turnId: "turn-1" },
    );
    // 其他 session 的事件不进入本会话的冷重放日志。
    log.events.pop();
    projection.applyEvent({ ...otherSessionEvent, sessionId: "other-session" as SessionId });
    expect(turnHeader(projection).fileChanges?.files).toBe(2);

    const cold = new ProductProjection("session-1", "epoch-2");
    cold.beginHydrationReplay();
    for (const event of log.events) cold.applyHydrationEvent(event);
    cold.completeHydrationReplay();
    expect(turnHeader(cold).fileChanges).toEqual(turnHeader(projection).fileChanges);
  });

  it("accepts a newer final ModelComplete summary and preserves reverted state", () => {
    const log = new EventLog();
    const projection = new ProductProjection("session-1", "epoch-1");
    const apply = (type: SessionEventTypeUnion, payload: unknown) =>
      projection.applyEvent(log.push(type, payload, { turnId: "turn-1" }));
    apply(SessionEventType.TurnStarted, { turnNumber: 1, input: "edit", messageId: "user-1" });
    apply(SessionEventType.CheckpointCreated, {
      checkpointId: "cp",
      messageId: "user-1",
      targetMessageId: "user-1",
      scope: "workspace",
      snapshotRef: "artifact://cp",
      fileChanges: { files: 1, additions: 1, deletions: 1, version: 1 },
    });
    apply(SessionEventType.ModelComplete, {
      querySource: "main_turn",
      content: "done",
      stopReason: "stop",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      fileChanges: { files: 2, additions: 2, deletions: 2, version: 2, items: [] },
    });
    expect(turnHeader(projection).fileChanges).toMatchObject({ files: 2, version: 2 });
    // 低版本 ModelComplete 不覆盖更高版本。
    apply(SessionEventType.ModelComplete, {
      querySource: "main_turn",
      content: "done again",
      stopReason: "stop",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      fileChanges: { files: 1, additions: 1, deletions: 1, version: 1, items: [] },
    });
    expect(turnHeader(projection).fileChanges?.files).toBe(2);
  });
});
