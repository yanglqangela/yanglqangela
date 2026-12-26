#!/usr/bin/env python3
"""Build a self-contained acceptance report from screenshots and click rectangles."""

import argparse
import base64
import io
import json
import math
import re
from html import escape
from pathlib import Path
from string import Template

try:
    from PIL import Image
except ImportError as exc:
    raise SystemExit("生成报告需要 Pillow，请在准备运行脚本的 Python 环境中安装。") from exc


TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "report.html"
SAFE_ID = re.compile(r"^[A-Za-z][A-Za-z0-9_-]*$")
MARKER_KINDS = {"click", "check"}


def encode_screenshot(path, quality):
    with Image.open(path) as source:
        overlay = source.convert("RGBA")
    image = Image.new("RGB", overlay.size, "white")
    image.paste(overlay, mask=overlay.getchannel("A"))
    output = io.BytesIO()
    image.save(output, "WEBP", quality=quality, method=6)
    return base64.b64encode(output.getvalue()).decode("ascii"), *image.size


def box_style(box, image_width, image_height):
    try:
        values = [box[key] for key in ("x", "y", "width", "height")]
    except (KeyError, TypeError) as exc:
        raise ValueError("红框缺少 x/y/width/height") from exc
    if not all(type(value) in (int, float) and math.isfinite(value) for value in values):
        raise ValueError("红框坐标必须是有限数值")
    x, y, width, height = values
    if min(x, y) < 0 or min(width, height) <= 0 or x + width > image_width or y + height > image_height:
        raise ValueError(f"红框 {values} 超出截图范围 {image_width} × {image_height}")
    return (
        f"left:{100 * x / image_width:.4f}%;top:{100 * y / image_height:.4f}%;"
        f"width:{100 * width / image_width:.4f}%;height:{100 * height / image_height:.4f}%"
    )


def require_text(value, field):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} 必须是非空文本")
    return escape(value.strip(), quote=True)


def optional_id(value):
    if value is None:
        return None
    if not isinstance(value, str) or not SAFE_ID.match(value):
        raise ValueError("id 只能是字母开头，且只含字母、数字、-、_")
    return value


def render_step(step, number, directory, quality):
    name = f"第 {number} 步"
    try:
        if not isinstance(step, dict):
            raise ValueError("step 必须是对象")
        title = require_text(step["title"], "title")
        action = require_text(step["action"], "action")
        result = step.get("result")
        outcome = f'<p class="outcome">{require_text(result, "result")}</p>' if result else ""
        boxes = step.get("boxes", [])
        if not isinstance(boxes, list):
            raise ValueError("boxes 必须是数组")
        data, width, height = encode_screenshot(directory / step["image"], quality)
        markers = []
        captions = []
        for index, box in enumerate(boxes, 1):
            if not isinstance(box, dict):
                raise ValueError("box 必须是对象")
            kind = box.get("kind", "click")
            if kind not in MARKER_KINDS:
                raise ValueError("box.kind 只能是 click 或 check")
            markers.append(
                f'<span class="marker" data-kind="{kind}" '
                f'style="{box_style(box, width, height)}" aria-hidden="true"><b>{index}</b></span>'
            )
            label = box.get("label")
            if label is not None:
                captions.append(f'<span><b>{index}</b> {require_text(label, "box.label")}</span>')
        caption_html = f'<figcaption class="caption">{"".join(captions)}</figcaption>' if captions else ""
        alt = step.get("alt")
        alt_text = require_text(alt, "alt") if alt is not None else f"{title}的实际验收界面"
        id_attr = ""
        step_id = optional_id(step.get("id"))
        if step_id:
            id_attr = f' id="{step_id}"'
    except (KeyError, TypeError, ValueError, OSError) as exc:
        raise ValueError(f"{name} 无法生成，{exc}") from exc

    return (
        f'<article class="step"{id_attr}><h3><span>{number:02d}</span>{title}</h3>'
        f"<p>{action}</p>{outcome}"
        f'<figure><button class="zoom" aria-label="放大截图：{title}" style="width:{width}px">'
        f'<span class="frame"><img alt="{alt_text}" src="data:image/webp;base64,{data}" '
        f'width="{width}" height="{height}">{"".join(markers)}</span></button>{caption_html}</figure></article>'
    )


def collect_sections(manifest):
    sections = manifest.get("sections")
    if sections is None:
        steps = manifest.get("steps")
        if not isinstance(steps, list) or not steps:
            raise ValueError("steps 或 sections 必须提供非空步骤")
        return [{"id": None, "title": None, "raw_title": None, "steps": steps}]
    if not isinstance(sections, list) or not sections:
        raise ValueError("sections 必须是非空数组")
    normalized = []
    for index, section in enumerate(sections, 1):
        if not isinstance(section, dict):
            raise ValueError("section 必须是对象")
        steps = section.get("steps")
        if not isinstance(steps, list) or not steps:
            raise ValueError(f"第 {index} 个 section 缺少 steps")
        raw_title = section.get("title")
        if raw_title is not None and (not isinstance(raw_title, str) or not raw_title.strip()):
            raise ValueError("section.title 必须是非空文本")
        normalized.append({
            "id": optional_id(section.get("id")) or f"section-{index}",
            "title": require_text(raw_title, "section.title") if raw_title is not None else None,
            "raw_title": raw_title.strip() if raw_title is not None else None,
            "steps": steps,
        })
    return normalized


