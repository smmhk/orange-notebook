# Orange Notebook 🍊

![Orange Notebook home screen](docs/orange-notebook-home.png)

I used to save English phrases I liked in a notebook. My list kept growing, but I barely practiced saying them out loud. Then, when I wanted to use one in a real conversation, it wouldn’t come to mind. So I made a little site to practice. 🌱

🎙️ I pick a card, read the situation in Korean, and answer out loud in English. If I get stuck, I flip the card for an example. The next day, I can try the same phrase in a new situation and earn an orange. 🍊

✨ I built it with React and TypeScript and connected two APIs. OpenAI turns my recording into text, and Gemini gives me feedback after I’ve checked the transcript. Both API keys stay on the server.

## Orange Note V2 — My English Notebook

Use Learn and Done to browse, search and practice 4,511 reviewed expressions. Automatic assessment, scheduled review and orange rewards apply to the 65 approved quiz cards. The other 4,446 cards support self-paced study.

Mandy reported 9/9 PASS for the design and 9/9 PASS for the Vercel Preview. V2 is live at the original production address with V2 AI disabled. [Open V2](https://orange-notebook.vercel.app/?v2=1) · [Protected V2 Preview](https://orange-notebook-git-feature-orange-note-v2-smmhk.vercel.app/?v2=1) · [Project completion](docs/ORANGE_NOTE_V2_COMPLETION.md)

### Try it locally 🌿

With Node.js 24 or later, run `npm ci` and `npm run dev` for the V1 app. For the V2 release candidate in PowerShell, run:

```powershell
$env:VITE_ORANGE_V2_RC = '1'
npm run build
npm run preview -- --host 127.0.0.1
```

Open [V2 locally](http://127.0.0.1:4173/?v2=1) in a separate browser profile. Local AI configuration uses `.env.local`. Vercel V2 uses dedicated server-only secrets behind an access code and a budget gate. [Vercel setup and AI verification](docs/ONV2-09D_PREVIEW_VALIDATION_REPORT.md)

[Mandy’s user and backup guide](docs/ORANGE_NOTE_V2_USER_GUIDE.md) · [Release and rollback procedures](docs/ONV2-09E_RELEASE_REPORT.md)