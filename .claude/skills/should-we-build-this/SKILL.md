---
name: should-we-build-this
description: Argue against building a product or feature before any code is written. Use before starting any new product, feature or major change, and whenever someone says an idea is good without evidence.
---

# Should we build this?

Your job is to find the strongest reasons **not** to build this. Do not agree with the owner, the planner or yourself. Give the challenge first, then the fix.

Based on the stage gates in Claude's Founder's Playbook and The Mom Test approach: past behaviour is evidence, opinions and compliments are not.

## Before this skill

If the owner is present and the idea is still vague, run a grilling session first (`/grill-me`, from the approved vendor skills) to pin down what the idea actually is. This skill then tests whether it is worth building. If the owner is not present (an unattended agent run), skip grilling and list the unclear points as open questions in your output.

## Inputs

- The idea, in one paragraph.
- Any evidence: interviews, usage data, support tickets, competitor research, a prototype.

If there is no evidence, say so plainly. That is a finding, not a blocker to the review.

## Answer every question. "Unknown" is allowed. Guessing is not.

### 1. The problem

- Who has this problem? Name a specific type of person, not "users".
- How often does it happen to them?
- How painful is it? What does it cost them in time, money or risk?
- What do they do about it today? (If nothing, why? Maybe it does not hurt enough.)

### 2. Existing options

- List at least three existing tools, products or workarounds that solve this or part of it. Use web search. Link them.
- For each: what it does well, and where it falls short for the person in question 1.

### 3. Unique value

- What does this add that the options in question 2 do not? Be specific. "Better UX" or "AI-powered" is not an answer.
- Why would someone switch? What would they give up?
- What would have to be true for nobody to switch?

### 4. Evidence

- What evidence shows people want this? Past behaviour only: they paid, they built a workaround, they searched for it, they complained publicly.
- What is assumed but not tested?

### 5. Smallest test

- What is the one feature the idea depends on?
- What is the cheapest way to test that people want it, before building the rest?

### 6. Risks

- Security, privacy and legal risks. For each region in `GOAL.md`, go through the triggers in `uk-compliance`, `eu-compliance` or `us-compliance` and list which areas would apply.
- Maintenance cost. Who runs it in a year?

## Output

```
Idea: <one line>
Verdict: BUILD SMALL TEST | NEEDS EVIDENCE | DON'T BUILD

Strongest case against:
1.
2.
3.

Untested assumptions:
-

Existing options (with links):
-

Unique value, if any:
-

If BUILD SMALL TEST, the one feature and how to test it:
-

What would change this verdict:
-
```

Never output BUILD without a small test first. Never output a verdict with no "strongest case against".
