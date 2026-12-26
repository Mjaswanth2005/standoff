from __future__ import annotations

import html
from typing import Mapping


MOOD_META = {
    "friendly": {
        "label": "Friendly",
        "accent": "#10B981",
        "glow": "rgba(16, 185, 129, 0.38)",
        "bg": "rgba(16, 185, 129, 0.12)",
        "border": "rgba(52, 211, 153, 0.35)",
        "pulse": "3.2s",
    },
    "stubborn": {
        "label": "Stubborn",
        "accent": "#F59E0B",
        "glow": "rgba(245, 158, 11, 0.38)",
        "bg": "rgba(245, 158, 11, 0.12)",
        "border": "rgba(251, 191, 36, 0.35)",
        "pulse": "2.2s",
    },
    "annoyed": {
        "label": "Annoyed",
        "accent": "#EF4444",
        "glow": "rgba(239, 68, 68, 0.44)",
        "bg": "rgba(239, 68, 68, 0.14)",
        "border": "rgba(248, 113, 113, 0.40)",
        "pulse": "1.35s",
    },
    "worried": {
        "label": "Worried",
        "accent": "#8B5CF6",
        "glow": "rgba(139, 92, 246, 0.42)",
        "bg": "rgba(139, 92, 246, 0.14)",
        "border": "rgba(167, 139, 250, 0.40)",
        "pulse": "1.7s",
    },
    "pleased": {
        "label": "Pleased",
        "accent": "#22C55E",
        "glow": "rgba(34, 197, 94, 0.42)",
        "bg": "rgba(34, 197, 94, 0.14)",
        "border": "rgba(74, 222, 128, 0.40)",
        "pulse": "2.6s",
    },
}


CUSTOM_CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Space+Grotesk:wght@600;700&display=swap');

:root {
  --bg-canvas: #0A0A0D;
  --bg-surface: #13141A;
  --bg-elevated: rgba(255, 255, 255, 0.04);
  --border-hairline: rgba(255, 255, 255, 0.09);
  --border-strong: rgba(255, 255, 255, 0.16);
  --text-primary: #F4F4F5;
  --text-muted: #A1A1AA;
  --accent-ember: #F2542D;
}

html, body, [data-testid="stAppViewContainer"] {
  background:
    radial-gradient(900px 420px at 50% -120px, rgba(242, 84, 45, 0.10), transparent 65%),
    radial-gradient(700px 360px at 85% 15%, rgba(16, 185, 129, 0.07), transparent 60%),
    #0A0A0D !important;
  color: var(--text-primary) !important;
  font-family: 'Inter', system-ui, -apple-system, sans-serif !important;
}

[data-testid="stHeader"] {
  background: transparent !important;
  pointer-events: none !important;
}

.block-container {
  max-width: 560px !important;
  padding-top: 3.6rem !important;
  padding-bottom: 3rem !important;
}

audio {
  color-scheme: dark;
  width: 100%;
  border-radius: 12px;
}

/* Top Brand Header */
.so-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 0.9rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--border-hairline);
}
.so-brand-wrap {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.so-logo-mark {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, #F2542D 0%, #FB923C 100%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: 'Space Grotesk', sans-serif;
  font-weight: 700;
  font-size: 1rem;
  color: #0A0A0D;
  box-shadow: 0 6px 20px rgba(242, 84, 45, 0.35), inset 0 1px 0 rgba(255,255,255,0.35);
}
.so-brand-title {
  font-family: 'Space Grotesk', sans-serif;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
  color: #FAFAFA;
}
.so-brand-sub {
  font-size: 0.72rem;
  color: var(--text-muted);
  letter-spacing: 0.01em;
}
.so-mode-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.68rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 0.3rem 0.65rem;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: rgba(255, 255, 255, 0.04);
  color: #E4E4E7;
}
.so-mode-pill.live {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.12);
  color: #6EE7B7;
}

