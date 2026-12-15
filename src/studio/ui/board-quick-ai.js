// On-canvas selection AI prompt (⌘↩) + Figma-style safe-polygon floating trigger chip.
// Stays within reach of the pointer near the top-right corner of the active selection, uses the
// same single-line expanding composer pattern as comments, and dispatches either directly to a
// live connected MCP agent (/agent-bridge) or to Glassine's built-in CLI agent runner.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { B, bset, currentPage, loadComments, node, useBoard } from "./board-state.js";
import { canvasEl, screenBox } from "./board-canvas.js";
import { agentLabel, loadAgents, sendQuickPrompt, showChat, useAgentThreads } from "./board-agent.js";
import { AgentLogo } from "./agent-logos.js";
import { Icon } from "./icons.js";
import { html, perFrame } from "./controls.js";
import { api, fail, toast } from "./store.js";

const CHIP_SIZE = 28;
const CHIP_GAP = 8;
const OVERSHOOT_MS = 220;

/** 2D point-in-triangle test for Figma's safe-polygon hover corridor between selection and top-right trigger. */
function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const s1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const s2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const s3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = s1 < 0 || s2 < 0 || s3 < 0;
  const hasPos = s1 > 0 || s2 > 0 || s3 > 0;
  return !(hasNeg && hasPos);
}

