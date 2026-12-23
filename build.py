"""Generate crawlable pages and copy only explicitly published materials."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
from urllib.parse import quote
from html import escape
from lessons import lessons, days, sources

# Keep previews and local builds canonical to the public site.
base = "https://dreamremnant.org"
site_name = "Dream Remnant"
og_image = base + "/social.jpg"
og_image_alt = "Dream Remnant — A field guide to lucid dreaming"
author_id = base + "/#author"
website_id = base + "/#website"
author_ref = {"@type": "Person", "@id": author_id, "name": "Nathaniel Houk", "url": base + "/about/"}
noindex_paths = {"/journal/", "/progress/"}
out = Path("dist")
shutil.copytree("web", out, dirs_exist_ok=True)
book = "The-Last-Thing-I-Remember"
files = {
    book+"-and-Dream-Journal.pdf": "Book with fillable journal · PDF",
    book+".epub": "Ebook · EPUB",
    book+".pdf": "Print edition · PDF",
    book+".mp3": "Audiobook · MP3",
    book+".md": "Manuscript · Markdown",
    book+"-Cover.png": "Original cover · PNG",
    "Dream-Journal.pdf": "Seven-morning journal · PDF",
    "Dream-Journal.md": "Journal template · Markdown",
    "Lucid Dreaming.pptx": "Lucid Dreaming · PowerPoint",
    "Lucid Dreaming.key": "Lucid Dreaming · Keynote",
    "The-Single-Halting-Code.pdf": "The Single Halting Code · PDF",
}
for name in files:
    shutil.copyfile(name, out/name)

def git_lastmod(*paths):
    try:
        res = subprocess.run(
            ["git", "log", "-1", "--format=%cs", "--", *paths],
            capture_output=True, text=True, check=False,
        )
        return res.stdout.strip()
    except OSError:
        return ""

site_lastmod = git_lastmod("build.py", "lessons.py", "web/style.css")
lessons_lastmod = git_lastmod("lessons.py", "build.py") or site_lastmod
book_lastmod = git_lastmod(book + ".md", "build.py") or site_lastmod

nav = {"learn":"Lessons","practice":"30-day practice","library":"Library","progress":"My progress"}
routes = []
sitemap_entries = []
llms_sections = {"course": [], "book": [], "other": []}
brand = '<a class="brand" href="/"><img src="/mark.svg" width="44" height="44" alt="">Dream Remnant</a>'
safe = """<aside><strong>Sleep comes first.</strong> Keep your usual sleep schedule. Skip overnight alarms and waking reality tests. Pause if you feel distressed, confused or less rested. <a href="/learn/7/">When to seek help</a></aside>"""

def breadcrumbs(items):
    return {
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": idx, "name": name, "item": base + path}
            for idx, (name, path) in enumerate(items, 1)
        ],
    }

def json_ld_script(graph):
    payload = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)
    return payload.replace("<", "\\u003c")

def attr(value):
    return escape(value, quote=True)

def page(
    path,
    title,
    description,
    body,
    kind="WebPage",
    *,
    og_type="website",
    lastmod=site_lastmod,
    crumbs=None,
    extra_graph=None,
    llms_group="other",
):
    url = base + path
    full_title = f"{title} — {site_name}"
    noindex = path in noindex_paths
    routes.append(path)
    if not noindex:
        sitemap_entries.append((path, lastmod))
        if llms_group in llms_sections:
            llms_sections[llms_group].append(f"- [{title}]({url}): {description}")
    folder = out / path.strip("/")
    folder.mkdir(exist_ok=True, parents=True)
    links = "".join(f'<a href="/{p}/"'+(' aria-current="page"' if path.startswith('/'+p+'/') else '')+f'>{t}</a>' for p,t in nav.items())
    website_entity = {
        "@type": "WebSite",
        "@id": website_id,
        "name": site_name,
        "alternateName": "A field guide to lucid dreaming",
        "url": base + "/",
        "description": "Learn to recognize a dream, keep a private dream journal and explore the science of sleep with a free 30-day practice.",
        "inLanguage": "en",
        "author": {"@id": author_id},
    }
    if path == "/":
        graph = [website_entity, author_ref]
    else:
        entity = {
            "@type": kind,
            "name": title,
            "description": description,
            "url": url,
            "image": og_image,
            "inLanguage": "en",
            "isPartOf": {"@id": website_id},
        }
        if kind == "Book" or kind == "Chapter":
            entity["author"] = {"@id": author_id}
        if extra_graph:
            graph = list(extra_graph)
            if crumbs:
                graph.append(breadcrumbs(crumbs))
        else:
            graph = [entity]
            if crumbs:
                graph.append(breadcrumbs(crumbs))
    robots_meta = '<meta name="robots" content="noindex, follow">' if noindex else ""
    hero_preload = (
        '<link rel="preload" href="/railway.webp" as="image" type="image/webp" fetchpriority="high">'
        if path == "/" else ""
    )
    (folder/"index.html").write_text(f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(full_title)}</title><link rel="canonical" href="{attr(url)}">
{robots_meta}<meta name="description" content="{attr(description)}">
<meta name="theme-color" content="#081524" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#faf5eb" media="(prefers-color-scheme: light)">
<meta property="og:site_name" content="{attr(site_name)}"><meta property="og:locale" content="en_US">
<meta property="og:title" content="{attr(full_title)}"><meta property="og:type" content="{attr(og_type)}">
<meta property="og:url" content="{attr(url)}"><meta property="og:description" content="{attr(description)}">
<meta property="og:image" content="{attr(og_image)}"><meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{attr(og_image_alt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{attr(full_title)}">
<meta name="twitter:description" content="{attr(description)}"><meta name="twitter:image" content="{attr(og_image)}">
<meta name="twitter:image:alt" content="{attr(og_image_alt)}">
<link rel="icon" href="/favicon.ico" type="image/x-icon">
<link rel="icon" href="/mark.svg" type="image/svg+xml" sizes="any">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="author" href="/humans.txt" type="text/plain">
<link rel="preload" href="/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
{hero_preload}
<script type="application/ld+json">{json_ld_script(graph)}</script>
<script src="/theme.js"></script><link rel="stylesheet" href="/style.css"><script defer src="/app.js"></script></head>
<body><a class="skip" href="#main">Skip to content</a>
<header><div class="wrap bar">{brand}<nav id="nav" aria-label="Main">{links}</nav>
<button id="theme" aria-label="Toggle light and dark mode">☼</button>
<a class="journal" href="/journal/"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18m3-13h6m-6 4h4"/></svg>Journal</a>
<button id="menu" aria-label="Menu" aria-controls="nav" aria-expanded="false">☰</button></div></header>
<main id="main"><div id="warning" role="alert"></div>{body}</main>
<footer><div class="wrap bar">{brand}<a href="/about/">About &amp; privacy</a><a href="/library/#research">Research</a><a href="/journal/">Dream journal</a></div></footer></body></html>""", encoding="utf-8")

