"""Validate generated dist/ SEO, metadata, structured data, sitemap, robots and llms.txt."""
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import tomllib
from urllib.parse import unquote, urljoin, urlparse
import xml.etree.ElementTree as ET

BASE = "https://dreamremnant.org"
DIST = Path("dist")
GATED = Path("gated")
NOINDEX_PATHS = {"/journal/", "/progress/", "/unlock/", "/unsubscribe/"}
BOOK = "The-Last-Thing-I-Remember"
GATED_FILES = [f"{BOOK}-and-Dream-Journal.pdf", f"{BOOK}.pdf", f"{BOOK}.epub", f"{BOOK}.mp3", f"{BOOK}.md"]
# Served by netlify/functions/dreamremnant-book.mjs, never from dist/.
GATED_PATHS = {f"/read/{i}/" for i in range(2, 8)} | {"/" + name for name in GATED_FILES}


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.html_lang = None
        self.title = []
        self.in_title = False
        self.meta = []
        self.links = []
        self.imgs = []
        self.anchors = []
        self.headings = []
        self.jsonld = []
        self.in_jsonld = False
        self.jsonld_buf = []

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "html":
            self.html_lang = d.get("lang")
        elif tag == "title":
            self.in_title = True
        elif tag == "meta":
            self.meta.append(d)
        elif tag == "link":
            self.links.append(d)
        elif tag == "a" and d.get("href"):
            self.anchors.append(d["href"])
        elif tag == "img":
            self.imgs.append(d)
        elif tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.headings.append(int(tag[1]))
        elif tag == "script" and d.get("type") == "application/ld+json":
            self.in_jsonld = True
            self.jsonld_buf = []

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        elif tag == "script" and self.in_jsonld:
            self.in_jsonld = False
            self.jsonld.append("".join(self.jsonld_buf))

    def handle_data(self, data):
        if self.in_title:
            self.title.append(data)
        if self.in_jsonld:
            self.jsonld_buf.append(data)


def meta_values(parser, *, name=None, prop=None):
    key = "name" if name else "property"
    val = name or prop
    return [m.get("content", "") for m in parser.meta if m.get(key) == val]


def link_hrefs(parser, rel):
    return [l.get("href", "") for l in parser.links if l.get("rel") == rel]


def url_exists_in_dist(url):
    parsed = urlparse(url)
    if parsed.netloc != urlparse(BASE).netloc:
        return True
    path = unquote(parsed.path)
    if path in GATED_PATHS:
        return True
    if path.endswith("/"):
        target = DIST / path.lstrip("/") / "index.html"
    else:
        target = DIST / path.lstrip("/")
    return target.is_file()


def words(text):
    return " ".join(re.sub(r"[^\w]+", " ", re.sub(r"<[^>]+>|&#?\w+;", " ", text)).lower().split())