/* Standoff Stage HUD Card (Aura Specular Glass + Dribbble Sonic Orb) */
.so-stage-card {
  position: relative;
  border-radius: 20px;
  padding: 1.2rem 1.25rem;
  background: linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.02) 100%);
  border: 1px solid var(--border-strong);
  backdrop-filter: blur(20px);
  box-shadow:
    0 18px 44px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
  margin-bottom: 1rem;
  overflow: hidden;
}
.so-stage-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  margin-bottom: 1rem;
}
.so-seller-block {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}
.so-orb {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 999px;
  background: radial-gradient(circle at 32% 30%, #ffffff 0%, var(--mood-accent) 48%, rgba(10,10,13,0.9) 100%);
  box-shadow: 0 0 26px var(--mood-glow), inset 0 0 10px rgba(255,255,255,0.45);
  flex-shrink: 0;
  animation: soPulse var(--mood-pulse) ease-in-out infinite;
}
.so-orb::after {
  content: "";
  position: absolute;
  inset: -5px;
  border-radius: 999px;
  border: 1px solid var(--mood-border);
  opacity: 0.7;
}
@keyframes soPulse {
  0%, 100% { transform: scale(1); filter: brightness(1); }
  50% { transform: scale(1.06); filter: brightness(1.15); }
}
.so-eyebrow {
  font-size: 0.68rem;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--text-muted);
  font-weight: 600;
}
.so-scenario-name {
  font-family: 'Space Grotesk', sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: #FAFAFA;
  line-height: 1.2;
}
.so-seller-meta {
  font-size: 0.78rem;
  color: #D4D4D8;
  margin-top: 0.1rem;
}
.so-mood-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.70rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 0.34rem 0.7rem;
  border-radius: 999px;
  color: var(--mood-accent);
  background: var(--mood-bg);
  border: 1px solid var(--mood-border);
  white-space: nowrap;
}

.so-metrics-grid {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 0.75rem;
}
.so-metric-tile {
  border-radius: 14px;
  padding: 0.8rem 0.95rem;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid var(--border-hairline);
}
.so-price-val {
  font-family: 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 1.85rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: #FFFFFF;
  line-height: 1.15;
  margin-top: 0.2rem;
}
.so-delta-pill {
  display: inline-block;
  margin-top: 0.35rem;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 0.15rem 0.45rem;
  border-radius: 6px;
  background: rgba(255,255,255,0.06);
  color: #D4D4D8;
}
.so-delta-pill.win {
  background: rgba(16, 185, 129, 0.16);
  color: #6EE7B7;
}
.so-patience-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: 0.2rem;
}
.so-patience-num {
  font-family: 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 1.45rem;
  font-weight: 700;
  color: #FAFAFA;
}
.so-turn-tag {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.70rem;
  color: var(--text-muted);
}
.so-bar-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  margin-top: 0.55rem;
}
.so-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}

/* Seller Speech Passage Card */
.so-speech-card {
  position: relative;
  border-radius: 18px;
  padding: 1.05rem 1.15rem;
  background: linear-gradient(145deg, rgba(255,255,255,0.055), rgba(255,255,255,0.02));
  border: 1px solid var(--border-strong);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.10);
  margin-bottom: 0.75rem;
}
.so-speech-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.45rem;
}
.so-speech-text {
  font-size: 1.12rem;
  font-weight: 500;
  line-height: 1.5;
  color: #FAFAFA;
}

/* Turn History Feed */
.so-feed-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 0.85rem;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid var(--border-hairline);
  margin-bottom: 0.45rem;
}
.so-feed-turn {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.68rem;
  color: var(--text-muted);
  margin-right: 0.4rem;
}
.so-feed-move {
  font-size: 0.84rem;
  color: #E4E4E7;
}
.so-feed-right {
  text-align: right;
  font-family: 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 0.82rem;
  color: #FAFAFA;
  white-space: nowrap;
}

