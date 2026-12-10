# 🍊 Orange Note V2 — My English Notebook

> A little English, every day. 🌱

My little corner of the internet for learning English, one expression at a time.

I used to collect English phrases in a notebook, but when I wanted to use them in real conversations, they didn't always come to mind. So I built a place where I could learn, practice, and make those expressions my own.

**[🍊 Open My English Notebook](https://orange-notebook.vercel.app/?v2=1)** · [Original V1](https://orange-notebook.vercel.app/)

![Orange Note V2 learning screen](docs/design/ui-04/after/learn-1440.png)

## 📚 What's inside?

| | My little English notebook |
| --- | --- |
| 📖 Learn & Done | Explore 4,511 English expressions and track what I've learned. |
| 🔎 Find a phrase | Search in English or Korean, or browse by lesson and meaning group. |
| 🗣️ Speak & Review | 65 approved quiz cards for speaking, scheduled review, and orange rewards when AI is enabled. |
| 📝 Real Life | Save expressions I've used or wanted to use in everyday conversations. |
| 🍊 My progress | See my learning progress and orange rewards. |
| 🔐 My backup | Keep learning records and recordings in my browser, with backup and restore. |

> **Currently live:** 4,511 learning cards, 129 meaning groups, and 12 redesigned screens. AI speaking assessment is currently disabled in production; live provider and microphone testing remain future work.

## 🤖 How I built V2 with AI

<p align="center">
  <img src="docs/images/mandy-builds-orange-note-v2.gif" alt="Illustration of Mandy planning, coding, testing, and celebrating Orange Note V2 with AI" width="260" />
</p>

I didn't ask one AI to build everything at once. I worked with AI like a small team.

| Team member | What we did |
| --- | --- |
| 🙋‍♀️ **Mandy** | Set the goals, chose the design, tested the site, and approved changes. |
| 💬 **ChatGPT** | Helped organize English data, plan features, review implementation, and check GitHub evidence. |
| 💻 **Codex** | Implemented features, ran tests, fixed issues, and managed code changes. |

```mermaid
flowchart LR
    A["💡 Mandy: Goal"] --> B["💬 ChatGPT: Plan"]
    B --> C["💻 Codex: Build & test"]
    C --> D["🔍 Review & try it"]
    D --> E{"Mandy approves?"}
    E -->|Not yet| C
    E -->|Yes| F["🚀 GitHub & Vercel"]
```

My favorite lesson: **AI can help me build faster, but I still need to decide what matters, check the results, and take responsibility for the final release.**

## 🧩 How it works

```mermaid
flowchart TD
    A["📒 Original English notes"] --> B["🗂️ Reviewed JSON catalog"]
    B --> C["📖 React + TypeScript learning app"]
    C <--> D["🔐 IndexedDB: local learning records"]
    D --> E["📦 JSON backup & restore"]
    C -. Approved cards only, when enabled .-> F["Server-side AI API"]
    F -.-> G["OpenAI: speech to text"]
    F -.-> H["Gemini: conversation feedback"]
```

The learning catalog and the approved quiz catalog are separate. Original expressions and Korean meanings are preserved, and unapproved cards are never automatically graded. Learning records stay in each browser profile; there is no automatic cross-device sync. API secrets stay on the server.

## 🛠️ My toolbox

`React` · `TypeScript` · `Vite` · `IndexedDB` · `JSON` · `GitHub` · `Vercel`  
`ChatGPT` · `Codex` · `OpenAI API` · `Gemini API` (AI integrations prepared, not enabled in V2 production)

## ✅ A small project, carefully checked

- 18/18 unit and API tests passed (mock AI providers).
- 65/65 responsive screen and width combinations passed in isolated Chrome.
- 9/9 design and 9/9 Preview acceptance checks passed, reported by Mandy.
- V1 backup integrity checked before release; no existing records were found in the checked browser profile, so no import was needed.

**Released:** December 10, 2026 🎉

## 🌿 Try it locally

Requires Node.js 24 or later. From the repository root:

```powershell
npm.cmd ci
$env:VITE_ORANGE_V2_RC = '1'
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1
```

Open [V2 locally](http://127.0.0.1:4173/?v2=1) in a separate browser profile. For V1 development, use `npm.cmd run dev`. See the AI setup guide before enabling provider calls.

## 📂 Project journal

- [Design: My English Notebook](docs/design/DESIGN.md)
- [Learning catalog integration](docs/ONV2-09C_CATALOG_INTEGRATION_REPORT.md)
- [Preview and AI configuration](docs/ONV2-09D_PREVIEW_VALIDATION_REPORT.md)
- [User and backup guide](docs/ORANGE_NOTE_V2_USER_GUIDE.md)
- [Final completion report](https://github.com/smmhk/orange-notebook/blob/1fc7173b83b96d673cadbdc8453189075b1f7601/docs/ORANGE_NOTE_V2_COMPLETION.md)
- [Production release and rollback](https://github.com/smmhk/orange-notebook/blob/1fc7173b83b96d673cadbdc8453189075b1f7601/docs/ONV2-09E_RELEASE_REPORT.md)

---

Made by Mandy, with a little help from AI. 💚

This is a personal learning project, not a commercial product. Now that V2 is live, I'm spending less time building the notebook and more time learning English with it.

**Less building, more speaking. 🍊**