def check_gate(errors):
    """Nothing in dist/ may contain the gated chapters or files."""
    sections = Path(BOOK + ".md").read_text(encoding="utf-8").split("\n## ")[1:]
    # Any eight words in a row from a gated chapter count as a leak.
    secret = set()
    for section in sections[1:7]:
        run = words(section.split("\n", 1)[1]).split()
        secret.update(" ".join(run[i:i + 8]) for i in range(len(run) - 7))
    # The open lessons share one safety phrase with chapter 4.
    lesson = words(Path("lessons.py").read_text(encoding="utf-8")).split()
    secret -= {" ".join(lesson[i:i + 8]) for i in range(len(lesson) - 7)}
    hashes = {Path(name).read_bytes() for name in GATED_FILES}
    for path in sorted(p for p in DIST.rglob("*") if p.is_file()):
        rel = "/" + path.relative_to(DIST).as_posix()
        data = path.read_bytes()
        if data in hashes or rel in GATED_PATHS:
            errors.append(f"{rel}: gated file published in dist/")
        if path.suffix in (".html", ".txt", ".xml", ".js", ".json", ".md", ".webmanifest", ".svg", ".css"):
            text = words(data.decode("utf-8")).split()
            if any(" ".join(text[i:i + 8]) in secret for i in range(len(text) - 7)):
                errors.append(f"{rel}: contains text from a gated chapter")
    for name in ("sitemap.xml", "llms.txt", "llms-full.txt"):
        content = (DIST / name).read_text(encoding="utf-8")
        for target in sorted(GATED_PATHS):
            if BASE + target in content:
                errors.append(f"{name}: lists gated {target}")
    worker = (DIST / "sw.js").read_text(encoding="utf-8")
    cached = json.loads(re.search(r"paths=(\[.*?\]);", worker).group(1))
    for target in sorted(GATED_PATHS & set(cached)):
        errors.append(f"sw.js: caches gated {target}")
    for i in range(2, 8):
        gate = GATED / "gate" / f"{i}.html"
        page = GATED / "read" / f"{i}.html"
        if not gate.is_file() or not page.is_file():
            errors.append(f"gated/: chapter {i} was not built")
            continue
        for path in (gate, page):
            if 'content="noindex' not in path.read_text(encoding="utf-8"):
                errors.append(f"{path}: must be noindex")
        text = words(gate.read_text(encoding="utf-8")).split()
        if any(" ".join(text[j:j + 8]) in secret for j in range(len(text) - 7)):
            errors.append(f"{gate}: contains chapter text")
    for name in GATED_FILES:
        if not (GATED / "files" / name).is_file():
            errors.append(f"gated/: {name} was not built")


def check_form(errors, route, raw):
    """Every signup form states the newsletter, and course interest is never ticked."""
    if "data-signup" not in raw:
        return
    for token in (
        "Signing up means you’ll receive the Dream Remnant newsletter.",
        'href="/unsubscribe/"',
        'href="/about/#email-privacy"',
        '<input id="signup-course" type="checkbox">',
    ):
        if token not in raw:
            errors.append(f"{route}: signup form is missing {token!r}")


