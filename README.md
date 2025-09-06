# Audiotool Tryout Project

This project contains a TypeScript script for interacting with the Audiotool Nexus API. The main functionality is to list and optionally download all samples referenced by an Audiotool online project.

## Features

- **List Samples**: Connects to an Audiotool project and lists all the samples used.
- **Download Samples**: Optionally downloads the listed samples to a local directory.
- **Dynamic SDK Loading**: The script can run even if the Audiotool Nexus SDK is not installed, providing a clear message to the user.
- **Environment Configuration**: Uses a `.env` file to manage sensitive information like personal access tokens and project URLs.

## Prerequisites

- Node.js
- npm

## Setup

1.  **Clone the repository:**
    ```bash
    git clone <[repository-url](https://github.com/tiffjai/tryout)>
    cd audiotooltryout
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Install the Audiotool Nexus SDK:**
    Download the `nexus.tgz` file from the Audiotool developer portal and install it:
    ```bash
    npm install ./nexus.tgz
    ```

4.  **Create a `.env` file:**
    Create a file named `.env` in the root of the project and add the following content:
    ```
    AT_PAT=YOUR_PERSONAL_ACCESS_TOKEN
    AT_PROJECT_URL=https://beta.audiotool.com/studio?project=YOUR_UUID
    DOWNLOAD_DIR=downloads
    ```
    - Replace `YOUR_PERSONAL_ACCESS_TOKEN` with your Audiotool Personal Access Token.
    - Replace `YOUR_UUID` with the UUID of your Audiotool project.
    - `DOWNLOAD_DIR` is the directory where the samples will be saved (defaults to `downloads`).

## Usage

To run the script, use the following command:

```bash
npx ts-node src/list-samples.ts
```

The script will connect to the specified Audiotool project, list all the samples, and download them to the directory specified in your `.env` file.

## Project Structure

-   `src/list-samples.ts`: The main TypeScript script.
-   `package.json`: Project metadata and dependencies.
-   `tsconfig.json`: TypeScript compiler options.
-   `.env`: Environment variables (you need to create this file).
-   `nexus.tgz`: The Audiotool Nexus SDK package (you need to download this).

## Dependencies

-   `@audiotool/nexus`: The Audiotool Nexus SDK.
-   `dotenv`: For loading environment variables from a `.env` file.
-   `ts-node`: To run TypeScript files directly.
-   `typescript`: The TypeScript compiler.