def intro(label,title,desc):
    return f'<div class="wrap inner"><div class="eyebrow">{label}</div><h1>{title}</h1><p class="lead">{desc}</p>'

def rows(items, tag="h3"):
    return ''.join(f'<a class="row" href="/learn/{i}/"><span>{i:02}</span><div><{tag}>{l[0]}</{tag}>{l[1]}</div><b data-lesson="{i}">↗</b></a>' for i,l in enumerate(items,1))

def references(indices):
    return ''.join(f'<p><a href="{sources[i][1]}">{sources[i][0]} ↗</a></p>' for i in indices)

feature = f"""<section class="feature"><a href="/read/1/"><img src="/book.webp" width="225" height="338" loading="lazy" decoding="async" alt="The Last Thing I Remember by Nathaniel Houk"></a><div>
<div class="eyebrow">The field guide · Nathaniel Houk</div><h2>The Last Thing<br>I Remember</h2>
<p>A folded ticket. A familiar address. A train pulling into your kitchen. Follow one dream through seven short chapters.</p>
<div class="actions"><a class="btn" data-reader href="/read/1/">Read the book →</a><a href="/library/#listen">Listen to the audiobook</a></div></div></section>"""

page("/", "A field guide to lucid dreaming", "Learn to recognize a dream, keep a private dream journal and explore the science of sleep with a free 30-day practice.",
"""<section class="hero"><div class="wrap"><div class="eyebrow">A field guide to lucid dreaming</div>
<h1>Know when<br>you’re <em>dreaming.</em></h1>
<p>Explore the science of lucid dreaming, remember more of your nights, and build a gentle practice that protects your sleep.</p>
<div class="actions"><a id="begin" class="btn" href="/learn/1/">Start learning <span>→</span></a><a class="secondary" href="/practice/">Explore the 30-day practice</a></div>
</div></section><div class="wrap home"><div class="eyebrow">The lessons</div>
<div class="between"><h2>Begin with awareness</h2><a href="/learn/">All 8 lessons →</a></div>"""+rows(lessons[:3])+feature+safe+'</div>',"WebSite")