def main():
    errors = []
    if not DIST.is_dir():
        print("ERROR: dist/ directory not found; run python3 build.py first", file=sys.stderr)
        sys.exit(1)

    html_files = sorted(p for p in DIST.rglob("*.html") if p.name != "404.html")
    titles = {}
    descriptions = {}

    for path in html_files:
        rel = path.relative_to(DIST)
        route = "/" if rel == Path("index.html") else "/" + rel.parent.as_posix() + "/"
        raw = path.read_text(encoding="utf-8")
        if not raw.lower().startswith("<!doctype html>"):
            errors.append(f"{route}: missing <!doctype html>")
        p = PageParser()
        p.feed(raw)
        if p.html_lang != "en":
            errors.append(f"{route}: expected html lang='en', got {p.html_lang!r}")

        check_form(errors, route, raw)

        # Every internal link must resolve, including its fragment.
        for href in p.anchors:
            target = urlparse(urljoin(BASE + route, href))
            if target.netloc != urlparse(BASE).netloc:
                continue
            if not url_exists_in_dist(target.geturl()):
                errors.append(f"{route}: broken internal link {href!r}")
            elif target.fragment and target.path.endswith("/") and target.path not in GATED_PATHS:
                linked = (DIST / target.path.lstrip("/") / "index.html").read_text(encoding="utf-8")
                if f'id="{target.fragment}"' not in linked:
                    errors.append(f"{route}: missing link target {href!r}")

        title = "".join(p.title).strip()
        if not title:
            errors.append(f"{route}: missing <title>")
        elif title in titles:
            errors.append(f"{route}: duplicate <title> with {titles[title]}: {title!r}")
        else:
            titles[title] = route

        descs = meta_values(p, name="description")
        if len(descs) != 1 or not descs[0].strip():
            errors.append(f"{route}: expected 1 non-empty meta description")
        else:
            desc = descs[0].strip()
            if desc in descriptions:
                errors.append(f"{route}: duplicate meta description with {descriptions[desc]}: {desc!r}")
            else:
                descriptions[desc] = route

        canon = link_hrefs(p, "canonical")
        expected_canon = BASE + route
        if canon != [expected_canon]:
            errors.append(f"{route}: expected canonical {expected_canon!r}, got {canon!r}")

        robots = meta_values(p, name="robots")
        if route in NOINDEX_PATHS:
            if not any("noindex" in r for r in robots):
                errors.append(f"{route}: expected noindex meta robots tag")
        else:
            if any("noindex" in r for r in robots):
                errors.append(f"{route}: unexpected noindex on indexable route")

        if len(meta_values(p, name="theme-color")) < 1:
            errors.append(f"{route}: missing theme-color meta tag")

        for prop in ("og:site_name", "og:locale", "og:title", "og:type", "og:url", "og:description", "og:image", "og:image:alt"):
            vals = meta_values(p, prop=prop)
            if not vals or not vals[0].strip():
                errors.append(f"{route}: missing {prop}")
        if meta_values(p, prop="og:url") != [expected_canon]:
            errors.append(f"{route}: og:url does not match canonical")
        for img_url in meta_values(p, prop="og:image"):
            if not img_url.startswith("https://") or not url_exists_in_dist(img_url):
                errors.append(f"{route}: invalid or missing og:image {img_url!r}")

        for name in ("twitter:card", "twitter:title", "twitter:description", "twitter:image", "twitter:image:alt"):
            vals = meta_values(p, name=name)
            if not vals or not vals[0].strip():
                errors.append(f"{route}: missing {name}")

        for rel_name in ("icon", "apple-touch-icon", "manifest", "author"):
            hrefs = link_hrefs(p, rel_name)
            if not hrefs:
                errors.append(f"{route}: missing link rel={rel_name}")
            for h in hrefs:
                if not url_exists_in_dist(BASE + h):
                    errors.append(f"{route}: broken {rel_name} href {h!r}")

        if not p.jsonld:
            errors.append(f"{route}: missing JSON-LD")
        for blob in p.jsonld:
            try:
                data = json.loads(blob)
                if "@context" not in data or "@graph" not in data:
                    errors.append(f"{route}: JSON-LD missing @context or @graph")
            except json.JSONDecodeError as exc:
                errors.append(f"{route}: invalid JSON-LD: {exc}")

        if p.headings.count(1) != 1:
            errors.append(f"{route}: expected exactly one <h1>, got {p.headings.count(1)}")
        for prev, curr in zip(p.headings, p.headings[1:]):
            if curr > prev + 1:
                errors.append(f"{route}: skipped heading level h{prev} -> h{curr}")

        for img in p.imgs:
            if "alt" not in img:
                errors.append(f"{route}: img missing alt attribute: {img}")
            if not img.get("width") or not img.get("height"):
                errors.append(f"{route}: img missing width/height: {img}")

    check_gate(errors)
    for path in sorted(GATED.glob("gate/*.html")):
        check_form(errors, str(path), path.read_text(encoding="utf-8"))

    # Validate 404.html
    p404 = DIST / "404.html"
    if not p404.is_file():
        errors.append("404.html missing from dist/")
    else:
        parsed404 = PageParser()
        parsed404.feed(p404.read_text(encoding="utf-8"))
        if not any("noindex" in r for r in meta_values(parsed404, name="robots")):
            errors.append("404.html missing noindex")

    # Validate site.webmanifest
    manifest_path = DIST / "site.webmanifest"
    if not manifest_path.is_file():
        errors.append("site.webmanifest missing from dist/")
    else:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for icon in manifest.get("icons", []):
            src = icon.get("src", "")
            if not url_exists_in_dist(BASE + src):
                errors.append(f"site.webmanifest icon not found in dist/: {src}")

    # Validate sitemap.xml
    sitemap_path = DIST / "sitemap.xml"
    if not sitemap_path.is_file():
        errors.append("sitemap.xml missing from dist/")
    else:
        tree = ET.parse(sitemap_path)
        root = tree.getroot()
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        locs = [el.text for el in root.findall("s:url/s:loc", ns)]
        if not locs:
            errors.append("sitemap.xml has no <loc> entries")
        for url_el in root.findall("s:url", ns):
            loc = url_el.findtext("s:loc", default="", namespaces=ns)
            lm = url_el.findtext("s:lastmod", default="", namespaces=ns)
            if not loc.startswith(BASE + "/"):
                errors.append(f"sitemap.xml non-canonical loc: {loc!r}")
            elif not url_exists_in_dist(loc):
                errors.append(f"sitemap.xml target missing in dist/: {loc!r}")
            path_only = urlparse(loc).path
            if path_only in NOINDEX_PATHS:
                errors.append(f"sitemap.xml includes noindex route: {path_only}")
            if lm and not re.match(r"^\d{4}-\d{2}-\d{2}$", lm):
                errors.append(f"sitemap.xml invalid lastmod {lm!r} for {loc}")

    # Validate robots.txt
    robots_path = DIST / "robots.txt"
    if not robots_path.is_file():
        errors.append("robots.txt missing from dist/")
    else:
        robots_txt = robots_path.read_text(encoding="utf-8")
        if f"Sitemap: {BASE}/sitemap.xml" not in robots_txt:
            errors.append("robots.txt missing canonical Sitemap directive")

    # Validate humans.txt
    humans_path = DIST / "humans.txt"
    if not humans_path.is_file():
        errors.append("humans.txt missing from dist/")
    else:
        humans_txt = humans_path.read_text(encoding="utf-8")
        for token in (
            "/* TEAM */",
            "/* SITE */",
            "Nathaniel Houk",
            "Epsilon Records",
            "Amsterdam, Netherlands",
            "hello@epsilonrecords.com",
            "Language: English",
            "Doctype: HTML5",
            "Standards: HTML5, CSS3, JavaScript",
        ):
            if token not in humans_txt:
                errors.append(f"humans.txt missing {token!r}")

    # Validate llms.txt & llms-full.txt
    llms_path = DIST / "llms.txt"
    if not llms_path.is_file():
        errors.append("llms.txt missing from dist/")
    else:
        llms_txt = llms_path.read_text(encoding="utf-8")
        if not llms_txt.startswith("# Dream Remnant\n"):
            errors.append("llms.txt must start with '# Dream Remnant'")
        if "\n> " not in llms_txt:
            errors.append("llms.txt missing blockquote summary")
        for target in re.findall(r"\]\((https://dreamremnant\.org/[^)]*)\)", llms_txt):
            if not url_exists_in_dist(target):
                errors.append(f"llms.txt broken canonical link: {target}")

    llms_full_path = DIST / "llms-full.txt"
    if not llms_full_path.is_file() or llms_full_path.stat().st_size < 1000:
        errors.append("llms-full.txt missing or unexpectedly small")

    # Validate netlify.toml security headers & redirect
    netlify = tomllib.loads(Path("netlify.toml").read_text(encoding="utf-8"))
    header_keys = set()
    for block in netlify.get("headers", []):
        if block.get("for") == "/*":
            header_keys.update(block.get("values", {}).keys())
    for required in (
        "Strict-Transport-Security",
        "Content-Security-Policy",
        "Referrer-Policy",
        "X-Content-Type-Options",
        "X-Frame-Options",
        "Permissions-Policy",
    ):
        if required not in header_keys:
            errors.append(f"netlify.toml missing /* header: {required}")

    if errors:
        print("SEO validation FAILED:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)

    print(
        f"SEO validation PASSED: {len(html_files)} HTML pages, "
        f"{len(locs)} sitemap URLs, unique titles/descriptions, "
        "JSON-LD, OG/Twitter, manifest, robots.txt, humans.txt, llms.txt, llms-full.txt, netlify.toml"
    )


if __name__ == "__main__":
    main()