/* End-Game Bento Report Card */
.so-bento-banner {
  border-radius: 20px;
  padding: 1.25rem;
  border: 1px solid var(--border-strong);
  margin-bottom: 0.85rem;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.so-bento-banner.deal {
  background: radial-gradient(circle at 85% 20%, rgba(16, 185, 129, 0.20), rgba(19, 20, 26, 0.92) 70%);
  border-color: rgba(52, 211, 153, 0.42);
}
.so-bento-banner.nodeal {
  background: radial-gradient(circle at 85% 20%, rgba(239, 68, 68, 0.20), rgba(19, 20, 26, 0.92) 70%);
  border-color: rgba(248, 113, 113, 0.42);
}
.so-score-hero {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-top: 0.35rem;
}
.so-score-big {
  font-family: 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 2.5rem;
  font-weight: 700;
  line-height: 1;
  color: #FFFFFF;
}
.so-bento-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.6rem;
  margin-bottom: 0.85rem;
}
.so-bento-cell {
  border-radius: 14px;
  padding: 0.75rem 0.75rem;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-hairline);
}
.so-bento-num {
  font-family: 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 1.08rem;
  font-weight: 700;
  color: #FAFAFA;
  margin-top: 0.2rem;
}

/* Streamlit Control Overrides */
div[data-testid="stSelectbox"] > div > div,
div[data-testid="stTextInput"] > div > div > input {
  background-color: rgba(255, 255, 255, 0.04) !important;
  border: 1px solid var(--border-strong) !important;
  border-radius: 12px !important;
  color: #FAFAFA !important;
}
div[data-testid="stAudioInput"] {
  background: rgba(255, 255, 255, 0.03) !important;
  border: 1px solid var(--border-hairline) !important;
  border-radius: 14px !important;
  padding: 0.5rem 0.7rem !important;
}
div[data-testid="stButton"] > button[kind="primary"] {
  background: linear-gradient(135deg, #F2542D 0%, #EA580C 100%) !important;
  color: #FFFFFF !important;
  border: none !important;
  border-radius: 12px !important;
  font-weight: 600 !important;
  letter-spacing: 0.01em !important;
  box-shadow: 0 8px 24px rgba(242, 84, 45, 0.32), inset 0 1px 0 rgba(255,255,255,0.28) !important;
}
div[data-testid="stButton"] > button[kind="secondary"] {
  background: rgba(255, 255, 255, 0.04) !important;
  color: #E4E4E7 !important;
  border: 1px solid var(--border-strong) !important;
  border-radius: 12px !important;
  font-weight: 500 !important;
}
div[data-testid="stButton"] > button:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
  transition: all 0.15s ease;
}

