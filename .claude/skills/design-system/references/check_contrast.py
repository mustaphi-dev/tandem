#!/usr/bin/env python3
"""Check WCAG contrast for the role tokens in a tokens.css file.

Usage: python3 check_contrast.py path/to/tokens.css

Reads `--name: #hex;` declarations from the :root block (light) and from the
first `[data-theme="dark"]` block (dark). Checks the pairs below and exits 1 if
any required pair fails.
"""
import re
import sys

# (foreground, background, minimum ratio, why)
PAIRS = [
    ("text", "bg", 4.5, "body text on page"),
    ("text", "surface", 4.5, "body text on surface"),
    ("text", "surface-raised", 4.5, "body text on menus and dialogs"),
    ("text-muted", "bg", 4.5, "muted text on page"),
    ("text-muted", "surface", 4.5, "muted text on surface"),
    ("text-muted", "surface-raised", 4.5, "muted text on menus and dialogs"),
    ("on-accent", "accent", 4.5, "button label on accent"),
    ("accent", "bg", 4.5, "links on page"),
    ("accent", "surface", 4.5, "links on surface"),
    ("accent", "surface-raised", 4.5, "links in menus and dialogs"),
    ("border-strong", "bg", 3.0, "input borders on page"),
    ("border-strong", "surface", 3.0, "input borders on surface"),
    ("border-strong", "surface-raised", 3.0, "input borders in dialogs"),
    ("danger", "surface-raised", 4.5, "error text in dialogs"),
    ("focus", "bg", 3.0, "focus ring on page"),
    ("focus", "surface", 3.0, "focus ring on surface"),
    ("danger", "bg", 4.5, "error text on page"),
    ("danger", "surface", 4.5, "error text on surface"),
    ("success", "bg", 4.5, "success text on page"),
    ("warning-text", "bg", 4.5, "warning text on page"),
]


def blocks(css):
    light = re.search(r":root\s*\{(.*?)\}", css, re.S)
    dark = re.search(r'\[data-theme="dark"\]\s*\{(.*?)\}', css, re.S)
    out = {}
    for name, m in (("light", light), ("dark", dark)):
        if m:
            out[name] = dict(re.findall(r"--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;", m.group(1)))
    return out


def lum(hexv):
    h = hexv.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    css = open(sys.argv[1], encoding="utf-8").read()
    failed = 0
    for mode, tokens in blocks(css).items():
        print(f"\n{mode} mode")
        for fg, bg, need, why in PAIRS:
            if fg not in tokens or bg not in tokens:
                print(f"  skip  {fg} on {bg} (token missing)")
                continue
            r = ratio(tokens[fg], tokens[bg])
            ok = r >= need
            failed += not ok
            print(f"  {'PASS' if ok else 'FAIL'}  {r:5.2f}:1 (need {need}:1)  {fg} on {bg}  [{why}]")
    print(f"\n{'All required pairs pass.' if not failed else f'{failed} pair(s) fail.'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