course_entity = {
    "@type": "Course",
    "@id": base + "/learn/#course",
    "name": "Lucid dreaming lessons",
    "description": "Eight free lessons on lucidity, sleep research and dream recall.",
    "url": base + "/learn/",
    "inLanguage": "en",
    "isAccessibleForFree": True,
    "provider": {"@id": author_id},
    "hasPart": [
        {"@type": "LearningResource", "name": l[0], "url": f"{base}/learn/{i}/"}
        for i, l in enumerate(lessons, 1)
    ],
}
page(
    "/learn/",
    "Lucid dreaming lessons",
    "Eight free lessons on lucidity, sleep research and dream recall.",
    intro("The course · 8 lessons","Learning to notice","Read at your own pace. Each lesson includes a short exercise, a question and the sources behind it.")+safe+rows(lessons, "h2")+"</div>",
    "Course",
    lastmod=lessons_lastmod,
    crumbs=[("Home", "/"), ("Lessons", "/learn/")],
    extra_graph=[course_entity, author_ref],
    llms_group="course",
)

for i,(title,desc,copy,exercise,q,right,wrong,refs) in enumerate(lessons,1):
    answers=[right,wrong] if i in (2,3,6,8) else [wrong,right]
    choices=''.join(f'<button data-answer="{int(a==right)}">{a}</button>' for a in answers)
    nxt=f'/learn/{i+1}/' if i<len(lessons) else '/progress/'
    lesson_entity = {
        "@type": ["LearningResource", "Article"],
        "headline": title,
        "name": title,
        "description": desc,
        "url": f"{base}/learn/{i}/",
        "image": og_image,
        "inLanguage": "en",
        "isAccessibleForFree": True,
        "author": {"@id": author_id},
        "isPartOf": {"@type": "Course", "@id": base + "/learn/#course", "name": "Lucid dreaming lessons", "url": base + "/learn/"},
        "position": i,
    }
    page(
        f"/learn/{i}/",
        title,
        desc,
        intro(f'<a href="/learn/">Lessons</a> / {i:02} of 08',title,desc)+
         '<article>'+''.join(f'<p>{p}</p>' for p in copy.split('\n\n'))+
         f"""<aside><h2>Try it on paper</h2>{exercise}</aside>
         <section class="quiz" data-quiz="{i}"><h2>{q}</h2>{choices}<p role="status"></p></section>
         <h2 class="sub">Further reading</h2>{references(refs)}<a class="btn" href="{nxt}">{'Next lesson' if i<8 else 'See progress'} →</a></article></div>""",
        og_type="article",
        lastmod=lessons_lastmod,
        crumbs=[("Home", "/"), ("Lessons", "/learn/"), (title, f"/learn/{i}/")],
        extra_graph=[lesson_entity, author_ref],
        llms_group="course",
    )

page(
    "/practice/",
    "30-day practice",
    "A sleep-friendly month of writing and reflection.",
    intro("A month of observation","30-day practice","Start any morning. Take a minute or two after normal waking or during the day. Missed a day? Pick up where you left off. Check a day when you finish.")+safe+
'<div class="between"><h2 id="count">Your month</h2><a href="/journal/">Open journal →</a></div>'+
''.join(f'<label class="day" id="day{i}"><input type="checkbox" value="{i}"><strong>Day {i:02}</strong>{d}</label>' for i,d in enumerate(days,1))+
"""<aside><h3>Optional calendar reminder</h3><p>Download and import a daily calendar event for the next 30 days. Choose a daytime hour after you normally wake. Notifications depend on your calendar settings. Remove the series there to stop.</p>
<label>Local time <input id="time" type="time" min="09:00" max="18:00" value="12:00" required></label> <button id="calendar">Download .ics</button></aside></div>""",
    lastmod=lessons_lastmod,
    crumbs=[("Home", "/"), ("30-day practice", "/practice/")],
    llms_group="course",
)

