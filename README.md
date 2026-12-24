# The Last Thing I Remember

By Nathaniel Houk

<a href="The-Last-Thing-I-Remember-Cover.png"><img src="The-Last-Thing-I-Remember-Cover.png" width="180" alt="The Last Thing I Remember by Nathaniel Houk"/></a>

**[Read chapter 1](https://dreamremnant.org/read/1/)** · **[Get the full book](https://dreamremnant.org/book/)**, free with the Dream Remnant newsletter: chapters 2 to 7, PDF, EPUB and audiobook.

The PDF with the fillable journal has the seven chapters and reading notes first. The daily routine is on page 10 and the weekly review on page 11, followed by a page for each of seven mornings.

## Start tomorrow morning

Save a private copy of the combined PDF or the [standalone journal](Dream-Journal.pdf) outside this repository. Open it in a PDF reader that saves form entries. Follow the [daily routine](Dream-Journal.md) after your usual wake-up. Leave the master blank.

## Standalone book editions

A short practical guide adapted from [Lucid Dreaming](Lucid%20Dreaming.pptx). The station story and daytime rehearsal were written for this edition. The reading notes explain the research limits.

- Ebook (EPUB)
- 6 × 9 inch print edition (PDF)
- Audiobook of the seven chapters (MP3) with synthetic narration using Piper and the US English Lessac medium voice. The reading notes appear in the text editions.

Maintainers edit the manuscript in `The-Last-Thing-I-Remember.md`.

## Related case study

[The Single Halting Code: A Case Study in Continuous Lucid Dreaming](The-Single-Halting-Code.pdf) by Nathaniel Houk (PDF, 6 pages)

Houk presents a personal case report and proposes a model for continuous lucid dreaming. The continuity he describes is self-reported.

## Website

Published at [dreamremnant.org](https://dreamremnant.org/) via Netlify (`python3 build.py` → `dist/`, plus the signup and reader functions in `netlify/`). Generated discovery artifacts include `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`, and `/site.webmanifest`.

```sh
python3 build.py
python3 validate_seo.py
npm ci && npm test
```

See [MAINTENANCE.md](MAINTENANCE.md) for deployment, domain, and Playwright browser test instructions.