function inRect(px, py, x, y, w, h, pad = 0) {
  return px >= x - pad && px <= x + w + pad && py >= y - pad && py <= y + h + pad;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function targetSummary(ids) {
  const names = ids.map((id) => node(id)?.name).filter(Boolean);
  if (!names.length) return "selection";
  if (names.length === 1) return names[0].slice(0, 26);
  return `${names[0].slice(0, 18)} +${names.length - 1}`;
}

const QUICK_AI_SKIPS = ["view", "hover", "guides", "drop", "dropFlash", "undoCue", "spacing", "radius", "smart", "inspectHover", "words", "presence", "peers", "following", "vecHover", "pencilDraft"];

export function QuickAiOverlay({ selBox, picking, canvasRect }) {
  const b = useBoard(QUICK_AI_SKIPS);
  const { agents: cliAgents, pick: defaultCli, thread: activeThread, chats, isWorking } = useAgentThreads();
  const [chipShown, setChipShown] = useState(false);
  const [bridgeAgents, setBridgeAgents] = useState([]);
  const [chosenTarget, setChosenTarget] = useState(null); // { kind: "bridge" | "cli", id, name, logoKind }
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [activeRun, setActiveRun] = useState(null); // { ids, threadId, agentName, startedAt }
  const hideTimer = useRef(0);
  const selRef = useRef(null);
  const taRef = useRef(null);
  const popRef = useRef(null);

  const open = Boolean(b.aiPrompt && b.sel.length && !b.versionPreview);
  const canShowChip = Boolean(
    selBox &&
      picking &&
      b.sel.length > 0 &&
      !open &&
      !b.dragging &&
      !b.nudging &&
      !b.editing &&
      !b.vecEdit &&
      !b.versionPreview &&
      !b.thread &&
      !b.draft,
  );

  // Chip coordinates anchored outside the top-right corner of the selection (clamped inside canvas).
  const chipX = selBox ? clamp(selBox.x + selBox.width + CHIP_GAP, 12, Math.max(12, canvasRect.width - CHIP_SIZE - 12)) : 0;
  const chipY = selBox ? clamp(selBox.y, 12, Math.max(12, canvasRect.height - CHIP_SIZE - 12)) : 0;
  selRef.current = { canShowChip, selBox, chipX, chipY, canvasRect };

  // Safe-polygon pointer tracking + overshoot grace delay (220ms).
  useEffect(() => {
    const el = canvasEl.current;
    if (!el) return;
    const checkMove = perFrame((clientX, clientY) => {
      const st = selRef.current;
      if (!st?.canShowChip || !st.selBox) {
        clearTimeout(hideTimer.current);
        setChipShown(false);
        return;
      }
      const r = st.canvasRect && st.canvasRect.width ? st.canvasRect : el.getBoundingClientRect();
      const px = clientX - r.left;
      const py = clientY - r.top;
      const sb = st.selBox;
      const inSel = inRect(px, py, sb.x, sb.y, sb.width, sb.height, 10);
      const inChip = inRect(px, py, st.chipX, st.chipY, CHIP_SIZE, CHIP_SIZE, 10);
      // Safe corridor triangle from selection bottom-right & top-left up to the chip's top-right corner.
      const inCorridor =
        pointInTriangle(px, py, sb.x + sb.width, sb.y + sb.height, sb.x + Math.min(sb.width, 12), sb.y, st.chipX + CHIP_SIZE + 10, st.chipY - 8) ||
        pointInTriangle(px, py, sb.x + sb.width, sb.y + sb.height, st.chipX + CHIP_SIZE + 10, st.chipY + CHIP_SIZE + 8, st.chipX + CHIP_SIZE + 10, st.chipY - 8);
      if (inSel || inChip || inCorridor) {
        clearTimeout(hideTimer.current);
        hideTimer.current = 0;
        setChipShown((prev) => (prev ? prev : true));
      } else if (!hideTimer.current) {
        hideTimer.current = setTimeout(() => {
          hideTimer.current = 0;
          setChipShown(false);
        }, OVERSHOOT_MS);
      }
    });
    const onMove = (e) => {
      if (!selRef.current?.canShowChip) return;
      checkMove(e.clientX, e.clientY);
    };
    const onLeave = () => {
      checkMove.cancel();
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        hideTimer.current = 0;
        setChipShown(false);
      }, OVERSHOOT_MS);
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      checkMove.cancel();
      clearTimeout(hideTimer.current);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [b.id]);

  useEffect(() => {
    if (!canShowChip) {
      clearTimeout(hideTimer.current);
      hideTimer.current = 0;
      setChipShown(false);
    }
  }, [canShowChip]);

  // Load connected live MCP agents + installed CLI agents when the prompt opens.
  useEffect(() => {
    if (!open) return;
    setText("");
    loadAgents();
    api("/api/agents-connected")
      .then((r) => setBridgeAgents(Array.isArray(r?.agents) ? r.agents : []))
      .catch(() => setBridgeAgents([]));
    requestAnimationFrame(() => taRef.current?.focus());
  }, [open, b.aiPrompt?.openedAt]);

  // Dismiss when clicking outside the floating prompt.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) bset({ aiPrompt: null });
    };
    addEventListener("pointerdown", onDown, true);
    return () => removeEventListener("pointerdown", onDown, true);
  }, [open]);

  // Auto-expand textarea height from 1 line up to 5 lines (matches comment composer).
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(120, Math.max(24, ta.scrollHeight))}px`;
  }, [text, open]);

  // Build available target list: connected live MCP bridge agents first, then installed CLI agents.
  const targets = [
    ...bridgeAgents.map((a) => ({ kind: "bridge", id: a.connectionId, name: a.name, logoKind: a.kind })),
    ...(cliAgents ?? []).map((a) => ({ kind: "cli", id: a.id, name: a.label || agentLabel(a.id), logoKind: a.id })),
  ];
  const effectiveTarget =
    (chosenTarget && targets.find((t) => t.kind === chosenTarget.kind && t.id === chosenTarget.id)) ||
    targets.find((t) => t.kind === "bridge") ||
    targets.find((t) => t.kind === "cli" && t.id === defaultCli) ||
    targets[0] ||
    null;

  const cycleTarget = () => {
    if (targets.length < 2) return;
    const idx = targets.findIndex((t) => effectiveTarget && t.kind === effectiveTarget.kind && t.id === effectiveTarget.id);
    setChosenTarget(targets[(idx + 1) % targets.length]);
    taRef.current?.focus();
  };

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending || !B.id) return;
    if (!effectiveTarget) {
      toast({ kind: "info", title: "No agent connected", text: "Connect Claude Code / Codex over MCP or install a CLI agent to prompt on canvas.", timeout: 4000 });
      return;
    }
    setSending(true);
    const ids = (b.aiPrompt?.ids?.length ? b.aiPrompt.ids : b.sel).slice();
    try {
      if (effectiveTarget.kind === "bridge") {
        // Dispatch directly to the live MCP agent as an anchored layer comment so it wakes immediately over /agent-bridge!
        const layer = ids[0];
        const names = Object.fromEntries(ids.map((id) => [id, node(id)?.name]).filter(([, nm]) => nm));
        await api("/api/board/comment", {
          do: "new",
          id: B.id,
          anchor: { page: currentPage()?.id, layer, names, at: { x: 0.92, y: 0.14 } },
          text: trimmed,
          to: [effectiveTarget.id],
        });
        loadComments();
        bset({ aiPrompt: null });
        toast({ kind: "ok", icon: "spark", title: `Sent to ${effectiveTarget.name}`, text: `On ${targetSummary(ids)}`, timeout: 2800 });
      } else {
        const started = await sendQuickPrompt(trimmed, { agent: effectiveTarget.id, selection: ids });
        if (started?.id) {
          setActiveRun({ ids, threadId: started.id, agentName: effectiveTarget.name, logoKind: effectiveTarget.logoKind, startedAt: Date.now() });
        }
        bset({ aiPrompt: null });
      }
    } catch (e) {
      fail(e, "Couldn't send prompt");
    } finally {
      setSending(false);
    }
  };

  // Track active CLI run status for the inline on-canvas badge ([29:21] agent state anchored to layer).
  const runThread = activeRun ? (activeThread?.id === activeRun.threadId ? activeThread : chats.find((c) => c.id === activeRun.threadId)) : null;
  const runWorking = activeRun ? (runThread ? (typeof runThread.working === "boolean" ? runThread.working : isWorking(runThread)) : Date.now() - activeRun.startedAt < 15_000) : false;
  const runBox = activeRun && !open ? screenBox(activeRun.ids[0]) : null;

  useEffect(() => {
    if (!activeRun || runWorking) return;
    const t = setTimeout(() => setActiveRun((cur) => (cur?.threadId === activeRun.threadId ? null : cur)), 6500);
    return () => clearTimeout(t);
  }, [activeRun?.threadId, runWorking]);

  // Compute clamped popover coordinates next to top-right corner of selection.
  const popW = 316;
  const popX = selBox ? clamp(selBox.x + selBox.width + CHIP_GAP, 12, Math.max(12, canvasRect.width - popW - 12)) : 12;
  const popY = selBox ? clamp(selBox.y, 12, Math.max(12, canvasRect.height - 130)) : 12;

  return html`
    ${canShowChip && chipShown && html`
      <button
        type="button"
        class="bd-ai-chip"
        style=${{ left: `${chipX}px`, top: `${chipY}px` }}
        title="Ask agent about selection (⌘↵)"
        onPointerDown=${(e) => e.stopPropagation()}
        onClick=${(e) => {
          e.stopPropagation();
          bset({ aiPrompt: { ids: b.sel.slice(), openedAt: Date.now() } });
        }}
      >
        <${Icon} n="spark" s=${13} />
      </button>
    `}
    ${open && selBox && html`
      <div
        ref=${popRef}
        class="bd-ai-pop"
        style=${{ left: `${popX}px`, top: `${popY}px`, width: `${popW}px` }}
        onPointerDown=${(e) => e.stopPropagation()}
        onWheel=${(e) => e.stopPropagation()}
      >
        <textarea
          ref=${taRef}
          rows="1"
          class="bd-ai-input"
          value=${text}
          placeholder=${`Ask ${effectiveTarget?.name || "agent"} to edit ${targetSummary(b.aiPrompt.ids)}…`}
          onInput=${(e) => setText(e.target.value)}
          onKeyDown=${(e) => {
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              bset({ aiPrompt: null });
            } else if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div class="bd-ai-bar">
          <span class="bd-ai-target" title=${targetSummary(b.aiPrompt.ids)}><${Icon} n="spark" s=${11} /><span>${targetSummary(b.aiPrompt.ids)}</span></span>
          <div class="bd-ai-end">
            ${effectiveTarget && html`
              <button
                type="button"
                class="bd-ai-agent ${targets.length > 1 ? "multi" : ""}"
                title=${targets.length > 1 ? "Click to switch agent" : effectiveTarget.name}
                onClick=${cycleTarget}
              >
                <${AgentLogo} id=${effectiveTarget.logoKind} s=${11} />
                <span>${effectiveTarget.name}</span>
              </button>
            `}
            <button
              type="button"
              class="bd-ai-send"
              disabled=${sending || !text.trim()}
              title="Send (↵)"
              onClick=${submit}
            >
              <${Icon} n="up" s=${13} w=${2.4} />
            </button>
          </div>
        </div>
      </div>
    `}
    ${activeRun && runBox && html`
      <button
        type="button"
        class="bd-ai-status ${runWorking ? "working" : "done"}"
        style=${{ left: `${clamp(runBox.x + runBox.width + 8, 12, Math.max(12, canvasRect.width - 180))}px`, top: `${clamp(runBox.y, 12, Math.max(12, canvasRect.height - 32))}px` }}
        onPointerDown=${(e) => e.stopPropagation()}
        onClick=${() => showChat(activeRun.threadId, B.id)}
        title="Click to open in Agent panel"
      >
        <i class="bd-ai-dot"></i>
        <span>${runWorking ? `${activeRun.agentName} working…` : `${activeRun.agentName} finished · View`}</span>
      </button>
    `}
  `;
}