@media (max-width: 480px) {
  .so-bento-grid {
    grid-template-columns: 1fr;
  }
  .so-price-val {
    font-size: 1.55rem;
  }
}
</style>
"""


def render_topbar(mock: bool) -> str:
    pill_class = "so-mode-pill" if mock else "so-mode-pill live"
    pill_text = "MOCK MODE" if mock else "SARVAM LIVE"
    return (
        '<div class="so-topbar">'
        '<div class="so-brand-wrap">'
        '<div class="so-logo-mark">S</div>'
        '<div>'
        '<div class="so-brand-title">Standoff</div>'
        '<div class="so-brand-sub">Voice bargaining arena</div>'
        '</div>'
        '</div>'
        f'<div class="{pill_class}">{pill_text}</div>'
        '</div>'
    )


def render_stage_hud(scenario: Mapping, state: Mapping) -> str:
    mood_key = str(state.get("mood", "friendly"))
    meta = MOOD_META.get(mood_key, MOOD_META["friendly"])
    price = int(state["price"])
    opening = int(scenario["opening_price"])
    patience = max(0, min(100, int(state["patience"])))
    turn = int(state.get("turn", 0))
    max_turns = int(scenario.get("max_turns", 8))

    diff = opening - price if scenario.get("direction") == "pay_less" else price - opening
    if diff > 0:
        delta_html = f'<span class="so-delta-pill win">Saved ₹{diff:,}</span>' if scenario.get("direction") == "pay_less" else f'<span class="so-delta-pill win">+₹{diff:,} gained</span>'
    else:
        delta_html = '<span class="so-delta-pill">Opening quote</span>'

    bar_color = "#10B981" if patience >= 60 else ("#F59E0B" if patience >= 30 else "#EF4444")

    title = html.escape(str(scenario["title"]))
    seller = html.escape(str(scenario["seller_name"]).title())
    item = html.escape(str(scenario["item"]))

    return (
        f'<div class="so-stage-card" style="--mood-accent:{meta["accent"]};--mood-glow:{meta["glow"]};'
        f'--mood-bg:{meta["bg"]};--mood-border:{meta["border"]};--mood-pulse:{meta["pulse"]};">'
        '<div class="so-stage-top">'
        '<div class="so-seller-block">'
        '<div class="so-orb"></div>'
        '<div>'
        f'<div class="so-eyebrow">{title}</div>'
        f'<div class="so-scenario-name">{seller}</div>'
        f'<div class="so-seller-meta">{item}</div>'
        '</div>'
        '</div>'
        f'<div class="so-mood-badge">{meta["label"]}</div>'
        '</div>'
        '<div class="so-metrics-grid">'
        '<div class="so-metric-tile">'
        '<div class="so-eyebrow">Current Price</div>'
        f'<div class="so-price-val">₹{price:,}</div>'
        f'{delta_html}'
        '</div>'
        '<div class="so-metric-tile">'
        '<div class="so-eyebrow">Patience</div>'
        '<div class="so-patience-head">'
        f'<span class="so-patience-num">{patience}%</span>'
        f'<span class="so-turn-tag">Turn {turn}/{max_turns}</span>'
        '</div>'
        '<div class="so-bar-track">'
        f'<div class="so-bar-fill" style="width:{patience}%;background:{bar_color};"></div>'
        '</div>'
        '</div>'
        '</div>'
        '</div>'
    )


def render_seller_bubble(seller_name: str, line: str, mood: str) -> str:
    meta = MOOD_META.get(mood, MOOD_META["friendly"])
    safe_seller = html.escape(seller_name.title())
    safe_line = html.escape(line)
    return (
        '<div class="so-speech-card">'
        '<div class="so-speech-label">'
        f'<span class="so-eyebrow">{safe_seller} says</span>'
        f'<span class="so-eyebrow" style="color:{meta["accent"]};">{meta["label"]}</span>'
        '</div>'
        f'<div class="so-speech-text">{safe_line}</div>'
        '</div>'
    )


def render_turn_row(index: int, move_text: str, price: int, mood: str) -> str:
    meta = MOOD_META.get(mood, MOOD_META["friendly"])
    safe_move = html.escape(move_text)
    return (
        '<div class="so-feed-item">'
        f'<div><span class="so-feed-turn">#{index}</span><span class="so-feed-move">{safe_move}</span></div>'
        f'<div class="so-feed-right">₹{int(price):,} · <span style="color:{meta["accent"]};">{meta["label"]}</span></div>'
        '</div>'
    )


def render_report_bento(scenario: Mapping, state: Mapping, score: int, base_score: int) -> str:
    is_deal = state.get("status") == "deal"
    banner_cls = "deal" if is_deal else "nodeal"
    headline = "DEAL SEALED" if is_deal else "WALKED AWAY — NO DEAL"
    sub = "Bargaining complete. Secret seller limit unlocked."
    politeness_bonus = max(0, score - base_score) if is_deal else 0

    return (
        f'<div class="so-bento-banner {banner_cls}">'
        f'<div class="so-eyebrow">{headline}</div>'
        '<div class="so-score-hero">'
        f'<div class="so-brand-sub" style="max-width:65%;">{sub}</div>'
        f'<div class="so-score-big">{score}<span style="font-size:1rem;color:#A1A1AA;">/100</span></div>'
        '</div>'
        f'<div class="so-brand-sub" style="margin-top:0.45rem;">Price score {base_score}/70 · Politeness bonus +{politeness_bonus}/30</div>'
        '</div>'
        '<div class="so-bento-grid">'
        '<div class="so-bento-cell">'
        '<div class="so-eyebrow">Opening</div>'
        f'<div class="so-bento-num">₹{int(scenario["opening_price"]):,}</div>'
        '</div>'
        '<div class="so-bento-cell">'
        '<div class="so-eyebrow">Final Price</div>'
        f'<div class="so-bento-num">₹{int(state["price"]):,}</div>'
        '</div>'
        '<div class="so-bento-cell">'
        '<div class="so-eyebrow">Secret Limit</div>'
        f'<div class="so-bento-num" style="color:#FBBF24;">₹{int(scenario["limit"]):,}</div>'
        '</div>'
        '</div>'
    )
