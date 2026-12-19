<h1 align="center">
  <a href="https://jett-wu.github.io/TextCount/"><img src="docs/textcount-banner.svg" width="1200" alt="TextCount"></a>
</h1>

<p align="center">Live demo: <a href="https://jett-wu.github.io/TextCount/"><strong>https://jett-wu.github.io/TextCount/</strong></a></p>

<p align="center">
  <strong>A word and character counter for Chinese and English.</strong><br>
  <a href="#counting-rules">Counting rules</a> · <a href="README.zh-CN.md">简体中文</a>
</p>

Paste a draft or open a PDF, DOCX or DOC file in your browser. Select a passage to compare it with the full text. Both counts update when you change the rules.

<p align="center">
  <a href="docs/screenshot.png"><picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/phone-dark.png">
    <source media="(max-width: 600px)" srcset="docs/phone.png">
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
    <img src="docs/screenshot.png" width="1100" alt="A highlighted log entry with counts for the selection and the full text side by side">
  </picture></a><br>
  <sub>The selection has 15 words (3 Han characters, 10 English words and 2 numbers) and 61 characters including spaces.</sub>
</p>

## Counting rules

Paste `你好 AI 2026!` and click **Words** at the top to switch between counting rules.

| Measure | Count | What counts |
| --- | ---: | --- |
| Mixed | **4** | Two Han characters, one English word and one number |
| Han characters | 2 | 你 and 好 |
| English words | 1 | AI is one run of Latin letters |
| Characters without spaces | 9 | Letters, Han characters, digits and the exclamation mark |
| Characters with spaces | 11 | The same nine characters plus two spaces |

By default, the mixed count includes numbers and skips punctuation. You can toggle each separately. Every non-blank line counts as a paragraph, even when it wraps on screen.

## Check the original text

- **Find a phrase.** Highlight a phrase on one line, open **Find** and choose **Find selection**. Track multiple phrases, count every match and step through the first 500 per phrase.
- **Check punctuation.** Open **Symbols** to see variants such as `,` and `，` together and jump to them in the text.
- **Explore the text.** In **Insights**, click a paragraph, a ranked term or a word in the [cloud](docs/word-cloud.png) to find it in the draft. Export the cloud as SVG or PNG (3000 px on the long edge).

Choose English, Simplified Chinese, Japanese, Spanish or French. The theme follows your system unless you choose light or dark.

<details>
<summary><strong>File import and privacy</strong></summary>

Files can be up to 50 MiB. PDFs need a text layer. Scanned images require separate OCR. DOCX and Word 97–2003 DOC imports include body text and tables. Older DOC files can include revisions. TextCount asks before replacing existing text.

Your text and files stay in your browser. TextCount keeps drafts out of the URL and saves only language, theme and counting preferences. Copy your work before refreshing. Parsers, the word cloud and worker scripts load from this site on demand. The host may keep standard access logs.

</details>

<details>
<summary><strong>Local development</strong></summary>

Use Node 24 and npm.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Preview at <http://127.0.0.1:4173/TextCount/>. The deployment path `/TextCount/` is case-sensitive.

The [counting engine](src/core/count.ts) runs independently of the UI. Long documents use a Web Worker when available. Changing rules reuses the counts. The browser can still pause when it first lays out a million characters.

</details>

[MIT](LICENSE) · [![CI](https://github.com/Jett-Wu/TextCount/actions/workflows/ci.yml/badge.svg)](https://github.com/Jett-Wu/TextCount/actions/workflows/ci.yml)
