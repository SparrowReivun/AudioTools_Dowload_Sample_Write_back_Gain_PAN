# Audiotool Tools: Mix Apply + Sample Download

TypeScript CLI utilities and a Vite React UI for working with Audiotool projects via the Nexus SDK.

## Features

- **Apply per-track mix**: Sets `postGain` and `pan` on the first 8 mixer channels from environment variables.
- **List + download samples**: Lists and downloads all samples referenced by a project into `downloads/`.
- **Robust env handling**: Accepts comma- or whitespace-separated lists, including Chinese punctuation; loads `.env` resiliently.
- **Frontend UI**: A Vite + React app in `frontend/` for interactive workflows (hackathon prototype).

## Prerequisites

- Node.js 18+
- npm (or pnpm/yarn)

## Setup

1. Clone and enter the project directory
   ```bash
   git clone https://github.com/tiffjai/tryout.git
   cd tryout/AudioTools_Dowload_Sample_Write_back_Gain_PAN
   ```

2. Install dependencies (root)
   ```bash
   npm install
   ```

3. Install the Audiotool Nexus SDK
   Ensure `nexus.tgz` is present in the project root, then:
   ```bash
   npm install ./nexus.tgz
   ```

4. Create `.env` in the project root
   ```ini
   # Required
   AT_PAT=YOUR_PERSONAL_ACCESS_TOKEN
   AT_PROJECT_URL=https://beta.audiotool.com/studio?project=YOUR_PROJECT_UUID

   # Optional
   DOWNLOAD_DIR=downloads
   # 8 values each; accepts commas, spaces, or Chinese punctuation
   POSTGAINS=0.8,0.9,0.75,0.7,0.8,0.85,0.9,0.8
   PANS=-0.5,-0.25,0,0.25,0.5,0,-0.33,0.33

   # Advanced: manually specify module id if auto-discovery fails
   # AT_NEXUS_MODULE=@audiotool/nexus
   ```

Notes:
- The script normalizes `POSTGAINS` and `PANS`: it treats spaces/Chinese commas as separators and clamps values to valid ranges (gain: 0.0–1.0, pan: -1.0–1.0). If fewer than 8 values are provided, it pads with sensible defaults.

## Usage (CLI)

Run the TypeScript entry with ts-node:
```bash
npx ts-node src/list-samples.ts
```

What it does:
- Connects to the Audiotool project defined by `AT_PROJECT_URL` using `AT_PAT`.
- Applies `POSTGAINS` and `PANS` to the first 8 mixer channels.
- Lists all referenced samples and downloads those with available URLs into `DOWNLOAD_DIR` (default `downloads/`).

Output files are saved as `downloads/<sampleId>.wav|flac|mp3` depending on the available URL.

## Frontend UI (optional)

The `frontend/` folder contains a Vite + React app (shadcn/ui based) used during the hackathon. See `frontend/README.md` for commands. Quick start:
```bash
cd frontend
npm install
npm run dev
```

## Project Structure

- `src/list-samples.ts`: Main CLI entry; applies mix and downloads samples.
- `downloads/`: Default output directory for downloaded samples.
- `nexus.tgz`: Audiotool Nexus SDK tarball (install locally).
- `frontend/`: Vite + React app for UI experimentation.
- `.env`: Environment variables (user-provided).

## Troubleshooting

- Missing `AT_PAT` or `AT_PROJECT_URL` will cause an immediate error; set them in `.env`.
- If the SDK fails to load, ensure `npm install ./nexus.tgz` has run or set `AT_NEXUS_MODULE` to the correct module name.
- Ensure your token has access to the target project.
