"""İÜC-Sinema Kulübü – static site builder.

Reads Markdown posts from content/, renders them with the Jinja2 templates in
templates/ and writes the finished site to dist/.  Run:  python build.py
"""
from __future__ import annotations

import datetime as dt
import hashlib
import html
import json
import math
import os
import re
import shutil
from email.utils import format_datetime
from pathlib import Path

import markdown
import yaml
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).parent
CONTENT = ROOT / "content"
OUT = ROOT / "dist"

GENRES = ["Dram", "Komedi", "Korku", "Gerilim", "Bilim Kurgu", "Fantastik", "Romantik", "Suç",
          "Gizem", "Aksiyon", "Macera", "Savaş", "Western", "Müzikal", "Animasyon", "Belgesel",
          "Tarih", "Biyografi", "Kısa Film"]
MONTHS_TR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz",
             "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
TR_MAP = str.maketrans({"ı": "i", "İ": "i", "ş": "s", "Ş": "s", "ğ": "g", "Ğ": "g",
                        "ü": "u", "Ü": "u", "ö": "o", "Ö": "o", "ç": "c", "Ç": "c",
                        "â": "a", "î": "i", "û": "u"})


# --------------------------------------------------------------------- helpers
def slugify(text: str) -> str:
    text = str(text).translate(TR_MAP).lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-") or "yazi"


def read_markdown(path: Path) -> tuple[dict, str]:
    raw = path.read_text(encoding="utf-8").lstrip("﻿")
    if raw.startswith("---"):
        parts = raw.split("\n---", 1)
        if len(parts) == 2:
            meta = yaml.safe_load(parts[0][3:]) or {}
            body = parts[1].lstrip("-").lstrip("\n")
            return meta, body
    return {}, raw


def to_date(value, fallback: str = "") -> dt.date:
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    for s in (str(value or ""), fallback):
        m = re.match(r"(\d{4})-(\d{2})-(\d{2})", s)
        if m:
            return dt.date(*map(int, m.groups()))
    return dt.date.today()


def as_list(value) -> list[str]:
    if value is None or value == "":
        return []
    if isinstance(value, (list, tuple)):
        return [str(v).strip() for v in value if str(v).strip()]
    return [s.strip() for s in str(value).split(",") if s.strip()]


def tr_date(d: dt.date) -> str:
    return f"{d.day} {MONTHS_TR[d.month - 1]} {d.year}"


def poster_hue(slug: str) -> int:
    return int(hashlib.md5(slug.encode()).hexdigest()[:4], 16) % 360


MD = markdown.Markdown(extensions=["extra", "sane_lists", "smarty"],
                       extension_configs={"smarty": {"smart_angled_quotes": False}})


def render_md(text: str) -> str:
    MD.reset()
    out = MD.convert(text or "")
    # make YouTube links on their own line into embedded players
    def yt(m):
        vid = m.group(2)
        return (f'<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/{vid}" '
                f'title="YouTube video" loading="lazy" allowfullscreen></iframe></div>')
    out = re.sub(r'<p>(<a href=")?https?://(?:www\.)?(?:youtube\.com/watch\?v=|youtu\.be/)([\w-]{11})[^<"]*'
                 r'(?:">[^<]*</a>)?</p>', yt, out)
    return out


# ------------------------------------------------------------------------ load
def load_site() -> dict:
    site = yaml.safe_load((ROOT / "data" / "site.yml").read_text(encoding="utf-8")) or {}
    url = os.environ.get("URL") or site.get("url") or ""
    site["url"] = url.rstrip("/")
    site["year"] = dt.date.today().year
    return site