book_entity = {
    "@type": "Book",
    "@id": base + "/read/1/#book",
    "name": "The Last Thing I Remember",
    "author": {"@id": author_id},
    "url": base + "/read/1/",
    "image": base + "/" + book + "-Cover.png",
    "inLanguage": "en",
    "isAccessibleForFree": True,
}
page(
    "/library/",
    "Library",
    "Read, listen to or download Nathaniel Houk’s lucid dreaming materials and explore primary studies.",
    intro("Books, audio &amp; research","The library","Read online or keep a copy. All editions and worksheets are free.")+feature+
f"""<section id="listen"><h2>Listen to the book</h2><p>Seven chapters · Synthetic narration using Piper, US English Lessac medium. Reading notes are in the text editions. Playback position saves on this device.</p>
<audio controls preload="metadata" src="/{book}.mp3"></audio><label>Speed <select id="speed"><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option><option>2</option></select> ×</label> <button id="back">−15 seconds</button> <button id="forward">+15 seconds</button></section>
<h2>Downloads</h2><p>Save fillable PDFs locally and open in a reader that saves form entries. The original slides and case report are archival materials. Follow the course’s sleep guidance for practice.</p>"""+
''.join(f'<a class="download" href="/{quote(n)}" download>{label} ↓</a>' for n,label in files.items())+
"""<section id="research"><div class="eyebrow">Case study · personal self-report</div><h2>The Single Halting Code</h2><p>Nathaniel Houk describes continuous lucid dreaming and proposes a model for it. The reported continuity is personal testimony. The proposed mechanism remains speculative and has no independent verification here.</p><a href="/The-Single-Halting-Code.pdf">Read the case study (PDF) ↗</a></section><h2>Research &amp; guidance</h2>"""+references(range(len(sources)))+"</div>",
    crumbs=[("Home", "/"), ("Library", "/library/")],
    extra_graph=[
        {
            "@type": "CollectionPage",
            "name": "Library",
            "description": "Read, listen to or download Nathaniel Houk’s lucid dreaming materials and explore primary studies.",
            "url": base + "/library/",
            "image": og_image,
            "inLanguage": "en",
            "isPartOf": {"@id": website_id},
        },
        book_entity,
        author_ref,
    ],
    llms_group="other",
)

chapters=Path(book+".md").read_text(encoding="utf-8").split("\n## ")[1:]
for i,chapter in enumerate(chapters,1):
    title,copy=chapter.split("\n",1)
    chapter_desc = (
        "Notes and further reading for The Last Thing I Remember by Nathaniel Houk."
        if i == len(chapters)
        else f"Section {i} of {len(chapters)} in The Last Thing I Remember by Nathaniel Houk: {title}."
    )
    toc=''.join(f'<a href="/read/{j}/">{j} · {c.splitlines()[0]}</a>' for j,c in enumerate(chapters,1))
    paragraphs=''.join(f'<p><a href="{p}">{p}</a></p>' if p.startswith('https://') else f'<p>{escape(p)}</p>' for p in copy.strip().split('\n\n'))
    prev=f"/read/{i-1}/" if i>1 else "/library/"
    nxt=f"/read/{i+1}/" if i<len(chapters) else "/library/"
    chapter_entity = {
        "@type": "Chapter",
        "name": title,
        "headline": title,
        "description": chapter_desc,
        "url": f"{base}/read/{i}/",
        "image": base + "/" + book + "-Cover.png",
        "inLanguage": "en",
        "position": i,
        "isAccessibleForFree": True,
        "author": {"@id": author_id},
        "isPartOf": {"@type": "Book", "@id": base + "/read/1/#book", "name": "The Last Thing I Remember", "url": base + "/read/1/"},
    }
    page(
        f"/read/{i}/",
        title,
        chapter_desc,
        intro("The Last Thing I Remember · Nathaniel Houk",title,"A practical guide to lucid dreaming")+
         f"""<article data-chapter="{i}"><div class="between"><details><summary>Contents · {i} / {len(chapters)}</summary>{toc}</details><button id="bookmark">Bookmark</button></div>{paragraphs}
         <div class="between"><a href="{prev}">← Back</a><a class="btn" href="{nxt}">{'Continue' if i<len(chapters) else 'Library'} →</a></div></article></div>""",
        "Chapter",
        og_type="book",
        lastmod=book_lastmod,
        crumbs=[("Home", "/"), ("Library", "/library/"), (title, f"/read/{i}/")],
        extra_graph=[chapter_entity, author_ref],
        llms_group="book",
    )

