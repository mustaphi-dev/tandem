# Design tool catalogue

Adapted from the Muse export dated 17 December 2026. These are leads from social posts, not endorsements or installation instructions. Verify names, availability, licensing and claims at official sources before use. Missing links and DM-only details are unverified.

## Quick picker

| Need | Use |
|---|---|
| A whole cinematic landing page to start from | Scrolltide, Getlayers |
| A real brand's colours, type and spacing as a DESIGN.md | Refero Styles |
| Landing-page layout blocks | Watermelon UI |
| Cards, buttons and ready UI components | KokonutUI, OriginKit, DaisyUI (Tailwind) |
| Animated components to copy in | Motion Primitives |
| Charts | Bklit UI |
| Make anything on the page move | Anime.js |
| Animated / shader background | Scroll Shaders, Particles Casberry, vgpu |
| 3D / WebGPU effect, agent-ready docs | vgpu |
| Page-to-page navigation that feels expensive | Kopp's 7 transitions (below) |
| Hover, loader, parallax and other small upgrades | Kevin's 6 animations (below) |
| Design on a canvas in real HTML/CSS, code to canvas and back | Raylight |
| A repeatable your coding agent website workflow | Joanna's 3 skill kinds + Meng To's 4 steps (below) |

## 1. Templates and reference

### Scrolltide
Cinematic, scroll-driven website templates. Pick a template, copy its prompt into your coding agent, then adapt it. Paid tiers exist, so check what a free account can copy.
Source: @genesis.io, saved, reel posted 15 Dec 2026 — https://www.instagram.com/reel/Dg-gmGVh77N/

### Refero Styles
Real brands' design systems, ready to paste into code, with copyable CSS / DESIGN.md style guidance. Use it to set colours, typography and spacing before building, not to copy a brand's identity.
Source: @genesis.io, as above. Also named in @joanna.stoffregen's caption credits via Details.so / reference sites — see workflow below.

### Getlayers
Library of cinematic AI website templates. Workflow in the reel: log in, copy a refined prompt, paste it into your coding agent, get the working 3D framework/interaction, then refine. Source code is said to come with an Obsidian vault that trains the agent. Paid tiers exist.
Design rule from the caption, worth keeping: ground 3D objects with a soft contact shadow. No shadow = floating = amateur. Soft, slightly blurred shadows feel premium; hard black shadows feel harsh. Shadows should move as the object rotates.
Source: @textura.eu, saved, reel posted 12 Nov 2026 — https://www.instagram.com/reel/DfpxbLLO2_n/

## 2. Components and layouts

### Motion Primitives — motion-primitives.com
Animated components you can copy straight into a site.
### Watermelon UI — ui.watermelon.sh
Free, clean landing-page layouts.
### KokonutUI — kokonutui.com
Ready-made cards and buttons you can hand straight to your coding agent. Caption spells it “Coconut UI”; on-screen text gives KokonutUI.
### Bklit UI — ui.bklit.com
Interactive charts. Caption spells it “Backlit UI”; on-screen text gives Bklit UI.
### Anime.js — animejs.com
Animation library to make anything on a page move.
Source for all five: @bendoescareer, saved, reel posted 16 Nov 2026 — https://www.instagram.com/reel/Df0mrzht2q1/

### OriginKit
Collection of production-ready UI components, to build modern websites in minutes instead of hours.
### DaisyUI
Tailwind CSS components and themes. Use when the project is already Tailwind and you want ready components fast.
Source: @kevin.snippet, commented “Vibe” on 12 Dec 2026, reel posted 29 Aug 2026 — https://www.instagram.com/reel/DcoKnHuzThn/

## 3. Backgrounds, shaders and 3D

### Scroll Shaders
Animated shader backgrounds: mesh gradients, liquid metal, 3D depth and similar. Check text contrast over the shader, and provide a still fallback.
Source: @genesis.io, 15 Dec 2026, link above.

### Particles Casberry
Animated particle backgrounds. Copy, customise, use on a landing page hero.
Source: @kevin.snippet, link above.

