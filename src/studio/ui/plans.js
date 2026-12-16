// Plans modal: Glassine Pro ($15/mo yearly · $18 monthly) & Team ($20/seat/mo yearly · $24 monthly).
import { useEffect, useRef, useState } from "preact/hooks";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { AgentLogo } from "./agent-logos.js";
import { set, toast, useStore } from "./store.js";

const PRICES = {
  pro: { yearly: 15, monthly: 18 },
  team: { yearly: 20, monthly: 24 },
};

/** A number that glides to its new value (a fifth of a second, easing out) instead of jumping. */
function useGlide(target, ms = 200) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(target);
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const v = start + (target - start) * (1 - Math.pow(1 - k, 3));
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

const BENEFITS = {
  pro: [
    ["comment", "Client comments, inspect & exports on links"],
    ["history", "Unlimited version history & published milestones"],
    ["wand", "Hosted AI image generation (GPT Image & Gemini)"],
    ["users", "Co-edit personal boards with other Pro users"],
    ["pointer", "Live cursors & synced boards in any browser"],
    ["globe", "Work on your boards from Claude & ChatGPT"],
  ],
  team: [
    ["users", "Shared team workspaces, roles & admin controls"],
    ["pointer", "Live multiplayer editing & cursors"],
    ["comment", "Synced team & client comments"],
    ["history", "Unlimited version history & published milestones"],
    ["wand", "Hosted AI image generation for every seat"],
    ["globe", "Work from Claude & ChatGPT, for every seat"],
  ],
};

export function UpgradeModal() {
  const s = useStore();
  const initialTier = s.modal?.plan === "pro" ? "pro" : "team";
  const [tier, setTier] = useState(initialTier);
  const [period, setPeriod] = useState("yearly");
  const [seats, setSeats] = useState(3);
  const close = () => set({ modal: null });
  useEffect(() => {
    const key = (e) => e.key === "Escape" && (e.preventDefault(), close());
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const isTeam = tier === "team";
  const each = PRICES[tier][period];
  const count = isTeam ? seats : 1;
  const total = period === "yearly" ? each * 12 * count : each * count;
  const money = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
  const gliding = Math.round(useGlide(total));

  const go = () => {
    if (isTeam) {
      set({ modal: { kind: "createTeam" } });
      toast({ kind: "info", title: "Payments aren't switched on yet", text: "Teams are free to start while Glassine is in preview.", timeout: 7000 });
    } else {
      close();
      toast({ kind: "info", title: "Pro billing is coming soon", text: "Stripe checkout will land in Phase 3.", timeout: 6000 });
    }
  };
  const me = s.cloud?.user;

  return html`<div class="scrim" onPointerDown=${(e) => e.target === e.currentTarget && close()}>
    <div class="sheet plan-sheet" role="dialog" aria-label=${isTeam ? "Upgrade to Team" : "Upgrade to Pro"}>
      <div class="plan-why">
        <div class="plan-tiers" role="tablist" aria-label="Plan">
          <button role="tab" aria-selected=${!isTeam} class=${!isTeam ? "on" : ""} onClick=${() => setTier("pro")}>Pro</button>
          <button role="tab" aria-selected=${isTeam} class=${isTeam ? "on" : ""} onClick=${() => setTier("team")}>Team</button>
        </div>
        <h2>${isTeam ? "Upgrade to Team" : "Upgrade to Pro"}</h2>
        <p>${isTeam ? "Shared workspaces, roles, billing, and admin controls for your whole design team." : "Share interactive links with comments, code inspect, exports, published versions, and AI images."}</p>
        <div class="plan-art" aria-hidden="true">
          <div class="plan-page"><b>Ship the whole team's work.</b><span>One place for plans, designs and releases.</span><i></i></div>
          <div class="plan-sel"><em>${(me?.name || "You").split(" ")[0]}</em></div>
          <div class="plan-cursor"><${Icon} n="pointer" s=${14} /><em>Jo</em></div>
          <div class="plan-note"><b>Jo</b><span>Can the button sit closer to the headline?</span></div>
          <div class="plan-note agent"><${AgentLogo} id="claude" s=${14} /><span>Gap 16 → 12 on Hero</span></div>
        </div>
        <ul class="plan-list">${BENEFITS[tier].map(([icon, text]) => html`<li><${Icon} n=${icon} s=${15} />${text}</li>`)}</ul>
      </div>
      <div class="plan-bill">
        <div class="plan-bill-head"><b>Billing</b><button class="icon-btn sm" title="Close (Esc)" onClick=${close}><${Icon} n="x" s=${14} /></button></div>
        <div class="plan-opts" role="radiogroup" aria-label="Billing period">
          ${[
            ["yearly", "Yearly", isTeam ? `$${PRICES.team.yearly * 12} a person each year` : `$${PRICES.pro.yearly * 12} billed each year`],
            ["monthly", "Monthly", "Billed each month"],
          ].map(([id, label, note]) => html`<button role="radio" aria-checked=${period === id} class="plan-opt ${period === id ? "on" : ""}" onClick=${() => setPeriod(id)}>
            <span class="grow"><b>${label}${id === "yearly" && html`<em>Save 17%</em>`}</b><small>${note}</small></span>
            <span class="plan-price"><b>$${PRICES[tier][id]}</b><small>${isTeam ? "per person / mo" : "per month"}</small></span>
            <i class="plan-radio"></i>
          </button>`)}
        </div>
        ${isTeam &&
        html`<div class="plan-seats"><span>Seats</span><div class="plan-step"><button title="One fewer" disabled=${seats <= 1} onClick=${() => setSeats(seats - 1)}><${Icon} n="minus" s=${12} /></button><b>${seats}</b><button title="One more" disabled=${seats >= 99} onClick=${() => setSeats(seats + 1)}><${Icon} n="plus" s=${12} /></button></div></div>`}
        <div class="plan-sum">
          <div><span>${isTeam ? `${seats} seat${seats === 1 ? "" : "s"}` : "Pro"} × $${period === "yearly" ? each * 12 : each}</span><span>${money(total)}</span></div>
          <div class="due"><b>Due ${period === "yearly" ? "each year" : "each month"}</b><b class="plan-total" data-total=${money(total)}>${money(gliding)}</b></div>
        </div>
        <span class="grow"></span>
        <button class="btn primary plan-go" onClick=${go}>Continue</button>
        <small class="plan-fine">Cancel any time. Unlimited online boards stay free.</small>
      </div>
    </div>
  </div>`;
}
