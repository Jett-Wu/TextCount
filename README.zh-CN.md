<h1 align="center">
  <a href="https://jett-wu.github.io/TextCount/"><img src="docs/textcount-banner.svg" width="1200" alt="TextCount"></a>
</h1>

<p align="center">在线使用：<a href="https://jett-wu.github.io/TextCount/"><strong>https://jett-wu.github.io/TextCount/</strong></a></p>

<p align="center">
  <strong>中英混排字数统计，正文只在浏览器里处理。</strong><br>
  <a href="#计数规则">计数规则</a> · <a href="README.md">English</a>
</p>

粘贴稿件或导入 PDF、DOCX、DOC 文件。选中一段文字，就能并排查看选区和全文的统计结果。切换计数规则，两列数字会一起更新。

<p align="center">
  <a href="docs/screenshot-zh.png"><picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/phone-zh-dark.png">
    <source media="(max-width: 600px)" srcset="docs/phone-zh.png">
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-zh-dark.png">
    <img src="docs/screenshot-zh.png" width="1100" alt="选中灯塔日志中的一行，对照选区和全文的汉字、英文单词、数字串及标点数">
  </picture></a><br>
  <sub>选中的一行有 15 个字词（3 个汉字、10 个英文单词、2 组数字），含空白共 61 个字符。</sub>
</p>

## 计数规则

粘贴 `你好 AI 2026!`，点顶部的「字词」切换计数规则。

| 统计项 | 结果 | 怎么算 |
| --- | ---: | --- |
| 混合计数 | **4** | 两个汉字、一个英文单词、一组数字。默认不计标点 |
| 仅汉字 | 2 | 只计「你」和「好」 |
| 仅英文单词 | 1 | 连续的拉丁字母算一个词 |
| 字符（不含空白） | 9 | 去掉两个空格，保留标点 |
| 字符（含空白） | 11 | 数字逐个计，空格和标点也计入 |

混合计数时，可分别选择是否计入数字串和标点。每个非空白行算一段，自动折行不分段。

## 核对原文

- **查找**　选中单行短语，在「查找」里点「查找选中内容」。可同时核对多个词，每个词统计全部匹配，支持定位前 500 处。
- **符号**　检查 `,` 和 `，` 这类容易混用的标点，逐处跳回原文。
- **分析**　点选段落、词频榜上的词或[词云](docs/word-cloud-zh.png)中的词，即可跳回原文。词云可导出 SVG 或长边 3000 像素的 PNG。

界面支持简体中文、英语、日语、西班牙语和法语。主题默认跟随系统，也可指定浅色或深色。

<details>
<summary><strong>文档导入与隐私</strong></summary>

单个文件最大 50 MiB。PDF 只提取文字层，扫描图片需要先做 OCR。DOCX 和 Word 97–2003 DOC 提取正文与表格，旧版 DOC 可能包含修订内容。已有正文时会先询问是否替换。

TextCount 不上传正文或文件，不将正文写入网址或本地存储。应用只保存语言、主题和计数偏好，刷新前请复制要保留的内容。解析器、词云和后台计算脚本按需从本站加载。托管服务可能保留常规访问日志。

</details>

<details>
<summary><strong>本地开发</strong></summary>

使用 Node 24 和 npm。

```sh
npm ci
npm run dev
npm run build
npm run preview
```

默认预览地址为 <http://127.0.0.1:4173/TextCount/>。部署路径 `/TextCount/` 区分大小写。

[计数引擎](src/core/count.ts)独立于界面。长文优先交给 Web Worker，切换口径复用已有统计。百万字符首次排版仍可能出现短暂停顿。

</details>

[MIT](LICENSE) · [![CI](https://github.com/Jett-Wu/TextCount/actions/workflows/ci.yml/badge.svg)](https://github.com/Jett-Wu/TextCount/actions/workflows/ci.yml)