page(
    "/about/",
    "About and privacy",
    "About Nathaniel Houk, Dream Remnant and your local data.",
    intro("About Dream Remnant","An ordinary morning","Free to read, with no account or subscription.")+
"""<article><h2>Nathaniel Houk</h2><p>Houk is the author of <em>The Last Thing I Remember</em>, a practical guide adapted from the Lucid Dreaming presentation, and <em>The Single Halting Code</em>, a personal case report. His guide begins with a small question. What do you remember, and when did you know it?</p>
<p>The approach here follows the guide’s distinction between an experience and the explanation that comes later. A fragment deserves space on the page. A theory deserves a test. Sleep takes priority over both.</p><a href="https://github.com/natehouk/lucid-dreaming">Public source materials ↗</a>
<h2>Privacy on this device</h2><p>This site uses browser storage for entries, preferences, reading position, bookmarks and course activity. Statistics are calculated here. No tracking pixels, third-party analytics or journal uploads. The host, Netlify, receives normal page and file requests including IP addresses. External links have separate policies.</p>
<p>Storage is unencrypted and visible to anyone using this browser profile. Private windows, clearing data and browser storage limits can erase it. Export regularly to a secure location. Calendar reminders contain no entries. To reset everything, clear this site’s data in browser settings and remove downloaded copies separately.</p>
<h2>Educational use</h2><p>This guide provides education only. It cannot diagnose or treat health conditions. Talk with a clinician about individual concerns.</p>"""+safe+"</article></div>",
    "AboutPage",
    crumbs=[("Home", "/"), ("About and privacy", "/about/")],
    extra_graph=[
        {
            "@type": "AboutPage",
            "name": "About and privacy",
            "description": "About Nathaniel Houk, Dream Remnant and your local data.",
            "url": base + "/about/",
            "image": og_image,
            "inLanguage": "en",
            "mainEntity": {"@id": author_id},
            "isPartOf": {"@id": website_id},
        },
        author_ref,
    ],
    llms_group="other",
)

page(
    "/progress/",
    "My progress",
    "Your local reading, practice and recall summary.",
    intro("On this device","My progress","Answer a lesson question correctly to complete it. Progress stays in this browser.")+'<section id="progress"></section><div id="stats"></div></div>',
    "WebApplication",
    crumbs=[("Home", "/"), ("My progress", "/progress/")],
    llms_group=None,
)

page(
    "/journal/",
    "Dream journal",
    "Record dream memories privately in this browser.",
    intro("On this device","Dream journal","One record per morning. Entries stay in this browser, unencrypted. Anyone using this profile can read them. Export before clearing site data.")+
"""<div class="actions"><button id="new" class="btn">New morning ＋</button><button id="export">Export JSON</button><button id="import">Import JSON</button><input id="file" type="file" accept=".json" hidden></div>
<p id="notice" role="status"></p><form id="entry" hidden autocomplete="off">
<label>Morning date<input type="date" name="date" required></label>
<label>Title<input name="title" maxlength="120"></label>
<label>Recall<select name="recall"><option>Fragment</option><option>Scene</option><option>Multiple scenes</option><option>None</option></select></label>
<label>Knew you were dreaming?<select name="lucid"><option>Unsure</option><option>Yes</option><option>No</option></select></label>
<label>Rested?<select name="rest"><option>Unsure</option><option>Yes</option><option>Partly</option><option>No</option></select></label>
<label>What do you remember?<textarea name="memory" maxlength="10000" rows="5"></textarea></label>
<label>Later thoughts<textarea name="thoughts" maxlength="5000"></textarea></label>
<label>Tags, separated by commas<input name="tags" maxlength="300" placeholder="rain, train, waiting"></label>
<button class="btn">Save morning</button> <button type="button" id="cancel">Cancel</button></form>
<div id="stats"></div><label>Search entries<input id="search" type="search"></label><section id="entries"></section></div>""",
    "WebApplication",
    crumbs=[("Home", "/"), ("Dream journal", "/journal/")],
    llms_group=None,
)