def build_report(manifest_path, quality):
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(manifest, dict):
        raise ValueError("清单必须是 JSON 对象")
    title = require_text(manifest["title"], "title")

    tag = manifest.get("tag")
    tag_url = manifest.get("tag_url")
    tag_html = ""
    document_title = title
    if tag is not None:
        tag_label = require_text(tag, "tag")
        document_title = f"{tag_label} · {title}"
        if tag_url is not None:
            if not isinstance(tag_url, str) or not tag_url.strip():
                raise ValueError("tag_url 必须是非空文本")
            tag_html = f'<a class="tag" href="{escape(tag_url.strip(), quote=True)}">{tag_label}</a>'
        else:
            tag_html = f'<p class="tag">{tag_label}</p>'

    lead = manifest.get("lead")
    if lead is None:
        leads = []
    elif isinstance(lead, str):
        leads = [lead]
    elif isinstance(lead, list):
        leads = lead
    else:
        raise ValueError("lead 必须是字符串或数组")
    lead_html = "".join(f'<p class="lead">{require_text(item, "lead")}</p>' for item in leads)

    facts = manifest.get("facts", [])
    if not isinstance(facts, list):
        raise ValueError("facts 必须是数组")
    fact_items = []
    for fact in facts:
        if not isinstance(fact, dict):
            raise ValueError("fact 必须是对象")
        fact_items.append(
            f'<div><dt>{require_text(fact.get("label"), "fact.label")}</dt>'
            f'<dd>{require_text(fact.get("value"), "fact.value")}</dd></div>'
        )
    facts_html = f'<dl class="facts">{"".join(fact_items)}</dl>' if fact_items else ""

    sections = collect_sections(manifest)
    number = 0
    section_blocks = []
    toc_entries = []
    for section in sections:
        first = number + 1
        articles = []
        for step in section["steps"]:
            number += 1
            articles.append(render_step(step, number, manifest_path.parent, quality))
        body = "".join(articles)
        if section["title"]:
            last = number
            section_blocks.append(f'<section id="{section["id"]}"><h2>{section["title"]}</h2>{body}</section>')
            range_label = str(first) if first == last else f"{first}–{last}"
            toc_entries.append(
                f'<a href="#{section["id"]}">{escape(section["raw_title"], quote=True)} · {range_label}</a>'
            )
        else:
            section_blocks.append(body)

    notes = manifest.get("notes", [])
    if not isinstance(notes, list):
        raise ValueError("notes 必须是数组")
    if notes:
        notes_html = "".join(f"<li>{require_text(note, 'notes')}</li>" for note in notes)
        toc_entries.append('<a href="#verification">验证范围</a>')
        footer_html = (
            f'<footer id="verification"><h2>验证范围</h2><ul>{notes_html}</ul>'
            '<a href="#top">返回顶部</a></footer>'
        )
    else:
        footer_html = '<footer><a href="#top">返回顶部</a></footer>'

    toc_html = f'<nav class="toc" aria-label="验收步骤">{"".join(toc_entries)}</nav>' if toc_entries else ""
    template = Template(TEMPLATE.read_text(encoding="utf-8"))
    document = template.substitute(
        document_title=document_title,
        tag_html=tag_html,
        title=title,
        lead_html=lead_html,
        facts_html=facts_html,
        toc_html=toc_html,
        sections_html="".join(section_blocks),
        footer_html=footer_html,
    )
    return document.encode("utf-8"), number


def main():
    parser = argparse.ArgumentParser(description="将浏览器验收截图和点击红框打包为离线 HTML")
    parser.add_argument("manifest", type=Path, help="验收步骤清单 JSON")
    parser.add_argument("output", type=Path, help="生成的 HTML 文件")
    parser.add_argument("--quality", type=int, default=84, help="WebP 质量，默认 84")
    parser.add_argument("--max-kib", type=int, help="报告体积上限，超出时退出")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".html" or args.output.resolve() == args.manifest.resolve():
        parser.error("请指定一个与清单不同的 .html 输出文件")
    if not 1 <= args.quality <= 100:
        parser.error("--quality 必须在 1 到 100 之间")
    if args.max_kib is not None and args.max_kib <= 0:
        parser.error("--max-kib 必须大于 0")

    try:
        report, count = build_report(args.manifest, args.quality)
        if args.max_kib is not None and len(report) > args.max_kib * 1024:
            raise ValueError(f"报告为 {len(report) / 1024:.1f} KiB，超出 {args.max_kib} KiB。可调整截图质量后重新验收。")
        args.output.write_bytes(report)
    except (KeyError, ValueError, OSError) as exc:
        parser.exit(1, f"{exc}\n")
    print(f"{args.output} · {count} 步 · {len(report) / 1024:.1f} KiB")


if __name__ == "__main__":
    main()