def load_posts() -> list[dict]:
    posts = []
    for path in sorted((CONTENT / "posts").glob("*.md")):
        meta, body = read_markdown(path)
        if meta.get("draft"):
            continue
        stem = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", path.stem)
        slug = slugify(meta.get("slug") or stem)
        date = to_date(meta.get("date"), path.stem)
        words = len(re.findall(r"\w+", body))
        rating = meta.get("rating")
        try:
            rating = float(rating) if rating not in (None, "") else None
        except (TypeError, ValueError):
            rating = None
        if rating is not None:
            rating = max(0.0, min(10.0, rating))
        author = str(meta.get("author") or "İÜC-Sinema Kulübü").strip()
        director = str(meta.get("director") or "").strip()
        p = {
            "title": str(meta.get("title") or meta.get("film") or stem),
            "film": str(meta.get("film") or "").strip(),
            "director": director,
            "director_slug": slugify(director) if director else "",
            "year": str(meta.get("year") or "").strip(),
            "country": str(meta.get("country") or "").strip(),
            "genres": as_list(meta.get("genres")),
            "tags": as_list(meta.get("tags")),
            "rating": rating,
            "rating_text": (f"{rating:g}" if rating is not None else ""),
            "poster": str(meta.get("poster") or "").strip(),
            "author": author,
            "author_slug": slugify(author),
            "date": date,
            "date_tr": tr_date(date),
            "summary": str(meta.get("summary") or "").strip(),
            "spoiler": bool(meta.get("spoiler")),
            "slug": slug,
            "url": f"/yazi/{slug}/",
            "html": render_md(body),
            "minutes": max(1, math.ceil(words / 200)),
            "hue": poster_hue(slug),
        }
        if not p["summary"]:
            text = re.sub(r"<[^>]+>", "", p["html"])
            p["summary"] = (text[:180].rsplit(" ", 1)[0] + "…") if len(text) > 180 else text
        p["genre_links"] = [{"name": g, "url": f"/tur/{slugify(g)}/"} for g in p["genres"]]
        p["tag_links"] = [{"name": t, "url": f"/etiket/{slugify(t)}/"} for t in p["tags"]]
        posts.append(p)
    posts.sort(key=lambda p: (p["date"], p["title"]), reverse=True)
    for i, p in enumerate(posts):
        p["newer"] = posts[i - 1] if i > 0 else None
        p["older"] = posts[i + 1] if i + 1 < len(posts) else None
    return posts


def load_pages() -> list[dict]:
    pages = []
    folder = CONTENT / "pages"
    if folder.exists():
        for path in sorted(folder.glob("*.md")):
            meta, body = read_markdown(path)
            slug = slugify(meta.get("slug") or path.stem)
            pages.append({"title": str(meta.get("title") or path.stem), "slug": slug,
                          "url": f"/{slug}/", "html": render_md(body),
                          "menu": meta.get("menu", True)})
    return pages


def load_events() -> list[dict]:
    """Etkinlik albümü: content/events/*.md (yönetici panelinden eklenir)."""
    events = []
    folder = CONTENT / "events"
    if not folder.exists():
        return events
    for path in sorted(folder.glob("*.md")):
        meta, body = read_markdown(path)
        if meta.get("draft"):
            continue
        stem = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", path.stem)
        slug = slugify(meta.get("slug") or stem)
        date = to_date(meta.get("date"), path.stem)
        photos = as_list(meta.get("photos"))
        html_body = render_md(body)
        text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html_body)).strip()
        e = {
            "title": str(meta.get("title") or stem),
            "type": str(meta.get("type") or "").strip(),
            "clubs": as_list(meta.get("clubs")),
            "poster": str(meta.get("poster") or "").strip(),
            "photos": photos,
            "cover": photos[0] if photos else "",
            "date": date,
            "date_tr": tr_date(date),
            "day": date.day,
            "month_tr": MONTHS_TR[date.month - 1],
            "slug": slug,
            "file": path.name,
            "thread": f"etkinlik--{slug}",   # yorum (üye düşünceleri) anahtarı; yazı adlarıyla çakışmaz
            "url": f"/etkinlik/{slug}/",
            "html": html_body,
            "summary": (text[:180].rsplit(" ", 1)[0] + "…") if len(text) > 180 else text,
            "hue": poster_hue("etkinlik-" + slug),
        }
        events.append(e)
    events.sort(key=lambda e: (e["date"], e["title"]), reverse=True)
    for i, e in enumerate(events):
        e["newer"] = events[i - 1] if i > 0 else None
        e["older"] = events[i + 1] if i + 1 < len(events) else None
    return events


def group(posts, key, single=False, prefix=""):
    groups: dict[str, dict] = {}
    for p in posts:
        values = [p[key]] if single else p[key]
        for v in values:
            if not v:
                continue
            s = slugify(v)
            g = groups.setdefault(s, {"name": v, "slug": s, "url": f"/{prefix}/{s}/", "posts": []})
            g["posts"].append(p)
    return sorted(groups.values(), key=lambda g: (-len(g["posts"]), g["name"].translate(TR_MAP).lower()))


