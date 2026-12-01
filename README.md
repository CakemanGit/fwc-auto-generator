<div align="center">

# ⚡ FWC Auto Generator

**Smart web-based Frame Window generator for Geometry Dash macros (`.fwc` / NaNDL JSON)**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-ff3e7f?style=for-the-badge)](https://fwc-auto-generator.vercel.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge)](https://react.dev)
[![TanStack](https://img.shields.io/badge/TanStack-Start-000000?style=for-the-badge)](https://tanstack.com/start)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?style=for-the-badge)](https://tailwindcss.com)

[🚀 Open Web App](https://fwc-auto-generator.vercel.app/) · [🎥 YouTube (@cakemanhd)](https://youtube.com/@cakemanhd) · [🐞 Report Issue](https://github.com/CakemanGit/fwc-auto-generator/issues)

</div>

---

## 📖 Overview

**FWC Auto Generator** is a fast, 100% client-side web utility built for Geometry Dash showcase creators using the **[Frame Window Counter (by hyper-5)](https://github.com/hyper-5/frame-window-counter)** Geode mod.

Instead of manually editing hundreds of frame tolerances inside the game on high-CPS impossible or silent levels, this tool analyzes the click density (`timePosition` delta) of your exported `.fwc` / `nandl-calculator` JSON file and automatically assigns realistic `frameWindow` values across 7 difficulty tiers.

---

## ✨ Key Features

- **⚡ 240 TPS & 480 TPS Physics Support:** Automatically scales frame distance cutoffs when switching between standard 240 TPS and 480 TPS showcase macros.
- **🎯 Native `nandl-calculator` & `.fwc` Support:** Directly parses `frameWindows`, `timePosition`, and `frameWindow` structures exported from hyper-5's mod without breaking metadata.
- **🎛️ 7-Tier Smart Window Mapping:** Categorizes every input from pure `1/1 FP` (`0` window) up to `1/50` (`35–49` window) with customizable frame cutoffs and instant distribution stats.
- **📝 Interactive Preview & Inline Overrides:** Inspect the first 50 processed inputs, pin custom values inline, or regenerate randomized tolerances within tiers.
- **🔒 100% Client-Side Privacy:** All JSON parsing and generation happen locally in your browser—no files are ever uploaded to a server.

---

## 🚀 How to Use

1. **Record your macro** in Geometry Dash (240 or 480 TPS) using your preferred bot (Eclipse, XDBot, Mega Hack, etc.).
2. **Import into hyper-5's mod** inside GD and click **`EXPORT`** to save your macro file (rename `.fwc` to `.json` if needed).
3. Open **[FWC Auto Generator](https://fwc-auto-generator.vercel.app)**, select **`240 TPS`** or **`480 TPS`**, and drop your file (or click **Load Demo JSON**).
4. Adjust threshold cutoffs if needed, then click **`Download ready_for_gd.json`**.
5. Back in Geometry Dash, click **`IMPORT`** in the Frame Window Counter mod, select `ready_for_gd.json`, and hit **`ACTIVATE ALL`**.

---

## 📊 Default Window Tiers (240 TPS Base)

| Tier Label | Assigned `frameWindow` | Default Frame Delta | Difficulty Description |
| :--- | :---: | :---: | :--- |
| **`1/1 FP`** | `0` | `≤ 14 frames` | Pure Frame Perfect / High-CPS Straight Fly |
| **`1/3`** | `1 – 2` | `≤ 24 frames` | Extreme Timing |
| **`1/5`** | `3 – 4` | `≤ 40 frames` | Very Hard Timing |
| **`1/10`** | `5 – 9` | `≤ 70 frames` | Hard Timing |
| **`1/20`** | `10 – 19` | `≤ 120 frames` | Medium-Hard Timing |
| **`1/35`** | `20 – 34` | `≤ 200 frames` | Medium Timing |
| **`1/50`** | `35 – 49` | `> 200 frames` | Standard Jump |

*(When **480 TPS** mode is active, all base frame cutoffs are automatically multiplied by `2`.)*

---

## 🛠️ Tech Stack

- **Framework:** [TanStack Start](https://tanstack.comstart) + [React](https://react.dev) + [TypeScript](https://typescriptlang.org)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com)
- **Build & Runtime:** [Vite](https://vitejs.dev) + [Nitro](https://nitro.build)
- **Deployment:** [Vercel](https://vercel.com)

---

## 💻 Local Development

```bash
git clone https://github.com/CakemanGit/fwc-auto-generator
cd fwc-auto-generator
npm install
npm run dev
```

---

<div align="center">
  <sub>© 2026 <a href="https://github.com/CakemanGit">CakemanHD</a> · Subscribe on <a href="https://youtube.com/@cakemanhd">YouTube</a></sub>
</div>