download_lines = [f"- [{label}]({base}/{quote(n)})" for n, label in files.items()]
llms_txt = f"""# Dream Remnant

> A sleep-first, evidence-aware field guide to lucid dreaming by Nathaniel Houk. Free to read, with no account, subscription, tracking or journal uploads.

Audience: People curious about lucid dreaming who want practical morning recall habits, primary research context, and a gentle 30-day practice that protects normal sleep.

Safety & privacy: Educational use only; not medical advice. Journal entries, progress, bookmarks and audio position stay locally in the user's browser storage.

## Overview & Key Pages

{chr(10).join(llms_sections["other"])}

## Course & 30-Day Practice

{chr(10).join(llms_sections["course"])}

## Book: The Last Thing I Remember

{chr(10).join(llms_sections["book"])}

## Downloads

{chr(10).join(download_lines)}

## Full Text & Source

- [Complete plain-text guide (llms-full.txt)]({base}/llms-full.txt): Lessons, 30-day prompts, manuscript and journal template.
- [Source repository](https://github.com/natehouk/lucid-dreaming): Public source materials, scripts and editions.

## Optional

- [Dream journal]({base}/journal/): Private browser-local morning journal (noindex client-side tool).
- [My progress]({base}/progress/): Local reading, practice and recall summary (noindex client-side tool).
"""
(out / "llms.txt").write_text(llms_txt, encoding="utf-8")

llms_full_parts = [
    "# Dream Remnant — Full Guide",
    "",
    "> A sleep-first, evidence-aware field guide to lucid dreaming by Nathaniel Houk.",
    "",
    f"Canonical site: {base}/",
    "Source repository: https://github.com/natehouk/lucid-dreaming",
    "",
    "## Lessons",
    "",
]
for i, (title, desc, copy, exercise, q, right, wrong, refs) in enumerate(lessons, 1):
    llms_full_parts.extend([
        f"### {i}. {title}",
        "",
        f"URL: {base}/learn/{i}/",
        "",
        desc,
        "",
        copy,
        "",
        f"**Try it on paper:** {exercise}",
        "",
    ])
llms_full_parts.extend(["## 30-day practice", "", f"URL: {base}/practice/", ""])
for i, d in enumerate(days, 1):
    llms_full_parts.append(f"- Day {i:02}: {d}")
llms_full_parts.extend([
    "",
    Path(book + ".md").read_text(encoding="utf-8").strip(),
    "",
    Path("Dream-Journal.md").read_text(encoding="utf-8").strip(),
    "",
])
(out / "llms-full.txt").write_text("\n".join(llms_full_parts), encoding="utf-8")

sitemap_items = []
for r, lm in sitemap_entries:
    lastmod_tag = f"<lastmod>{lm}</lastmod>" if lm else ""
    sitemap_items.append(f"<url><loc>{base}{r}</loc>{lastmod_tag}</url>")
(out / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + "".join(sitemap_items)
    + "</urlset>\n",
    encoding="utf-8",
)

robots_txt = f"""# Dream Remnant — public educational content
# Guide for AI systems: {base}/llms.txt
User-agent: *
Allow: /

# Explicitly allow AI search and assistant crawlers for public reading pages
User-agent: OAI-SearchBot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

Sitemap: {base}/sitemap.xml
"""
(out / "robots.txt").write_text(robots_txt, encoding="utf-8")

paths=routes+['/'+p.name for p in Path("web").iterdir() if p.suffix in (".svg",".css",".woff2",".webp",".js") and p.name!="sw.js"]
version=hashlib.sha256(b''.join((out/p.lstrip('/')/('index.html' if p.endswith('/') else '')).read_bytes() for p in paths)+(out/'sw.js').read_bytes()).hexdigest()[:16]
(out/"sw.js").write_text(f'const version="dream-{version}", paths={json.dumps(paths)};\n'+(out/"sw.js").read_text())