# ----------------------------------------------------------------------- write
def write(rel: str, text: str) -> None:
    path = OUT / rel.strip("/")
    if not path.suffix:
        path = path / "index.html"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main() -> None:
    site = load_site()
    posts = load_posts()
    pages = load_pages()
    events = load_events()
    genres = group(posts, "genres", prefix="tur")
    tags = group(posts, "tags", prefix="etiket")
    authors = group(posts, "author", single=True, prefix="yazar")
    directors = group(posts, "director", single=True, prefix="yonetmen")

    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "static", OUT)

    env = Environment(loader=FileSystemLoader(ROOT / "templates"),
                      autoescape=select_autoescape(["html", "xml"]),
                      trim_blocks=True, lstrip_blocks=True)
    css_v = hashlib.sha1((ROOT / "static/css/style.css").read_bytes()).hexdigest()[:10]
    common = {"css_v": css_v, "site": site, "menu_pages": [p for p in pages if p["menu"]],
              "genres": genres, "authors": authors}

    def render(tpl, rel, **ctx):
        write(rel, env.get_template(tpl).render(**common, **ctx))

    render("landing.html", "/", posts=posts, page_title=None)
    render("index.html", "/yazilar/", posts=posts, page_title="Yazılar")
    for tpl, rel, title in [("admin_login.html", "/yonetici/", "Yönetici girişi"),
                            ("admin_signup.html", "/yonetici/kayit/", "Yönetici kaydı"),
                            ("admin_forgot.html", "/yonetici/sifre/", "Şifre yenileme"),
                            ("admin_verify.html", "/yonetici/dogrula/", "Hesap doğrulama"),
                            ("admin_panel.html", "/yonetici/panel/", "Yönetici paneli")]:
        render(tpl, rel, page_title=title, genre_names=GENRES, area="yonetici")
    for tpl, rel, title in [("member_login.html", "/uye/", "Üye girişi"),
                            ("member_signup.html", "/uye/kayit/", "Üye ol"),
                            ("admin_forgot.html", "/uye/sifre/", "Şifre yenileme")]:
        render(tpl, rel, page_title=title, area="uye")
    for p in posts:
        render("post.html", p["url"], post=p, page_title=p["title"])
    for kind, label, items in [("tur", "Tür", genres), ("etiket", "Etiket", tags),
                               ("yazar", "Yazar", authors), ("yonetmen", "Yönetmen", directors)]:
        for g in items:
            render("list.html", g["url"], group=g, kind_label=label, page_title=f"{label}: {g['name']}")
    # etkinlik albümü
    album = [{"src": src, "u": e["url"], "t": e["title"], "d": e["date_tr"], "k": e["type"]}
             for e in events for src in e["photos"]]
    render("events.html", "/etkinlikler/", events=events, album=album, page_title="Etkinlik albümü")
    for e in events:
        render("event.html", e["url"], event=e, page_title=e["title"])
    write("/etkinlikler.json", json.dumps(
        [{"t": e["title"], "s": e["slug"], "u": e["url"], "d": e["date"].isoformat()} for e in events],
        ensure_ascii=False))

    years: dict[int, list] = {}
    for p in posts:
        years.setdefault(p["date"].year, []).append(p)
    render("archive.html", "/arsiv/", years=sorted(years.items(), reverse=True),
           tags=tags, directors=directors, page_title="Arşiv")
    for pg in pages:
        render("page.html", pg["url"], page=pg, page_title=pg["title"])
    write("/404.html", env.get_template("404.html").render(**common, page_title="Sayfa bulunamadı"))

    # search index
    index = [{"t": p["title"], "f": p["film"], "d": p["director"], "y": p["year"], "a": p["author"],
              "g": p["genres"] + p["tags"], "s": p["summary"], "u": p["url"]} for p in posts]
    write("/search.json", json.dumps(index, ensure_ascii=False))

    # RSS feed
    base = site["url"]
    items = []
    for p in posts[:30]:
        when = dt.datetime.combine(p["date"], dt.time(12, 0), tzinfo=dt.timezone(dt.timedelta(hours=3)))
        items.append(
            f"<item><title>{html.escape(p['title'])}</title><link>{base}{p['url']}</link>"
            f"<guid>{base}{p['url']}</guid><pubDate>{format_datetime(when)}</pubDate>"
            f"<dc:creator>{html.escape(p['author'])}</dc:creator>"
            f"<description>{html.escape(p['summary'])}</description></item>")
    feed = ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>'
            f"<title>{html.escape(site.get('title', ''))}</title><link>{base}/yazilar/</link>"
            f"<description>{html.escape(site.get('description', ''))}</description><language>tr</language>"
            + "".join(items) + "</channel></rss>\n")
    write("/feed.xml", feed)
    print(f"Built {len(posts)} posts, {len(pages)} pages, {len(genres)} genres, "
          f"{len(tags)} tags, {len(authors)} authors, {len(events)} events -> {OUT}")


if __name__ == "__main__":
    main()
