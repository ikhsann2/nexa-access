"""Membuat docs/PRD.html (dapat dibuka tanpa internet) dari docs/PRD.md.

Kebutuhan: pip install markdown, dan npm install -g @mermaid-js/mermaid-cli
Jalankan:  python scripts/build_prd.py
"""
import os
import re
import subprocess
import tempfile
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "PRD.md"
OUT = ROOT / "docs" / "PRD.html"
LABELS = ["Diagram alur status SOS", "Diagram alur kejadian sensor"]


def slug(value, _sep="-"):
    value = re.sub(r"[^\w\s-]", "", value.lower())
    return value.strip().replace(" ", "-")


def render_mermaid(code, index):
    with tempfile.TemporaryDirectory() as tmp:
        src, out = Path(tmp) / "d.mmd", Path(tmp) / "d.svg"
        src.write_text(code, encoding="utf-8")
        cmd = ["mmdc", "-i", str(src), "-o", str(out), "-b", "transparent", "-I", f"d{index}"]
        if os.environ.get("PUPPETEER_CONFIG"):
            cmd += ["-p", os.environ["PUPPETEER_CONFIG"]]
        subprocess.run(cmd, check=True, capture_output=True)
        svg = out.read_text(encoding="utf-8")
    label = LABELS[index] if index < len(LABELS) else "Diagram"
    return f'<figure role="img" aria-label="{label}" tabindex="0">{svg}</figure>'


def main():
    text = SRC.read_text(encoding="utf-8")
    title, text = text.split("\n", 1)
    text = re.sub(r"## Daftar isi\n.*?\n---\n", "", text, count=1, flags=re.S)
    diagrams = []

    def stash(match):
        diagrams.append(render_mermaid(match.group(1), len(diagrams)))
        return f"\n\nDIAGRAM{len(diagrams) - 1}X\n\n"

    text = re.sub(r"```mermaid\n(.*?)```", stash, text, flags=re.S)
    # Markdown Python membutuhkan baris kosong sebelum daftar.
    text = re.sub(r"(?m)^(?!\s*[-|\d#>])(.+)\n(?=- )", r"\1\n\n", text)
    md = markdown.Markdown(
        extensions=["tables", "toc", "sane_lists"],
        extension_configs={"toc": {"slugify": slug}},
    )
    body = md.convert(text)
    for i, diagram in enumerate(diagrams):
        body = body.replace(f"<p>DIAGRAM{i}X</p>", diagram)
    body = re.sub(r"<table>", '<div class="table" tabindex="0"><table>', body)
    body = body.replace("</table>", "</table></div>").replace("<thead>\n<tr>\n<th></th>\n<th></th>\n</tr>\n</thead>", "")
    body = re.sub(r"<strong>\[(FAKTA|ASUMSI|TARGET|KEPUTUSAN[^\]]*)\]</strong>",
                  lambda m: f'<span class="tag {m[1].split()[0].lower()}">{m[1].capitalize() if " " not in m[1] else "Keputusan " + m[1].split()[1]}</span>', body)
    nav = "".join(f'<li><a href="#{t["id"]}">{t["name"]}</a></li>' for t in md.toc_tokens)
    page = (ROOT / "scripts" / "prd_template.html").read_text(encoding="utf-8")
    OUT.write_text(page.replace("{{NAV}}", nav).replace("{{BODY}}", body), encoding="utf-8")
    print(f"{OUT.name}: {len(diagrams)} diagram, {len(md.toc_tokens)} bagian")


if __name__ == "__main__":
    main()