### vgpu
Vercel's open-source WebGPU library, “designed for agents”. Interactive 3D components and shader effects (black holes, lava material, glass fractals in the reel). Pick an effect, copy its prompt for your coding agent, or take the source code. Agent resources include docs/examples via CLI and an MCP endpoint.
Repo: https://github.com/vercel-labs/vgpu
Source: @kevin.snippet, saved, reel posted 25 Nov 2026 — https://www.instagram.com/reel/DgKjUBNTSm6/

## 4. Motion patterns

### Kopp's 7 page transitions
“One of the easiest ways to make your website feel more expensive is to rethink how people navigate between pages.”
1. **Bending images** — next page slides up from underneath; text and images choreograph in.
2. **Blue scribble** — a big blue line scribbles over the screen, then scribbles out to reveal the next page.
3. **Clip reveal** — old page moves up; new page opens out of a small box until it fills the screen.
4. **Fade and sweep** — old page fades out, a soft dark gradient sweeps over, new page fades in.
5. **Colour stack** — old page moves down, shrinks and fades out while the new one comes in from the bottom.
6. **Diagonal clip reveal** — diagonal clip, with a blur on the title as the new page comes in.
7. **Logo cover** — a cover with a logo animation rises from the bottom and reveals the new page underneath.
The reel offered the links and free transitions for commenting “PAGE”; those links are not in the caption, so they are unverified here.
Source: @kopp, saved, reel posted 11 Dec 2026 — https://www.instagram.com/reel/Dg0tPH4Il5C/

### Kevin's 6 website animations
Hover effects, smooth loader, 3D motion, entrance reveal, micro-interaction, parallax effect.
Source: @kevin.snippet, saved, reel posted 23 Sep 2026 — https://www.instagram.com/reel/DdoJhaTzms7/

## 5. Design canvas

### Raylight
Free Figma alternative, built on real HTML and CSS. Code to canvas and back: your coding agent pulls a page from your code, you change it by hand on the canvas, and it goes back to code. Real breakpoints and prototyping on the canvas, import from Figma, no MCP tool-call limits claimed, and the same layers can be sent to Motion for a launch video. The “9x faster and cheaper than Figma” claim is the maker's own test.
Site: https://www.raylight.app/
Source: @raylight.app, commented reel posted 15 Dec 2026 — https://www.instagram.com/reel/Dg_JIvSBtQI/

## 6. your coding agent workflows worth copying

### Joanna Stoffregen — 3 kinds of skills
Give your coding agent three kinds of skills before building a website, or you get the purple-gradient version:
1. **Designer** — picks fonts and colours that fit the brand, checks desktop and phone, checks its own page before showing it.
2. **Animator** — words appearing on scroll, parallax, real-time 3D following the mouse. This is what makes a site feel expensive.
3. **Animation library** — animations that are already built; pick one and your coding agent puts it in, instead of building from scratch.
Tip: show your coding agent a website you love first.
Reference sites credited in the caption include Scrolltide's Heliotrope template, ThreeUI by Meng To, Details.so, era.world, and Slider Revolution's Artistic Parallax Slider.
The reel offered 9 skills, inspiration sites and a starting prompt for commenting “WEBSITE”; the 9 skill names are not in the caption or transcript, so they are unverified here.
Source: @joanna.stoffregen, commented reel posted 8 Dec 2026 — https://www.instagram.com/reel/DgsdT4dtrJt/

### Meng To — 4 steps for a realistic landing page
1. Start with pictures. Get a few designs of each section, pick one, then build it.
2. Keep prompts short. Example: “When I hover the tree, it should turn into particles.” Then add small notes. Do not write one giant prompt.
3. Give it a score. “Get it to 10 out of 10” — it checks its own work and keeps fixing it.
4. When something works, turn it into a skill. Next time it is one line, e.g. `hover-particle-dissolve`.
The four skills offered by DM were not identified in the source.
Source: @mengto, reel posted 4 Dec 2026 — https://www.instagram.com/reel/DghwwgUBuPk/
